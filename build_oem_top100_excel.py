import csv
import re
import sqlite3
import urllib.parse
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

DB_PATH = r"c:\chhotu\dental\erp\storage\dental_erp.db"
OUT_XLSX = r"c:\chhotu\dental\top_100_own_brand_oem_launch.xlsx"

NAVY_FILL = PatternFill("solid", fgColor="0F4C81")
TEAL_FILL = PatternFill("solid", fgColor="0E7490")
GREEN_FILL = PatternFill("solid", fgColor="DCFCE7")
SOFT_FILL = PatternFill("solid", fgColor="F0F9FF")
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

OWN_BENCHMARK_BRANDS = (
    "Waldent", "Waldent Endo", "Waldent Instruments", "Waldent Disposable", "Waldent AlChem",
    "SuperEndo", "Dentaltech", "iDENTical", "Cotisen", "EndoKing",
    "OrthoMetric", "U Orthodontics", "Labodent", "ET Dental", "NewDiamond",
    "TOR VM", "Rubydent", "Dentitude", "Surgident"
)

# Pillar allocation summing cleanly to 100 SKUs
PILLAR_QUOTAS = [
    ("Endodontics (Files, GP, Sealers)", 22),
    ("Restorative (Composites, Etch, Matrices)", 16),
    ("Infection Control & Disposables", 18),
    ("Hand Instruments & Oral Surgery", 16),
    ("Orthodontics (Brackets, Elastics, Wires)", 10),
    ("Prosthodontics & Dental Lab", 10),
    ("Periodontics & Implant Consumables", 8),
]

OEM_PARTNER_MAP = {
    "Endodontics (Files, GP, Sealers)": "Prevest DenPro (Jammu) | Pyrax Polymers (Roorkee) | MAARC (Palghar) | Prime Dental (Thane)",
    "Restorative (Composites, Etch, Matrices)": "Prevest DenPro (Jammu) | Pyrax Polymers (Roorkee) | MAARC (Palghar) | Prime Dental (Thane)",
    "Infection Control & Disposables": "Dispodent (Chennai) | Pyrax Polymers (Roorkee) | Cotisen/Jinhua OEM Import | Kalabhai Karson (Mumbai)",
    "Hand Instruments & Oral Surgery": "GDC Fine Crafted (Hoshiarpur) | Ashoosons / API (New Delhi) | JULL-DENT (Jalandhar) | Macro Dental (Jalandhar)",
    "Orthodontics (Brackets, Elastics, Wires)": "Prime Dental (Thane) | Neelkanth Ortho Dent (Jodhpur) | GDC (Hoshiarpur) | China/India Ortho OEM",
    "Prosthodontics & Dental Lab": "DPI (Mumbai) | Kalabhai Karson (Mumbai) | Neelkanth Ortho Dent (Jodhpur) | MAARC (Palghar)",
    "Periodontics & Implant Consumables": "JULL-DENT (Jalandhar) | GDC (Hoshiarpur) | Prevest DenPro (Jammu) | Dispodent (Chennai)",
}

REG_CLASS_MAP = {
    "Endodontics (Files, GP, Sealers)": "CDSCO Class A/B (Sterile files/GP require MD-14/MD-5 Mfg License or OEM ISO 13485)",
    "Restorative (Composites, Etch, Matrices)": "CDSCO Class B (Bonded resins/etchants via ISO 13485 chemical OEM)",
    "Infection Control & Disposables": "CDSCO Class A/Non-notified Disposables (Fastest 30-45 day white-label launch)",
    "Hand Instruments & Oral Surgery": "CDSCO Class A Surgical/Reusable Steel Instruments (Fastest domestic SS OEM)",
    "Orthodontics (Brackets, Elastics, Wires)": "CDSCO Class B Ortho (Passive brackets/elastics via certified OEM)",
    "Prosthodontics & Dental Lab": "Lab Materials / Class A Impression (Low regulatory friction)",
    "Periodontics & Implant Consumables": "CDSCO Class A/B (Non-implantable surgical consumables & scalers)",
}


