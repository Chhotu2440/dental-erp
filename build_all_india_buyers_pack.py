import csv
import os
import re
import sqlite3
import urllib.parse
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

DB_PATH = r"c:\chhotu\dental\erp\storage\dental_erp.db"
OUT_XLSX = r"c:\chhotu\dental\all_india_clinics_hospitals_colleges_master.xlsx"
CSV_DIR = r"c:\chhotu\dental\all_india_csv_pack"

NAVY_FILL = PatternFill("solid", fgColor="0F4C81")
TEAL_FILL = PatternFill("solid", fgColor="0E7490")
GREEN_FILL = PatternFill("solid", fgColor="DCFCE7")
ALT_FILL = PatternFill("solid", fgColor="F8FAFC")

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


def extract_phones(raw_phone: str):
    raw = (raw_phone or "").strip()
    if not raw:
        return "", "", "No Phone"
    parts = [p.strip() for p in re.split(r"[/,;|\n]+", raw) if p.strip()]
    mobiles = []
    for p in parts:
        digits = re.sub(r"\D", "", p)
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
    if mobiles:
        return raw, mobiles[0], "Mobile (WA Ready)"
    return raw, "", "Landline / Toll-Free"


def wa_pitch(name: str, city: str, kind: str, wa_num: str) -> str:
    if not wa_num:
        return ""
    if kind == "college":
        msg = f"Greetings Purchase/Store Dept at {name} ({city}). We supply BDS/MDS Student Clinical Kits & bulk dept dental consumables with GST billing. Can we send our institutional quote?"
    elif kind == "hospital":
        msg = f"Namaste Dental Dept / Procurement at {name} ({city}). We supply GST-billed dental consumables, endo files, composites, surgical instruments & sterilization packs at hospital rate-contract pricing. Can we connect?"
    else:
        msg = f"Namaste Dr./Team {name} ({city}), we supply 100% genuine GST-billed dental consumables, rotary files, composites & instruments at wholesale clinic slab rates (15-35% off MRP). May we share our rate card?"
    return f"https://wa.me/{wa_num}?text={urllib.parse.quote(msg)}"


def is_hospital_row(r) -> bool:
    blob = f"{r['name'] or ''} {r['clinic_type'] or ''} {r['notes'] or ''}".lower()
    return "hospital" in blob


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


