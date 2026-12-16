import csv
import os
import re
import sqlite3
import urllib.parse
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

DB_PATH = r"c:\chhotu\dental\erp\storage\dental_erp.db"
OUT_XLSX = r"c:\chhotu\dental\ncr_and_tier1_clinic_outreach_pack.xlsx"

NAVY_FILL = PatternFill("solid", fgColor="0F4C81")
TEAL_FILL = PatternFill("solid", fgColor="0E7490")
SOFT_FILL = PatternFill("solid", fgColor="F0F9FF")
ALT_FILL = PatternFill("solid", fgColor="F8FAFC")
GREEN_FILL = PatternFill("solid", fgColor="DCFCE7")
AMBER_FILL = PatternFill("solid", fgColor="FEF3C7")

HEADER_FONT = Font(name="Calibri", size=10, bold=True, color="FFFFFF")
TITLE_FONT = Font(name="Calibri", size=14, bold=True, color="0F4C81")
SUBTITLE_FONT = Font(name="Calibri", size=10, italic=True, color="475569")
BOLD_FONT = Font(name="Calibri", size=10, bold=True, color="0F172A")
BODY_FONT = Font(name="Calibri", size=10, color="0F172A")
LINK_FONT = Font(name="Calibri", size=10, underline="single", color="0369A1")

THIN_BORDER = Border(
    left=Side(style="thin", color="CBD5E1"),
    right=Side(style="thin", color="CBD5E1"),
    top=Side(style="thin", color="CBD5E1"),
    bottom=Side(style="thin", color="CBD5E1"),
)

NCR_CITIES = ("New Delhi", "Delhi", "Gurugram", "Noida", "Greater Noida", "Faridabad", "Ghaziabad")
TIER1_CITIES = ("Mumbai", "Navi Mumbai", "Thane", "Pune", "Bengaluru", "Chennai", "Hyderabad", "Secunderabad")
NCR_COLLEGE_CITIES = (
    "New Delhi", "Delhi", "Gurugram", "Faridabad", "Ghaziabad",
    "Greater Noida", "Modinagar", "Meerut", "Rohtak", "Bahadurgarh"
)


def extract_phones(raw_phone: str):
    """Return (primary_display, wa_digits_91_or_empty, phone_kind)."""
    raw = (raw_phone or "").strip()
    if not raw:
        return "", "", "No Phone"

    # Split multi-number fields like "+91-1800-309-3232 / +91-9667353232"
    parts = [p.strip() for p in re.split(r"[/,;|\n]+", raw) if p.strip()]
    mobiles = []
    landlines = []
    for p in parts:
        digits = re.sub(r"\D", "", p)
        if not digits:
            continue
        # Handle +91XXXXXXXXXX or 0XXXXXXXXXX
        if len(digits) == 12 and digits.startswith("91"):
            d10 = digits[2:]
        elif len(digits) == 11 and digits.startswith("0"):
            d10 = digits[1:]
        elif len(digits) == 10:
            d10 = digits
        else:
            d10 = ""
        if d10 and d10[0] in "6789" and not d10.startswith("1800"):
            mobiles.append("91" + d10)
        else:
            landlines.append(p)

    if mobiles:
        return raw, mobiles[0], "Mobile (WA Ready)"
    if parts:
        return raw, "", "Landline / Toll-Free"
    return raw, "", "No Phone"


def make_clinic_wa_link(clinic_name: str, city: str, wa_num: str) -> str:
    if not wa_num:
        return ""
    msg = (
        f"Namaste Dr./Team {clinic_name}, we supply 100% genuine GST-billed dental consumables, "
        f"endodontic files, composites & clinic instruments across {city} with same/next-day dispatch "
        f"and wholesale clinic slab rates (up to 15-35% off MRP on 1,500+ top SKUs). "
        f"May we share our {city} clinic rate card on WhatsApp?"
    )
    return f"https://wa.me/{wa_num}?text={urllib.parse.quote(msg)}"


def make_college_wa_link(college_name: str, city: str, wa_num: str) -> str:
    if not wa_num:
        return ""
    msg = (
        f"Greetings Purchase/Store Dept at {college_name} ({city}). We are a dedicated dental wholesale "
        f"supplier offering pre-packed BDS 1st-4th Year & MDS Student Clinical Kits, Typodonts, and "
        f"bulk department consumables with full GST invoicing & institutional credit terms. "
        f"Can we send our institutional kit quote?"
    )
    return f"https://wa.me/{wa_num}?text={urllib.parse.quote(msg)}"