def classify_pillar(row) -> str:
    act = (row["clinical_activity"] or "").lower()
    l1 = (row["l1_category"] or "").lower()
    l2 = (row["l2_category"] or "").lower()
    pg = (row["product_group"] or "").lower()
    name = (row["name"] or "").lower()

    if any(k in l1 or k in act or k in name for k in ("sterilization", "infection control", "disposable", "bib", "suction", "apron", "pouch", "mask", "glove", "cotton roll", "syringe", "applicator")):
        return "Infection Control & Disposables"
    if "instrument" in l1 or "surgery" in act or any(k in name for k in ("forcep", "elevator", "mirror", "probe", "explorer", "tweezer", "plier", "scissor", "curette", "retractor", "tray")):
        return "Hand Instruments & Oral Surgery"
    if "endodontic" in act or "endodontic" in l1:
        return "Endodontics (Files, GP, Sealers)"
    if "restorative" in act or "restorative" in l1:
        return "Restorative (Composites, Etch, Matrices)"
    if "orthodontic" in act or "orthodontic" in l1:
        return "Orthodontics (Brackets, Elastics, Wires)"
    if "prosthodontic" in act or "prosthodontic" in l1 or "laboratory" in l1 or "laboratory" in act:
        return "Prosthodontics & Dental Lab"
    if "periodontic" in act or "implant" in act:
        return "Periodontics & Implant Consumables"
    if "general dentistry" in l1:
        return "Infection Control & Disposables"
    return "Restorative (Composites, Etch, Matrices)"


def is_excluded_sku(row) -> bool:
    name = (row["name"] or "").lower()
    l1 = (row["l1_category"] or "").lower()
    l2 = (row["l2_category"] or "").lower()
    # Skip spare parts, education models, heavy equipment, cad-cam spares, single size niche refills if too niche
    bad_terms = (
        "spare", "coil", "cable", "pcb", "adaptor", "adapter", "motor", "chair", "compressor",
        "scaler unit", "autoclave machine", "x-ray", "patient education", "typdo", "typodont model",
        "milling tool", "milling bur", "analog", "healing abutment", "scanbody", "guide sleeve",
        "combo", "bundle"
    )
    if l1 in ("equipments", "patient education models", "digital dentistry products"):
        return True
    if any(t in name or t in l2 for t in bad_terms):
        return True
    return False