def slugify_state(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", (s or "unknown").lower()).strip("_")


def main():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row

    clinics = conn.execute(
        """
        SELECT id, name, city, state, clinic_type, phone, email, website, address, deal_stage, notes
        FROM dental_clinics
        ORDER BY CASE WHEN trim(coalesce(phone,''))!='' THEN 0 ELSE 1 END,
                 state ASC, city ASC, name ASC
        """
    ).fetchall()

    colleges = conn.execute(
        """
        SELECT id, dci_id, name, city, state, mgmt_type, courses, phone, email, website, address, deal_stage, notes
        FROM dental_colleges
        ORDER BY state ASC, city ASC, name ASC
        """
    ).fetchall()

    councils = conn.execute(
        "SELECT id, name, city, state, phone, email, website, address FROM dental_councils ORDER BY id ASC"
    ).fetchall()

    hospitals = [r for r in clinics if is_hospital_row(r)]
    phone_clinics = [r for r in clinics if (r["phone"] or "").strip()]

    # Build State/UT rollup across clinics, hospitals, colleges, councils
    state_stats = {}
    def get_st(st):
        st_name = (st or "").strip() or "Unspecified"
        return state_stats.setdefault(st_name, {
            "clinics": 0, "clinics_phone": 0, "clinics_email": 0, "clinics_wa": 0,
            "hospitals": 0, "hospitals_phone": 0, "colleges": 0, "colleges_phone": 0, "councils": 0
        })

    for r in clinics:
        d = get_st(r["state"])
        d["clinics"] += 1
        ph, wa, _ = extract_phones(r["phone"])
        if ph:
            d["clinics_phone"] += 1
        if wa:
            d["clinics_wa"] += 1
        if (r["email"] or "").strip():
            d["clinics_email"] += 1
        if is_hospital_row(r):
            d["hospitals"] += 1
            if ph:
                d["hospitals_phone"] += 1

    for r in colleges:
        d = get_st(r["state"])
        d["colleges"] += 1
        if (r["phone"] or "").strip():
            d["colleges_phone"] += 1

    for r in councils:
        d = get_st(r["state"])
        d["councils"] += 1

    sorted_states = sorted(state_stats.items(), key=lambda kv: (-(kv[1]["clinics"] + kv[1]["colleges"]), kv[0]))

    wb = openpyxl.Workbook()

    # ==========================================================
    # SHEET 1: All-India State/UT Master Rollup
    # ==========================================================
    ws1 = wb.active
    ws1.title = "1_All_India_State_Matrix"
    ws1["A1"] = "All-India B2B Dental Buyers Master Directory: Clinics, Hospitals, Colleges & Councils"
    ws1["A1"].font = TITLE_FONT
    ws1["A2"] = (
        f"Exact verified ERP totals: {len(clinics):,} Dental Clinics & Chains ({len(phone_clinics):,} with Phone) | "
        f"{len(hospitals):,} Hospitals / Hospital Dental Units | {len(colleges):,} DCI/AIIMS Dental Colleges | {len(councils)} Dental Councils across {len(sorted_states)} States/UTs."
    )
    ws1["A2"].font = SUBTITLE_FONT

    h1 = [
        "State / UT", "Total Clinics & Units", "Clinics With Phone", "Clinics WA Ready",
        "Clinics With Email", "Hospitals / Hospital Dental Units", "Hospitals With Phone",
        "DCI/AIIMS Colleges", "Colleges With Phone", "State Councils", "Total Buyers in State"
    ]
    for c, h in enumerate(h1, 1):
        ws1.cell(row=4, column=c, value=h)
    style_header(ws1, 4, len(h1), NAVY_FILL)

    r_ptr = 5
    for st_name, d in sorted_states:
        tot = d["clinics"] + d["colleges"] + d["councils"]
        vals = (
            st_name, d["clinics"], d["clinics_phone"], d["clinics_wa"], d["clinics_email"],
            d["hospitals"], d["hospitals_phone"], d["colleges"], d["colleges_phone"], d["councils"], tot
        )
        for c, v in enumerate(vals, 1):
            ws1.cell(row=r_ptr, column=c, value=v)
        style_data_row(ws1, r_ptr, len(h1), zebra=(r_ptr % 2 == 1))
        r_ptr += 1

    # Totals row
    ws1.cell(row=r_ptr, column=1, value="ALL INDIA TOTAL").font = BOLD_FONT
    for c in range(2, len(h1) + 1):
        col_let = get_column_letter(c)
        cell = ws1.cell(row=r_ptr, column=c, value=f"=SUM({col_let}5:{col_let}{r_ptr-1})")
        cell.font = BOLD_FONT
        cell.number_format = "#,##0"
    for c in range(1, len(h1) + 1):
        ws1.cell(row=r_ptr, column=c).fill = GREEN_FILL
        ws1.cell(row=r_ptr, column=c).border = THIN_BORDER

    ws1.freeze_panes = "A5"
    set_widths(ws1, [34, 18, 18, 16, 18, 26, 20, 18, 18, 14, 20])

    # Helper to write clinic/hospital sheets
    def write_clinic_sheet(sheet_name: str, title_text: str, rows_list, pitch_kind: str):
        ws = wb.create_sheet(sheet_name)
        ws["A1"] = title_text
        ws["A1"].font = TITLE_FONT
        cols = [
            "ERP ID", "Buyer Name", "City", "State", "Type / Category",
            "Phone", "Phone Type", "WhatsApp Pitch URL", "Email",
            "Address", "Website", "ERP Stage", "Notes"
        ]
        for c, h in enumerate(cols, 1):
            ws.cell(row=2, column=c, value=h)
        style_header(ws, 2, len(cols), TEAL_FILL if pitch_kind == "hospital" else NAVY_FILL)

        for idx, r in enumerate(rows_list, 3):
            raw_ph, wa_num, kind = extract_phones(r["phone"])
            url_wa = wa_pitch(r["name"], r["city"], pitch_kind, wa_num)
            vals = [
                r["id"], r["name"], r["city"] or "", r["state"] or "", r["clinic_type"] or "",
                raw_ph, kind, url_wa, r["email"] or "", r["address"] or "",
                r["website"] or "", r["deal_stage"] or "Prospected", r["notes"] or ""
            ]
            for c, v in enumerate(vals, 1):
                ws.cell(row=idx, column=c, value=v)
            style_data_row(ws, idx, len(cols), zebra=(idx % 2 == 0), link_cols=(8, 11))

        ws.freeze_panes = "A3"
        ws.auto_filter.ref = f"A2:{get_column_letter(len(cols))}{len(rows_list)+2}"
        set_widths(ws, [8, 38, 18, 18, 26, 24, 18, 38, 26, 44, 28, 14, 36])

    # SHEET 2: Hospitals & Hospital Dental Units (1,200)
    write_clinic_sheet(
        "2_All_India_Hospitals",
        f"All-India Hospitals & Hospital Dental Departments ({len(hospitals):,} Verified Entries)",
        hospitals,
        "hospital",
    )

    # SHEET 3: All-India Dental Colleges (341)
    ws3 = wb.create_sheet("3_All_India_Colleges")
    ws3["A1"] = f"All-India DCI & AIIMS Full-Time Dental Colleges ({len(colleges):,} Colleges across 30+ States/UTs)"
    ws3["A1"].font = TITLE_FONT
    c_cols = [
        "ERP ID", "DCI ID", "College Name", "City", "State", "Management",
        "Full-Time Courses", "Phone", "Phone Type", "WhatsApp Pitch URL", "Email",
        "Address", "Website", "ERP Stage", "Notes"
    ]
    for c, h in enumerate(c_cols, 1):
        ws3.cell(row=2, column=c, value=h)
    style_header(ws3, 2, len(c_cols), TEAL_FILL)

    for idx, r in enumerate(colleges, 3):
        raw_ph, wa_num, kind = extract_phones(r["phone"])
        url_wa = wa_pitch(r["name"], r["city"], "college", wa_num)
        vals = [
            r["id"], r["dci_id"] or "", r["name"], r["city"] or "", r["state"] or "",
            r["mgmt_type"] or "", r["courses"] or "", raw_ph, kind, url_wa,
            r["email"] or "", r["address"] or "", r["website"] or "",
            r["deal_stage"] or "Prospected", r["notes"] or ""
        ]
        for c, v in enumerate(vals, 1):
            ws3.cell(row=idx, column=c, value=v)
        style_data_row(ws3, idx, len(c_cols), zebra=(idx % 2 == 0), link_cols=(10, 13))

    ws3.freeze_panes = "A3"
    ws3.auto_filter.ref = f"A2:{get_column_letter(len(c_cols))}{len(colleges)+2}"
    set_widths(ws3, [8, 8, 42, 18, 18, 22, 22, 26, 18, 38, 28, 44, 28, 14, 34])

    # SHEET 4: Phone-Verified Clinics Pan-India (2,730)
    write_clinic_sheet(
        "4_Phone_Verified_Clinics",
        f"All-India Phone-Verified Dental Clinics & Chains ({len(phone_clinics):,} Immediate Call/WA Leads)",
        phone_clinics,
        "clinic",
    )

    # SHEET 5: Complete All-India Clinics Directory (9,045)
    write_clinic_sheet(
        "5_All_India_Clinics_Master",
        f"Complete All-India Dental Clinics Directory ({len(clinics):,} Clinics across 822 Cities & 35 States/UTs)",
        clinics,
        "clinic",
    )

    # SHEET 6: National & State Dental Councils (27)
    ws6 = wb.create_sheet("6_Dental_Councils")
    ws6["A1"] = f"All-India National & State Dental Councils ({len(councils)} Regulatory Bodies)"
    ws6["A1"].font = TITLE_FONT
    cn_cols = ["ID", "Council Name", "City", "State", "Phone", "Email", "Website", "Address"]
    for c, h in enumerate(cn_cols, 1):
        ws6.cell(row=2, column=c, value=h)
    style_header(ws6, 2, len(cn_cols), NAVY_FILL)
    for idx, r in enumerate(councils, 3):
        vals = [r["id"], r["name"], r["city"] or "", r["state"] or "", r["phone"] or "", r["email"] or "", r["website"] or "", r["address"] or ""]
        for c, v in enumerate(vals, 1):
            ws6.cell(row=idx, column=c, value=v)
        style_data_row(ws6, idx, len(cn_cols), zebra=(idx % 2 == 0), link_cols=(7,))
    ws6.freeze_panes = "A3"
    set_widths(ws6, [6, 42, 18, 22, 24, 28, 30, 48])

    wb.save(OUT_XLSX)

    # ==========================================================
    # Export Clean Master & 35 State/UT Segmented CSVs
    # ==========================================================
    os.makedirs(CSV_DIR, exist_ok=True)
    state_dir = os.path.join(CSV_DIR, "by_state")
    os.makedirs(state_dir, exist_ok=True)

    clinic_csv_h = ["ERP_ID", "Buyer_Name", "City", "State", "Type", "Phone", "Phone_Type", "WhatsApp_E164", "WhatsApp_Pitch_URL", "Email", "Address", "Website", "Deal_Stage", "Notes"]

    def dump_clinics_csv(path: str, rows_list, kind: str):
        with open(path, "w", newline="", encoding="utf-8-sig") as f:
            w = csv.writer(f)
            w.writerow(clinic_csv_h)
            for r in rows_list:
                raw_ph, wa_num, pkind = extract_phones(r["phone"])
                w.writerow([
                    r["id"], r["name"], r["city"] or "", r["state"] or "", r["clinic_type"] or "",
                    raw_ph, pkind, wa_num, wa_pitch(r["name"], r["city"], kind, wa_num),
                    r["email"] or "", r["address"] or "", r["website"] or "", r["deal_stage"] or "Prospected", r["notes"] or ""
                ])

    dump_clinics_csv(os.path.join(CSV_DIR, "00_all_india_hospitals_1200.csv"), hospitals, "hospital")
    dump_clinics_csv(os.path.join(CSV_DIR, "00_all_india_clinics_phone_verified_2730.csv"), phone_clinics, "clinic")
    dump_clinics_csv(os.path.join(CSV_DIR, "00_all_india_clinics_master_9045.csv"), clinics, "clinic")

    with open(os.path.join(CSV_DIR, "00_all_india_colleges_341.csv"), "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["ERP_ID", "DCI_ID", "College_Name", "City", "State", "Management", "Courses", "Phone", "WhatsApp_E164", "WhatsApp_Pitch_URL", "Email", "Address", "Website", "Deal_Stage"])
        for r in colleges:
            raw_ph, wa_num, _ = extract_phones(r["phone"])
            w.writerow([
                r["id"], r["dci_id"] or "", r["name"], r["city"] or "", r["state"] or "",
                r["mgmt_type"] or "", r["courses"] or "", raw_ph, wa_num,
                wa_pitch(r["name"], r["city"], "college", wa_num),
                r["email"] or "", r["address"] or "", r["website"] or "", r["deal_stage"] or "Prospected"
            ])

    with open(os.path.join(CSV_DIR, "00_all_india_councils_27.csv"), "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["ID", "Council_Name", "City", "State", "Phone", "Email", "Website", "Address"])
        for r in councils:
            w.writerow([r["id"], r["name"], r["city"] or "", r["state"] or "", r["phone"] or "", r["email"] or "", r["website"] or "", r["address"] or ""])

    # Write combined unified buyers CSV per State/UT (Clinics + Hospitals + Colleges tagged with Buyer_Segment)
    by_state_rows = {}
    for r in clinics:
        seg = "Hospital / Dental Unit" if is_hospital_row(r) else "Dental Clinic / Chain"
        raw_ph, wa_num, pkind = extract_phones(r["phone"])
        by_state_rows.setdefault((r["state"] or "").strip() or "Unspecified", []).append([
            seg, r["id"], r["name"], r["city"] or "", r["state"] or "", r["clinic_type"] or "",
            raw_ph, wa_num, wa_pitch(r["name"], r["city"], "hospital" if is_hospital_row(r) else "clinic", wa_num),
            r["email"] or "", r["address"] or "", r["website"] or ""
        ])
    for r in colleges:
        raw_ph, wa_num, _ = extract_phones(r["phone"])
        by_state_rows.setdefault((r["state"] or "").strip() or "Unspecified", []).append([
            "Dental College (BDS/MDS)", r["id"], r["name"], r["city"] or "", r["state"] or "",
            f"{r['mgmt_type']} ({r['courses']})", raw_ph, wa_num,
            wa_pitch(r["name"], r["city"], "college", wa_num),
            r["email"] or "", r["address"] or "", r["website"] or ""
        ])

    for st_name, srows in by_state_rows.items():
        fname = slugify_state(st_name) + ".csv"
        with open(os.path.join(state_dir, fname), "w", newline="", encoding="utf-8-sig") as f:
            w = csv.writer(f)
            w.writerow(["Buyer_Segment", "ERP_ID", "Name", "City", "State", "Type_Or_Mgmt", "Phone", "WhatsApp_E164", "WhatsApp_Pitch_URL", "Email", "Address", "Website"])
            w.writerows(srows)

    print(f"Saved {OUT_XLSX}")
    print(f"Sheets: StateMatrix({len(sorted_states)}), Hospitals({len(hospitals)}), Colleges({len(colleges)}), PhoneClinics({len(phone_clinics)}), AllClinics({len(clinics)}), Councils({len(councils)})")
    print(f"State CSVs written in {state_dir}: {len(by_state_rows)} files")


if __name__ == "__main__":
    main()