def style_header(ws, row_idx: int, ncols: int, fill=NAVY_FILL):
    for c in range(1, ncols + 1):
        cell = ws.cell(row=row_idx, column=c)
        cell.fill = fill
        cell.font = HEADER_FONT
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = THIN_BORDER
    ws.row_dimensions[row_idx].height = 28


def style_data_row(ws, row_idx: int, ncols: int, zebra: bool = False, link_cols=()):
    fill = ALT_FILL if zebra else PatternFill(fill_type=None)
    for c in range(1, ncols + 1):
        cell = ws.cell(row=row_idx, column=c)
        if fill.fill_type:
            cell.fill = fill
        cell.border = THIN_BORDER
        cell.alignment = Alignment(vertical="top", wrap_text=True)
        if c in link_cols and isinstance(cell.value, str) and cell.value.startswith("http"):
            cell.hyperlink = cell.value
            cell.font = LINK_FONT
        else:
            cell.font = BODY_FONT


def set_widths(ws, widths):
    for i, w in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(i)].width = w


def main():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row

    # 1. Fetch NCR Clinics
    ncr_placeholders = ",".join(["?"] * len(NCR_CITIES))
    ncr_rows = conn.execute(
        f"""
        SELECT id, name, city, state, clinic_type, phone, email, website, address, deal_stage, notes
        FROM dental_clinics
        WHERE city IN ({ncr_placeholders})
        ORDER BY
            CASE WHEN trim(coalesce(phone, '')) != '' THEN 0 ELSE 1 END,
            CASE WHEN lower(coalesce(clinic_type, '')) LIKE '%chain%' OR lower(coalesce(clinic_type, '')) LIKE '%cluster%' THEN 0 ELSE 1 END,
            CASE city
                WHEN 'New Delhi' THEN 1
                WHEN 'Gurugram' THEN 2
                WHEN 'Noida' THEN 3
                WHEN 'Greater Noida' THEN 4
                WHEN 'Faridabad' THEN 5
                WHEN 'Ghaziabad' THEN 6
                ELSE 7
            END,
            name
        """,
        NCR_CITIES,
    ).fetchall()

    # 2. Fetch Tier-1 Metro Phone-Verified Clinics
    t1_placeholders = ",".join(["?"] * len(TIER1_CITIES))
    t1_rows = conn.execute(
        f"""
        SELECT id, name, city, state, clinic_type, phone, email, website, address, deal_stage, notes
        FROM dental_clinics
        WHERE city IN ({t1_placeholders}) AND trim(coalesce(phone, '')) != ''
        ORDER BY
            CASE city
                WHEN 'Mumbai' THEN 1
                WHEN 'Navi Mumbai' THEN 2
                WHEN 'Thane' THEN 3
                WHEN 'Pune' THEN 4
                WHEN 'Bengaluru' THEN 5
                WHEN 'Hyderabad' THEN 6
                WHEN 'Secunderabad' THEN 7
                WHEN 'Chennai' THEN 8
                ELSE 9
            END,
            CASE WHEN lower(coalesce(clinic_type, '')) LIKE '%chain%' OR lower(coalesce(clinic_type, '')) LIKE '%cluster%' THEN 0 ELSE 1 END,
            name
        """,
        TIER1_CITIES,
    ).fetchall()

    # Also get full Tier-1 city rollup (total vs phone-verified) for Summary accuracy
    t1_summary_rows = conn.execute(
        f"""
        SELECT city,
               count(*) AS total_cnt,
               sum(case when trim(coalesce(phone, '')) != '' then 1 else 0 end) AS phone_cnt
        FROM dental_clinics
        WHERE city IN ({t1_placeholders})
        GROUP BY city
        ORDER BY phone_cnt DESC, city
        """,
        TIER1_CITIES,
    ).fetchall()

    # 3. Fetch NCR & Adjacent Dental Colleges
    col_placeholders = ",".join(["?"] * len(NCR_COLLEGE_CITIES))
    college_rows = conn.execute(
        f"""
        SELECT id, dci_id, name, city, state, mgmt_type, courses, phone, email, website, address, deal_stage, notes
        FROM dental_colleges
        WHERE city IN ({col_placeholders})
        ORDER BY
            CASE city WHEN 'New Delhi' THEN 1 WHEN 'Gurugram' THEN 2 WHEN 'Faridabad' THEN 3 WHEN 'Ghaziabad' THEN 4 WHEN 'Greater Noida' THEN 5 ELSE 6 END,
            name
        """,
        NCR_COLLEGE_CITIES,
    ).fetchall()

    wb = openpyxl.Workbook()

    # ==========================================================
    # SHEET 1: Summary & Outreach Playbook
    # ==========================================================
    ws1 = wb.active
    ws1.title = "1_Outreach_Summary_Playbook"
    ws1["A1"] = "Phase 2 (P2-02): Delhi NCR & Tier-1 Metro Clinic + NCR Student-Kit Outreach Pack"
    ws1["A1"].font = TITLE_FONT
    ws1["A2"] = "Verified directly from ERP SQLite database (dental_erp.db) — zero fabricated phone numbers. Pre-built Click-to-WhatsApp pitch URLs included for mobile numbers."
    ws1["A2"].font = SUBTITLE_FONT

    # Compute exact stats for NCR
    ncr_stats = {}
    ncr_wa_total = 0
    ncr_landline_total = 0
    for r in ncr_rows:
        c = r["city"]
        d = ncr_stats.setdefault(c, {"total": 0, "phone": 0, "mobile": 0, "landline": 0})
        d["total"] += 1
        _, wa, kind = extract_phones(r["phone"])
        if kind != "No Phone":
            d["phone"] += 1
        if kind == "Mobile (WA Ready)":
            d["mobile"] += 1
            ncr_wa_total += 1
        elif kind == "Landline / Toll-Free":
            d["landline"] += 1
            ncr_landline_total += 1

    # Tier-1 WA stats
    t1_wa_by_city = {}
    t1_wa_total = 0
    for r in t1_rows:
        c = r["city"]
        _, wa, kind = extract_phones(r["phone"])
        if kind == "Mobile (WA Ready)":
            t1_wa_by_city[c] = t1_wa_by_city.get(c, 0) + 1
            t1_wa_total += 1

    # Section A: Executive KPI Rollup
    ws1["A4"] = "SEGMENT SUMMARY (EXACT VERIFIED COUNTS)"
    ws1["A4"].font = BOLD_FONT
    kpi_headers = ["Segment / Sheet", "Total Records", "With Phone", "WhatsApp Mobile Ready", "Landline / Toll-Free", "Action Priority"]
    for col, h in enumerate(kpi_headers, 1):
        ws1.cell(row=5, column=col, value=h)
    style_header(ws1, 5, len(kpi_headers), NAVY_FILL)

    ncr_phone_total = sum(v["phone"] for v in ncr_stats.values())
    col_phone_total = sum(1 for r in college_rows if (r["phone"] or "").strip())
    col_wa_total = sum(1 for r in college_rows if extract_phones(r["phone"])[1])

    kpi_rows = [
        ("2_Delhi_NCR_Clinics_Priority (New Delhi, Gurugram, Noida, Gr Noida, Faridabad, Ghaziabad, Delhi)", len(ncr_rows), ncr_phone_total, ncr_wa_total, ncr_landline_total, "Week 1-2 NCR Blitz (Same/Next-Day Dispatch)"),
        ("3_Tier1_Metro_Clinics_PhoneVerified (Mumbai, Navi Mumbai, Thane, Pune, Bengaluru, Hyderabad, Secunderabad, Chennai)", len(t1_rows), len(t1_rows), t1_wa_total, len(t1_rows) - t1_wa_total, "Week 2-4 Metro Tele-Sales + WA Broadcast"),
        ("4_NCR_Dental_Colleges_StudentKits (Delhi NCR + Modinagar, Meerut, Rohtak, Bahadurgarh)", len(college_rows), col_phone_total, col_wa_total, col_phone_total - col_wa_total, "Academic Intake BDS/MDS Kit & Dept Consumables RFQ"),
    ]
    for idx, row_vals in enumerate(kpi_rows, 6):
        for col, val in enumerate(row_vals, 1):
            ws1.cell(row=idx, column=col, value=val)
        style_data_row(ws1, idx, len(kpi_headers), zebra=(idx % 2 == 1))

    # Section B: Delhi NCR City Breakdown
    ws1["A10"] = "DELHI NCR CITY BREAKDOWN"
    ws1["A10"].font = BOLD_FONT
    ncr_h = ["NCR City", "Total Clinics", "Phone Verified", "Mobile (WA Ready)", "Landline Only", "Pending Phone Enrichment"]
    for col, h in enumerate(ncr_h, 1):
        ws1.cell(row=11, column=col, value=h)
    style_header(ws1, 11, len(ncr_h), TEAL_FILL)

    r_ptr = 12
    for city in ("New Delhi", "Gurugram", "Noida", "Faridabad", "Ghaziabad", "Greater Noida", "Delhi"):
        st = ncr_stats.get(city, {"total": 0, "phone": 0, "mobile": 0, "landline": 0})
        vals = (city, st["total"], st["phone"], st["mobile"], st["landline"], st["total"] - st["phone"])
        for col, val in enumerate(vals, 1):
            ws1.cell(row=r_ptr, column=col, value=val)
        style_data_row(ws1, r_ptr, len(ncr_h), zebra=(r_ptr % 2 == 1))
        r_ptr += 1

    # Section C: Tier-1 Metro City Breakdown
    r_ptr += 1
    ws1.cell(row=r_ptr, column=1, value="TIER-1 METRO CITY BREAKDOWN (EXACT DB COUNTS)").font = BOLD_FONT
    r_ptr += 1
    t1_h = ["Tier-1 Metro City", "Total Clinics in DB", "Phone Verified (Exported in Sheet 3)", "Mobile (WA Ready)", "Landline Only", "Coverage %"]
    for col, h in enumerate(t1_h, 1):
        ws1.cell(row=r_ptr, column=col, value=h)
    style_header(ws1, r_ptr, len(t1_h), TEAL_FILL)
    r_ptr += 1
    for row in t1_summary_rows:
        c = row["city"]
        tot = row["total_cnt"]
        ph = row["phone_cnt"]
        mob = t1_wa_by_city.get(c, 0)
        vals = (c, tot, ph, mob, ph - mob, round((ph / tot * 100.0), 1) if tot else 0.0)
        for col, val in enumerate(vals, 1):
            ws1.cell(row=r_ptr, column=col, value=val)
        style_data_row(ws1, r_ptr, len(t1_h), zebra=(r_ptr % 2 == 1))
        r_ptr += 1

    # Section D: Ready-to-Use Pitch Scripts
    r_ptr += 1
    ws1.cell(row=r_ptr, column=1, value="OUTREACH SCRIPTS & DAILY EXECUTION PLAYBOOK").font = BOLD_FONT
    r_ptr += 1
    scripts = [
        ("1. Single Clinic WhatsApp Pitch", "Click 'WhatsApp Pitch Link' column -> sends personalized clinic B2B wholesale offer (15-35% off MRP, 100% GST bill, same/next-day NCR dispatch, trial Rs. 2,500 order with free delivery)."),
        ("2. Multi-Branch Chain HQ Call (Clove, Sabka, makeO, AxiDent)", "Ask for Head of Procurement / Central Dental Stores. Pitch Anchor 1,500 SKUs monthly rate-contract lock (gloves, lignocaine, composite, rotary files, autoclave pouches) at 15-30 days credit against PO."),
        ("3. Dental College Student Kit Pitch (21 NCR Colleges)", "Email & call Principal / Store Officer / BDS 1st-Year Coordinator with pre-assembled BDS Year-1 to Year-4 Clinical Kits + Endodontic/Prostho bulk batch kits (50-100 kits/batch)."),
        ("4. Daily Rep Cadence (Week 1-4)", "Target 30 NCR calls + 40 WhatsApp pitches/rep/day. Convert phone-verified clinics into Rs. 5,000+ monthly repeat accounts tracked inside ERP -> Clinics CRM."),
    ]
    for col, h in enumerate(["Playbook Track", "Script / Execution Action"], 1):
        ws1.cell(row=r_ptr, column=col, value=h)
    style_header(ws1, r_ptr, 2, NAVY_FILL)
    r_ptr += 1
    for track, body in scripts:
        ws1.cell(row=r_ptr, column=1, value=track).font = BOLD_FONT
        ws1.cell(row=r_ptr, column=2, value=body).font = BODY_FONT
        style_data_row(ws1, r_ptr, 2, zebra=(r_ptr % 2 == 1))
        ws1.cell(row=r_ptr, column=1).font = BOLD_FONT
        r_ptr += 1

    set_widths(ws1, [48, 18, 22, 22, 20, 42])
    ws1.views.sheetView[0].showGridLines = True

    # ==========================================================
    # SHEET 2: Delhi NCR Clinics Priority (All 338)
    # ==========================================================
    ws2 = wb.create_sheet("2_Delhi_NCR_Clinics_Priority")
    ws2["A1"] = f"Delhi NCR Priority Clinic Outreach ({len(ncr_rows)} Clinics | {ncr_phone_total} Phone-Verified | {ncr_wa_total} WhatsApp Ready)"
    ws2["A1"].font = TITLE_FONT

    ncr_cols = [
        "ERP ID", "Priority", "Clinic Name", "City", "State", "Clinic Type",
        "Phone / Contact", "Phone Type", "WhatsApp Pitch Link", "Email",
        "Address", "Website", "ERP Deal Stage", "Notes",
        "Call Status (Fill)", "WA Sent (Y/N)", "Quoted Basket / Notes (Fill)", "Next Follow-Up"
    ]
    for c, h in enumerate(ncr_cols, 1):
        ws2.cell(row=2, column=c, value=h)
    style_header(ws2, 2, len(ncr_cols), NAVY_FILL)

    for idx, r in enumerate(ncr_rows, 3):
        raw_ph, wa_num, kind = extract_phones(r["phone"])
        ctype = (r["clinic_type"] or "").lower()
        if ("chain" in ctype or "cluster" in ctype) and raw_ph:
            prio = "P0 - Chain HQ / Cluster"
        elif kind == "Mobile (WA Ready)":
            prio = "P0 - Call + WhatsApp"
        elif kind == "Landline / Toll-Free":
            prio = "P1 - Desk Call"
        else:
            prio = "P2 - Enrich Phone"
        wa_link = make_clinic_wa_link(r["name"], r["city"], wa_num)
        vals = [
            r["id"], prio, r["name"], r["city"], r["state"], r["clinic_type"],
            raw_ph, kind, wa_link, r["email"] or "",
            r["address"] or "", r["website"] or "", r["deal_stage"] or "Prospected", r["notes"] or "",
            "", "", "", ""
        ]
        for c, v in enumerate(vals, 1):
            ws2.cell(row=idx, column=c, value=v)
        style_data_row(ws2, idx, len(ncr_cols), zebra=(idx % 2 == 0), link_cols=(9, 12))
        if prio.startswith("P0"):
            ws2.cell(row=idx, column=2).fill = GREEN_FILL
        elif prio.startswith("P2"):
            ws2.cell(row=idx, column=2).fill = AMBER_FILL

    ws2.freeze_panes = "A3"
    ws2.auto_filter.ref = f"A2:{get_column_letter(len(ncr_cols))}{len(ncr_rows)+2}"
    set_widths(ws2, [8, 22, 34, 15, 14, 24, 24, 18, 38, 24, 42, 26, 14, 34, 16, 12, 26, 14])

    # ==========================================================
    # SHEET 3: Tier-1 Metro Phone-Verified Clinics (1,704)
    # ==========================================================
    ws3 = wb.create_sheet("3_Tier1_Metro_PhoneVerified")
    ws3["A1"] = f"Tier-1 Metro Phone-Verified Clinics ({len(t1_rows)} Clinics with Phone | {t1_wa_total} WhatsApp Ready)"
    ws3["A1"].font = TITLE_FONT

    t1_cols = [
        "ERP ID", "Metro Hub", "City", "State", "Clinic Name", "Clinic Type",
        "Phone / Contact", "Phone Type", "WhatsApp Pitch Link", "Email",
        "Address", "Website", "ERP Deal Stage", "Call / WA Status (Fill)", "Assigned Rep"
    ]
    for c, h in enumerate(t1_cols, 1):
        ws3.cell(row=2, column=c, value=h)
    style_header(ws3, 2, len(t1_cols), NAVY_FILL)

    hub_map = {
        "Mumbai": "MMR (Mumbai Metro)", "Navi Mumbai": "MMR (Mumbai Metro)", "Thane": "MMR (Mumbai Metro)",
        "Pune": "Pune Metro", "Bengaluru": "Bengaluru Metro",
        "Hyderabad": "Hyderabad Metro", "Secunderabad": "Hyderabad Metro",
        "Chennai": "Chennai Metro"
    }

    for idx, r in enumerate(t1_rows, 3):
        raw_ph, wa_num, kind = extract_phones(r["phone"])
        wa_link = make_clinic_wa_link(r["name"], r["city"], wa_num)
        vals = [
            r["id"], hub_map.get(r["city"], r["city"]), r["city"], r["state"],
            r["name"], r["clinic_type"], raw_ph, kind, wa_link, r["email"] or "",
            r["address"] or "", r["website"] or "", r["deal_stage"] or "Prospected", "", ""
        ]
        for c, v in enumerate(vals, 1):
            ws3.cell(row=idx, column=c, value=v)
        style_data_row(ws3, idx, len(t1_cols), zebra=(idx % 2 == 0), link_cols=(9, 12))

    ws3.freeze_panes = "A3"
    ws3.auto_filter.ref = f"A2:{get_column_letter(len(t1_cols))}{len(t1_rows)+2}"
    set_widths(ws3, [8, 20, 15, 14, 34, 24, 24, 18, 38, 24, 42, 26, 14, 18, 16])

    # ==========================================================
    # SHEET 4: NCR & Adjacent Dental Colleges (Student Kits)
    # ==========================================================
    ws4 = wb.create_sheet("4_NCR_Dental_Colleges_Kits")
    ws4["A1"] = f"Delhi NCR & Adjacent Dental Colleges ({len(college_rows)} Verified Colleges for BDS/MDS Student Kits & Dept RFQs)"
    ws4["A1"].font = TITLE_FONT

    col_cols = [
        "ERP ID", "DCI ID", "College Name", "City", "State", "Management",
        "Courses", "Phone", "Phone Type", "WhatsApp Pitch Link", "Email",
        "Address", "Website", "Student Kit / Dept Pitch Angle",
        "Purchase Officer / Contact (Fill)", "Proposal Sent (Y/N)", "Status"
    ]
    for c, h in enumerate(col_cols, 1):
        ws4.cell(row=2, column=c, value=h)
    style_header(ws4, 2, len(col_cols), TEAL_FILL)

    for idx, r in enumerate(college_rows, 3):
        raw_ph, wa_num, kind = extract_phones(r["phone"])
        wa_link = make_college_wa_link(r["name"], r["city"], wa_num)
        courses = r["courses"] or ""
        if "MDS" in courses:
            pitch = "BDS Student Kits (Year 1-4) + MDS Endodontics/Prostho/Ortho Dept Bulk Consumables & Rotary Files"
        else:
            pitch = "BDS Student Clinical Kits (Pre-clinical, Conservative, Prosthodontic batch packs) + Lab Consumables"
        vals = [
            r["id"], r["dci_id"] or "", r["name"], r["city"], r["state"],
            r["mgmt_type"] or "", courses, raw_ph, kind, wa_link,
            r["email"] or "", r["address"] or "", r["website"] or "", pitch,
            "", "", r["deal_stage"] or "Prospected"
        ]
        for c, v in enumerate(vals, 1):
            ws4.cell(row=idx, column=c, value=v)
        style_data_row(ws4, idx, len(col_cols), zebra=(idx % 2 == 0), link_cols=(10, 13))

    ws4.freeze_panes = "A3"
    ws4.auto_filter.ref = f"A2:{get_column_letter(len(col_cols))}{len(college_rows)+2}"
    set_widths(ws4, [8, 8, 42, 14, 15, 22, 22, 26, 18, 38, 28, 42, 26, 44, 22, 16, 14])

    wb.save(OUT_XLSX)

    # Export ready-to-dial / WhatsApp CSV pack segmented by city
    csv_dir = os.path.join(os.path.dirname(OUT_XLSX), "ncr_tier1_csv_pack")
    os.makedirs(csv_dir, exist_ok=True)
    clinic_csv_headers = ["ERP_ID", "Segment", "Clinic_Name", "City", "State", "Clinic_Type", "Phone", "Phone_Type", "WhatsApp_E164", "WhatsApp_Pitch_URL", "Email", "Address", "Website"]

    def write_clinic_csv(fname: str, rows_list, seg_label: str):
        p = os.path.join(csv_dir, fname)
        with open(p, "w", newline="", encoding="utf-8-sig") as f:
            w = csv.writer(f)
            w.writerow(clinic_csv_headers)
            for row in rows_list:
                raw_ph, wa_num, kind = extract_phones(row["phone"])
                w.writerow([
                    row["id"], seg_label, row["name"], row["city"], row["state"], row["clinic_type"],
                    raw_ph, kind, wa_num, make_clinic_wa_link(row["name"], row["city"], wa_num),
                    row["email"] or "", row["address"] or "", row["website"] or ""
                ])
        return len(rows_list)

    ncr_phone_only = [r for r in ncr_rows if extract_phones(r["phone"])[0]]
    csv_counts = {
        "01_ncr_all_phone_verified_clinics.csv": write_clinic_csv("01_ncr_all_phone_verified_clinics.csv", ncr_phone_only, "Delhi NCR Phone-Verified"),
        "02_ncr_new_delhi_clinics.csv": write_clinic_csv("02_ncr_new_delhi_clinics.csv", [r for r in ncr_phone_only if r["city"] == "New Delhi"], "New Delhi"),
        "03_ncr_gurugram_clinics.csv": write_clinic_csv("03_ncr_gurugram_clinics.csv", [r for r in ncr_phone_only if r["city"] == "Gurugram"], "Gurugram"),
        "04_ncr_noida_greater_noida_clinics.csv": write_clinic_csv("04_ncr_noida_greater_noida_clinics.csv", [r for r in ncr_phone_only if r["city"] in ("Noida", "Greater Noida")], "Noida / Greater Noida"),
        "05_ncr_faridabad_ghaziabad_clinics.csv": write_clinic_csv("05_ncr_faridabad_ghaziabad_clinics.csv", [r for r in ncr_phone_only if r["city"] in ("Faridabad", "Ghaziabad")], "Faridabad / Ghaziabad"),
        "07_tier1_bengaluru_phone.csv": write_clinic_csv("07_tier1_bengaluru_phone.csv", [r for r in t1_rows if r["city"] == "Bengaluru"], "Bengaluru Metro"),
        "08_tier1_mumbai_mmr_phone.csv": write_clinic_csv("08_tier1_mumbai_mmr_phone.csv", [r for r in t1_rows if r["city"] in ("Mumbai", "Navi Mumbai", "Thane")], "Mumbai MMR"),
        "09_tier1_hyderabad_secunderabad_phone.csv": write_clinic_csv("09_tier1_hyderabad_secunderabad_phone.csv", [r for r in t1_rows if r["city"] in ("Hyderabad", "Secunderabad")], "Hyderabad Metro"),
        "10_tier1_chennai_phone.csv": write_clinic_csv("10_tier1_chennai_phone.csv", [r for r in t1_rows if r["city"] == "Chennai"], "Chennai Metro"),
        "11_tier1_pune_phone.csv": write_clinic_csv("11_tier1_pune_phone.csv", [r for r in t1_rows if r["city"] == "Pune"], "Pune Metro"),
    }
    with open(os.path.join(csv_dir, "06_ncr_dental_colleges_student_kits.csv"), "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["ERP_ID", "DCI_ID", "College_Name", "City", "State", "Management", "Courses", "Phone", "WhatsApp_E164", "WhatsApp_Pitch_URL", "Email", "Address", "Website"])
        for row in college_rows:
            raw_ph, wa_num, _ = extract_phones(row["phone"])
            w.writerow([
                row["id"], row["dci_id"] or "", row["name"], row["city"], row["state"],
                row["mgmt_type"] or "", row["courses"] or "", raw_ph, wa_num,
                make_college_wa_link(row["name"], row["city"], wa_num),
                row["email"] or "", row["address"] or "", row["website"] or ""
            ])
    csv_counts["06_ncr_dental_colleges_student_kits.csv"] = len(college_rows)

    print(f"Saved {OUT_XLSX} + {len(csv_counts)} CSVs in {csv_dir}")
    print(f"CSV counts: {csv_counts}")
    print(f"NCR clinics: {len(ncr_rows)} (phone={ncr_phone_total}, WA={ncr_wa_total})")
    print(f"Tier-1 clinics with phone: {len(t1_rows)} (WA={t1_wa_total})")
    print(f"NCR & adjacent colleges: {len(college_rows)} (phone={col_phone_total}, WA={col_wa_total})")


if __name__ == "__main__":
    main()