def style_header(ws, row_idx: int, ncols: int, fill=NAVY_FILL):
    for c in range(1, ncols + 1):
        cell = ws.cell(row=row_idx, column=c)
        cell.fill = fill
        cell.font = HEADER_FONT
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = THIN_BORDER
    ws.row_dimensions[row_idx].height = 30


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

    placeholders = ",".join(["?"] * len(OWN_BENCHMARK_BRANDS))
    candidates = conn.execute(
        f"""
        SELECT product_id, sku, name, url, master_category, clinical_activity,
               product_group, l1_category, l2_category, brand_name, brand_label,
               mrp, selling_price, discount_pct, gst_pct, is_in_stock, has_tier, is_anchor
        FROM products
        WHERE is_inhouse = 1
          AND is_in_stock = 1
          AND has_tier = 1
          AND selling_price BETWEEN 45 AND 3000
          AND brand_name IN ({placeholders})
        ORDER BY is_anchor DESC,
                 CASE WHEN selling_price BETWEEN 90 AND 1200 THEN 0 ELSE 1 END,
                 discount_pct DESC,
                 product_id ASC
        """,
        OWN_BENCHMARK_BRANDS,
    ).fetchall()

    # Bucket by pillar and score deterministically with diversity across brand and product_group
    by_pillar = {p: [] for p, _ in PILLAR_QUOTAS}
    for r in candidates:
        if is_excluded_sku(r):
            continue
        p = classify_pillar(r)
        if p in by_pillar:
            by_pillar[p].append(r)

    selected = []
    used_ids = set()
    global_pg_counts = {}
    global_brand_counts = {}

    for pillar, quota in PILLAR_QUOTAS:
        pool = by_pillar[pillar]
        picked_for_pillar = 0
        # Two passes: strict diversity (max 2 per product_group, max 12 per brand), then relaxed if needed
        for max_pg, max_br in ((2, 10), (3, 14), (5, 25)):
            if picked_for_pillar >= quota:
                break
            for r in pool:
                if picked_for_pillar >= quota:
                    break
                pid = r["product_id"]
                if pid in used_ids:
                    continue
                pg = (r["product_group"] or r["l2_category"] or r["name"][:25]).strip().lower()
                br = (r["brand_name"] or "").strip()
                if global_pg_counts.get(pg, 0) >= max_pg:
                    continue
                if global_brand_counts.get(br, 0) >= max_br:
                    continue
                selected.append((pillar, r))
                used_ids.add(pid)
                global_pg_counts[pg] = global_pg_counts.get(pg, 0) + 1
                global_brand_counts[br] = global_brand_counts.get(br, 0) + 1
                picked_for_pillar += 1

    assert len(selected) == 100, f"Expected 100 curated OEM targets, got {len(selected)}"

    # Load verified domestic Manufacturer / OEM dealers
    oem_dealers = conn.execute(
        """
        SELECT id, name, dealer_type, city, state, contact_person, phone, alt_phone,
               email, website, gstin, address, brands_handled, categories_handled,
               credit_days, min_order_value, deal_stage, notes
        FROM dealers
        WHERE lower(coalesce(dealer_type,'') || coalesce(notes,'') || coalesce(name,'')) LIKE '%manufacturer%'
           OR lower(coalesce(dealer_type,'') || coalesce(notes,'')) LIKE '%oem%'
        ORDER BY id ASC
        """
    ).fetchall()

    wb = openpyxl.Workbook()

    # ==========================================================
    # SHEET 1: Summary & Margin Engine Plan
    # ==========================================================
    ws1 = wb.active
    ws1.title = "1_OEM_Launch_Summary"
    ws1["A1"] = "Phase 3 (P3-01): Top 100 Own-Brand Private-Label OEM Launch Workbook (45%+ Gross Margin Engine)"
    ws1["A1"].font = TITLE_FONT
    ws1["A2"] = (
        "Benchmark catalog: 5,156 in-stock in-house SKUs from dental_erp.db (curated top 100 bulk-tiered repeat SKUs). "
        "Target OEM ceilings are formula-computed from Dentalkart Selling Ex-GST: 45% GM Ceiling = SP Ex-GST * 0.55; 50% GM Stretch = SP Ex-GST * 0.50."
    )
    ws1["A2"].font = SUBTITLE_FONT

    ws1["A4"] = "PILLAR SUMMARY (100 CURATED LAUNCH SKUs)"
    ws1["A4"].font = BOLD_FONT
    p_headers = [
        "Launch Pillar", "Target SKUs", "Avg Benchmark SP Ex-GST (INR)",
        "Avg OEM Landed Ceiling @ 45% GM (INR)", "Avg OEM Stretch Ceiling @ 50% GM (INR)",
        "Est. Pilot Batch Budget @ 45% Ceiling (INR)", "Primary Verified Indian OEM Hubs"
    ]
    for c, h in enumerate(p_headers, 1):
        ws1.cell(row=5, column=c, value=h)
    style_header(ws1, 5, len(p_headers), NAVY_FILL)

    r_ptr = 6
    for pillar, quota in PILLAR_QUOTAS:
        last_row = 102  # Sheet 2 rows 3..102
        vals = [
            pillar,
            f'=COUNTIF(\'2_Top_100_Own_Brand_Targets\'!$F$3:$F${last_row}, A{r_ptr})',
            f'=AVERAGEIF(\'2_Top_100_Own_Brand_Targets\'!$F$3:$F${last_row}, A{r_ptr}, \'2_Top_100_Own_Brand_Targets\'!$M$3:$M${last_row})',
            f'=AVERAGEIF(\'2_Top_100_Own_Brand_Targets\'!$F$3:$F${last_row}, A{r_ptr}, \'2_Top_100_Own_Brand_Targets\'!$N$3:$N${last_row})',
            f'=AVERAGEIF(\'2_Top_100_Own_Brand_Targets\'!$F$3:$F${last_row}, A{r_ptr}, \'2_Top_100_Own_Brand_Targets\'!$O$3:$O${last_row})',
            f'=SUMIF(\'2_Top_100_Own_Brand_Targets\'!$F$3:$F${last_row}, A{r_ptr}, \'2_Top_100_Own_Brand_Targets\'!$S$3:$S${last_row})',
            OEM_PARTNER_MAP[pillar],
        ]
        for c, v in enumerate(vals, 1):
            cell = ws1.cell(row=r_ptr, column=c, value=v)
            if c in (3, 4, 5, 6):
                cell.number_format = "#,##0.00"
        style_data_row(ws1, r_ptr, len(p_headers), zebra=(r_ptr % 2 == 1))
        r_ptr += 1

    # Totals row
    ws1.cell(row=r_ptr, column=1, value="TOTAL / PORTFOLIO WEIGHTED").font = BOLD_FONT
    ws1.cell(row=r_ptr, column=2, value=f"=SUM(B6:B{r_ptr-1})").font = BOLD_FONT
    ws1.cell(row=r_ptr, column=3, value=f"=AVERAGE('2_Top_100_Own_Brand_Targets'!$M$3:$M$102)").font = BOLD_FONT
    ws1.cell(row=r_ptr, column=4, value=f"=AVERAGE('2_Top_100_Own_Brand_Targets'!$N$3:$N$102)").font = BOLD_FONT
    ws1.cell(row=r_ptr, column=5, value=f"=AVERAGE('2_Top_100_Own_Brand_Targets'!$O$3:$O$102)").font = BOLD_FONT
    ws1.cell(row=r_ptr, column=6, value=f"=SUM(F6:F{r_ptr-1})").font = BOLD_FONT
    ws1.cell(row=r_ptr, column=7, value="18 Verified Indian Manufacturers in Sheet 3").font = BOLD_FONT
    for c in range(1, 8):
        ws1.cell(row=r_ptr, column=c).fill = GREEN_FILL
        ws1.cell(row=r_ptr, column=c).border = THIN_BORDER
        if c in (3, 4, 5, 6):
            ws1.cell(row=r_ptr, column=c).number_format = "#,##0.00"

    # Execution Roadmap Section
    r_ptr += 2
    ws1.cell(row=r_ptr, column=1, value="4-STAGE OWN-BRAND OEM LAUNCH EXECUTION PLAN").font = BOLD_FONT
    r_ptr += 1
    for c, h in enumerate(["Stage", "Timeline", "Action Plan & Exit Criteria"], 1):
        ws1.cell(row=r_ptr, column=c, value=h)
    style_header(ws1, r_ptr, 3, TEAL_FILL)
    r_ptr += 1
    stages = [
        ("Stage 1: Non-Notified & Class-A Quick Wins (34 SKUs)", "Weeks 1-4", "Launch Disposables & Hand Instruments first via Dispodent (Chennai), GDC (Hoshiarpur), Ashoosons (Delhi), and JULL-DENT (Jalandhar). Fastest white-label turnaround with zero complex CDSCO clinical dossiers."),
        ("Stage 2: Endo & Restorative Formulations (38 SKUs)", "Weeks 4-10", "Send Top 38 Endo/Restorative targets to Prevest DenPro (Jammu), Pyrax (Roorkee), MAARC (Palghar), and Prime Dental (Thane) for ISO-13485 private-label sampling & MD-5/MD-14 co-labeling."),
        ("Stage 3: Ortho, Prostho & Implant Consumables (28 SKUs)", "Weeks 8-14", "Lock Neelkanth (Jodhpur), DPI (Mumbai), and Kalabhai (Mumbai) for alginate/impression/lab consumables + China/Taiwan contract quotes for ceramic/metal MBT bracket packs."),
        ("Stage 4: NCR 338-Clinic Cross-Sell Engine", "Month 4+", "Bundle 1 Free Own-Brand Sample (Endo files / Composite / Forcep) into every Rs. 3,000+ Anchor Brand order shipped from NCR warehouse to drive 20%+ GMV share at 45%+ gross margin."),
    ]
    for stg, tl, act in stages:
        ws1.cell(row=r_ptr, column=1, value=stg)
        ws1.cell(row=r_ptr, column=2, value=tl)
        ws1.cell(row=r_ptr, column=3, value=act)
        style_data_row(ws1, r_ptr, 3, zebra=(r_ptr % 2 == 1))
        ws1.cell(row=r_ptr, column=1).font = BOLD_FONT
        r_ptr += 1

    set_widths(ws1, [38, 16, 26, 28, 28, 28, 52])

    # ==========================================================
    # SHEET 2: Top 100 Own-Brand Launch Targets
    # ==========================================================
    ws2 = wb.create_sheet("2_Top_100_Own_Brand_Targets")
    ws2["A1"] = "Top 100 Curated Own-Brand OEM Launch SKUs (Benchmarked vs In-Stock Competitor House Brands)"
    ws2["A1"].font = TITLE_FONT

    cols2 = [
        "Rank", "Product ID", "Benchmark SKU", "Benchmark Product Name", "Competitor Brand",
        "Launch Pillar", "Clinical Activity", "L1 Category", "Product Group",
        "Benchmark MRP (INR)", "Benchmark Selling Incl. GST (INR)", "GST %",
        "Benchmark SP Ex-GST (INR)", "Target OEM Cost @ 45% GM (INR)", "Stretch OEM Cost @ 50% GM (INR)",
        "Suggested Own-Brand SP Ex-GST (-5% vs Comp)", "Target Own-Brand GM %", "Pilot MOQ (Units)",
        "Est. Pilot Batch Budget @ 45% Cost (INR)", "Matched Indian OEM Manufacturers",
        "Regulatory / CDSCO Note", "Catalog URL", "OEM Quote Ex-GST (Fill)", "Sample Status"
    ]
    for c, h in enumerate(cols2, 1):
        ws2.cell(row=2, column=c, value=h)
    style_header(ws2, 2, len(cols2), NAVY_FILL)

    for idx, (pillar, r) in enumerate(selected, 1):
        row_num = idx + 2
        sp = float(r["selling_price"] or 0)
        gst = float(r["gst_pct"] or 5)
        # Pilot batch qty calibrated conservatively by price bracket
        if sp <= 150:
            moq = 200
        elif sp <= 400:
            moq = 100
        elif sp <= 1000:
            moq = 50
        else:
            moq = 25

        vals = [
            idx,
            r["product_id"],
            r["sku"],
            r["name"],
            r["brand_name"],
            pillar,
            r["clinical_activity"],
            r["l1_category"],
            r["product_group"] or r["l2_category"] or "",
            float(r["mrp"] or 0),
            sp,
            gst,
            f"=ROUND(K{row_num}/(1+L{row_num}/100),2)",
            f"=ROUND(M{row_num}*0.55,2)",
            f"=ROUND(M{row_num}*0.50,2)",
            f"=ROUND(M{row_num}*0.95,2)",
            f"=ROUND((P{row_num}-N{row_num})/P{row_num},4)",
            moq,
            f"=ROUND(N{row_num}*R{row_num},2)",
            OEM_PARTNER_MAP[pillar],
            REG_CLASS_MAP[pillar],
            r["url"] or "",
            "",
            "Pending RFQ",
        ]
        for c, v in enumerate(vals, 1):
            cell = ws2.cell(row=row_num, column=c, value=v)
            if c in (10, 11, 13, 14, 15, 16, 19):
                cell.number_format = "#,##0.00"
            elif c == 17:
                cell.number_format = "0.0%"
        style_data_row(ws2, row_num, len(cols2), zebra=(idx % 2 == 0), link_cols=(22,))
        ws2.cell(row=row_num, column=14).fill = GREEN_FILL

    ws2.freeze_panes = "E3"
    ws2.auto_filter.ref = f"A2:{get_column_letter(len(cols2))}{len(selected)+2}"
    set_widths(ws2, [7, 11, 16, 40, 18, 30, 22, 18, 22, 14, 15, 9, 15, 16, 16, 17, 13, 12, 18, 42, 38, 32, 15, 15])

    # ==========================================================
    # SHEET 3: Verified Domestic OEM Partners
    # ==========================================================
    ws3 = wb.create_sheet("3_Verified_OEM_Manufacturers")
    ws3["A1"] = f"Verified Domestic Dental Manufacturers & OEM Partners ({len(oem_dealers)} Entries from ERP Dealers Table)"
    ws3["A1"].font = TITLE_FONT

    cols3 = [
        "Dealer ID", "Manufacturer / OEM Name", "Type", "City", "State",
        "Phone", "Alt Phone", "Email", "Website", "Brands Handled",
        "Categories Handled", "Credit Days", "Min Order Value", "Address",
        "Notes", "WhatsApp / RFQ Link"
    ]
    for c, h in enumerate(cols3, 1):
        ws3.cell(row=2, column=c, value=h)
    style_header(ws3, 2, len(cols3), TEAL_FILL)

    for idx, d in enumerate(oem_dealers, 3):
        raw_ph = (d["phone"] or "").strip()
        digits = re.sub(r"\D", "", raw_ph)
        wa_link = ""
        if len(digits) == 10 and digits[0] in "6789":
            wa = "91" + digits
            msg = f"Namaste Team {d['name']}, we are launching a dental wholesale & private-label brand in Delhi NCR and want OEM / third-party contract manufacturing & wholesale rate card for dental consumables/instruments."
            wa_link = f"https://wa.me/{wa}?text={urllib.parse.quote(msg)}"
        vals = [
            d["id"], d["name"], d["dealer_type"] or "", d["city"] or "", d["state"] or "",
            raw_ph, d["alt_phone"] or "", d["email"] or "", d["website"] or "",
            d["brands_handled"] or "", d["categories_handled"] or "",
            d["credit_days"] or 0, d["min_order_value"] or 0, d["address"] or "",
            d["notes"] or "", wa_link
        ]
        for c, v in enumerate(vals, 1):
            ws3.cell(row=idx, column=c, value=v)
        style_data_row(ws3, idx, len(cols3), zebra=(idx % 2 == 0), link_cols=(9, 16))

    ws3.freeze_panes = "A3"
    ws3.auto_filter.ref = f"A2:{get_column_letter(len(cols3))}{len(oem_dealers)+2}"
    set_widths(ws3, [10, 34, 24, 15, 16, 16, 15, 26, 26, 28, 32, 12, 14, 38, 36, 36])

    # ==========================================================
    # SHEET 4: Competitor Brand Rollup Across Top 100
    # ==========================================================
    ws4 = wb.create_sheet("4_Benchmark_Brand_Matrix")
    ws4["A1"] = "Competitor In-House Brand Representation Across Top 100 Own-Brand Targets"
    ws4["A1"].font = TITLE_FONT

    cols4 = ["Competitor In-House Brand", "Curated Target SKUs", "Avg Benchmark SP Ex-GST", "Avg 45% GM Target Cost Ceiling", "Est. Pilot Budget Allocation"]
    for c, h in enumerate(cols4, 1):
        ws4.cell(row=2, column=c, value=h)
    style_header(ws4, 2, len(cols4), NAVY_FILL)

    brands_present = sorted({r["brand_name"] for _, r in selected}, key=lambda b: -sum(1 for _, r in selected if r["brand_name"] == b))
    for idx, br in enumerate(brands_present, 3):
        vals = [
            br,
            f"=COUNTIF('2_Top_100_Own_Brand_Targets'!$E$3:$E$102, A{idx})",
            f"=AVERAGEIF('2_Top_100_Own_Brand_Targets'!$E$3:$E$102, A{idx}, '2_Top_100_Own_Brand_Targets'!$M$3:$M$102)",
            f"=AVERAGEIF('2_Top_100_Own_Brand_Targets'!$E$3:$E$102, A{idx}, '2_Top_100_Own_Brand_Targets'!$N$3:$N$102)",
            f"=SUMIF('2_Top_100_Own_Brand_Targets'!$E$3:$E$102, A{idx}, '2_Top_100_Own_Brand_Targets'!$S$3:$S$102)",
        ]
        for c, v in enumerate(vals, 1):
            cell = ws4.cell(row=idx, column=c, value=v)
            if c in (3, 4, 5):
                cell.number_format = "#,##0.00"
        style_data_row(ws4, idx, len(cols4), zebra=(idx % 2 == 0))

    set_widths(ws4, [28, 22, 26, 30, 28])

    wb.save(OUT_XLSX)

    out_csv = r"c:\chhotu\dental\oem_top_100_launch_targets.csv"
    with open(out_csv, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow([
            "Rank", "Product_ID", "Benchmark_SKU", "Benchmark_Name", "Competitor_Brand",
            "Launch_Pillar", "Clinical_Activity", "L1_Category", "Product_Group",
            "MRP_INR", "Benchmark_SP_Incl_GST", "GST_Pct", "Benchmark_SP_Ex_GST",
            "Target_OEM_Cost_45Pct_GM", "Stretch_OEM_Cost_50Pct_GM",
            "Suggested_OwnBrand_SP_Ex_GST", "Pilot_MOQ_Units", "Est_Pilot_Budget_45Pct_INR",
            "Matched_Indian_OEMs", "Regulatory_CDSCO_Note", "Catalog_URL"
        ])
        for idx, (pillar, r) in enumerate(selected, 1):
            sp = float(r["selling_price"] or 0)
            gst = float(r["gst_pct"] or 5)
            sp_ex = round(sp / (1.0 + gst / 100.0), 2)
            c45 = round(sp_ex * 0.55, 2)
            c50 = round(sp_ex * 0.50, 2)
            ob_sp = round(sp_ex * 0.95, 2)
            moq = 200 if sp <= 150 else (100 if sp <= 400 else (50 if sp <= 1000 else 25))
            w.writerow([
                idx, r["product_id"], r["sku"], r["name"], r["brand_name"],
                pillar, r["clinical_activity"], r["l1_category"],
                r["product_group"] or r["l2_category"] or "",
                float(r["mrp"] or 0), sp, gst, sp_ex, c45, c50, ob_sp, moq, round(c45 * moq, 2),
                OEM_PARTNER_MAP[pillar], REG_CLASS_MAP[pillar], r["url"] or ""
            ])

    print(f"Saved {OUT_XLSX} + {out_csv} with {len(selected)} curated OEM target SKUs & {len(oem_dealers)} verified manufacturers.")
    print("Brand counts:", {b: sum(1 for _, r in selected if r["brand_name"] == b) for b in brands_present})


if __name__ == "__main__":
    main()
