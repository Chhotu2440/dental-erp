import datetime as dt
import json
from collections import Counter, defaultdict
from pathlib import Path

import openpyxl
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
OUTPUT_PATH = BASE_DIR / "dental_business_trackers.xlsx"

NAVY_FILL = PatternFill(start_color="0F4C81", end_color="0F4C81", fill_type="solid")
SUB_FILL = PatternFill(start_color="D9E6F2", end_color="D9E6F2", fill_type="solid")
KPI_FILL = PatternFill(start_color="EDF4FA", end_color="EDF4FA", fill_type="solid")
INPUT_FILL = PatternFill(start_color="FFF9E6", end_color="FFF9E6", fill_type="solid")
GREEN_FILL = PatternFill(start_color="E2F0D9", end_color="E2F0D9", fill_type="solid")

HEADER_FONT = Font(bold=True, color="FFFFFF", size=10)
TITLE_FONT = Font(bold=True, color="0F4C81", size=14)
SEC_FONT = Font(bold=True, color="0F4C81", size=11)
BOLD_FONT = Font(bold=True, size=10)
REG_FONT = Font(size=10)

THIN_BORDER = Border(
    left=Side(style="thin", color="D0D7DE"),
    right=Side(style="thin", color="D0D7DE"),
    top=Side(style="thin", color="D0D7DE"),
    bottom=Side(style="thin", color="D0D7DE"),
)

CURR_FMT = "₹#,##0"
CURR2_FMT = "₹#,##0.00"
PCT_FMT = "0.0%"
INT_FMT = "#,##0"


def style_header_row(ws, row_idx: int, num_cols: int) -> None:
    ws.row_dimensions[row_idx].height = 28
    for c in range(1, num_cols + 1):
        cell = ws.cell(row=row_idx, column=c)
        cell.fill = NAVY_FILL
        cell.font = HEADER_FONT
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = THIN_BORDER


def set_widths(ws, widths: dict[int, int]) -> None:
    for col_idx, w in widths.items():
        ws.column_dimensions[get_column_letter(col_idx)].width = w


def build_benchmarks_sheet(wb: openpyxl.Workbook) -> None:
    ws = wb.create_sheet("1_Market_Benchmarks")
    ws.views.sheetView[0].showGridLines = True

    rows = [json.loads(l) for l in (DATA_DIR / "all_products_merged.jsonl").read_text(encoding="utf-8").splitlines() if l.strip()]
    brands_raw = json.loads((DATA_DIR / "brands.json").read_text(encoding="utf-8")).get("brands", {})
    brand_list = [b for items in brands_raw.values() for b in items]

    ws["A1"] = "Dentalkart Market & Catalog Benchmarks (Extracted from 16,820 Live SKUs)"
    ws["A1"].font = TITLE_FONT

    # Section 1: Master Category Mix
    ws["A3"] = "1. Master Category Economics"
    ws["A3"].font = SEC_FONT
    hdr1 = ["Master Category", "SKU Count", "Share %", "In-Stock SKUs", "Avg Selling Price (₹)", "Median Price (₹)", "Strategic Role"]
    ws.append([])
    for idx, h in enumerate(hdr1, 1):
        ws.cell(row=4, column=idx, value=h)
    style_header_row(ws, 4, len(hdr1))

    role_map = {
        "Consumable": "Repeat purchase engine (15-45 day cycle)",
        "Instrument": "High-margin recurring clinic & student staple",
        "Equipment": "High-AOV clinic anchor & RFQ/EMI acquisition",
        "Merchandise": "Apparel, models & clinic accessories",
        "Miscellaneous": "Books, kits & support items",
        "(Uncategorized)": "Long-tail / misc items",
    }
    mc_buckets = defaultdict(list)
    for r in rows:
        mc = r.get("Master Category") or "(Uncategorized)"
        mc_buckets[mc].append(r)

    r_idx = 5
    start_mc = r_idx
    total_skus = len(rows)
    for mc, items in sorted(mc_buckets.items(), key=lambda kv: -len(kv[1])):
        prices = sorted(float(x["Selling Price"]) for x in items if isinstance(x.get("Selling Price"), (int, float)) and x["Selling Price"] > 0)
        in_stk = sum(1 for x in items if x.get("Is In Stock") is True)
        ws.cell(r_idx, 1, mc)
        ws.cell(r_idx, 2, len(items)).number_format = INT_FMT
        ws.cell(r_idx, 3, f"=B{r_idx}/$B${start_mc + len(mc_buckets)}").number_format = PCT_FMT
        ws.cell(r_idx, 4, in_stk).number_format = INT_FMT
        ws.cell(r_idx, 5, round(sum(prices) / len(prices), 2) if prices else 0).number_format = CURR_FMT
        ws.cell(r_idx, 6, round(prices[len(prices) // 2], 2) if prices else 0).number_format = CURR_FMT
        ws.cell(r_idx, 7, role_map.get(mc, ""))
        for c in range(1, 8):
            ws.cell(r_idx, c).border = THIN_BORDER
        r_idx += 1

    ws.cell(r_idx, 1, "TOTAL").font = BOLD_FONT
    ws.cell(r_idx, 2, f"=SUM(B{start_mc}:B{r_idx-1})").number_format = INT_FMT
    ws.cell(r_idx, 2).font = BOLD_FONT
    ws.cell(r_idx, 3, f"=SUM(C{start_mc}:C{r_idx-1})").number_format = PCT_FMT
    ws.cell(r_idx, 3).font = BOLD_FONT
    ws.cell(r_idx, 4, f"=SUM(D{start_mc}:D{r_idx-1})").number_format = INT_FMT
    ws.cell(r_idx, 4).font = BOLD_FONT
    for c in range(1, 8):
        ws.cell(r_idx, c).fill = KPI_FILL
        ws.cell(r_idx, c).border = THIN_BORDER

    # Section 2: Own Brands vs Third-Party Strategy
    r_idx += 2
    ws.cell(r_idx, 1, "2. Brand Architecture: Private Label (Own Brands) vs. MNC / Domestic").font = SEC_FONT
    r_idx += 1
    hdr2 = ["Brand Segment", "Brand Count", "SKU Count", "Catalog SKU Share %", "Strategic Role"]
    for idx, h in enumerate(hdr2, 1):
        ws.cell(r_idx, idx, h)
    style_header_row(ws, r_idx, len(hdr2))
    r_idx += 1

    own_skus = sum(1 for r in rows if r.get("Is Inhouse Brand") is True or r.get("Brand Label") in ("own brands", "own mnc"))
    intl_skus = sum(1 for r in rows if r.get("Is International Brand") is True and not (r.get("Is Inhouse Brand") is True or r.get("Brand Label") in ("own brands", "own mnc")))
    dom_skus = total_skus - own_skus - intl_skus

    own_b = sum(1 for b in brand_list if b.get("is_inhouse") or b.get("additional_label") in ("own brands", "own mnc"))
    intl_b = sum(1 for b in brand_list if b.get("is_international") and not (b.get("is_inhouse") or b.get("additional_label") in ("own brands", "own mnc")))
    dom_b = len(brand_list) - own_b - intl_b

    start_br = r_idx
    brand_rows_data = [
        ("In-House / Own Brands (e.g., Waldent, OSL, Dentaltech)", own_b, own_skus, "Core profit engine (35-55% GM); cross-sold vs MNC anchors"),
        ("International / MNC Brands (e.g., Dentsply, 3M, Mani)", intl_b, intl_skus, "Trust & search traffic magnet (lower GM ~10-18%)"),
        ("Other Domestic Brands", dom_b, dom_skus, "Regional value assortment & niche accessories"),
    ]
    for name, bc, sc, role in brand_rows_data:
        ws.cell(r_idx, 1, name)
        ws.cell(r_idx, 2, bc).number_format = INT_FMT
        ws.cell(r_idx, 3, sc).number_format = INT_FMT
        ws.cell(r_idx, 4, f"=C{r_idx}/$C${start_br + 3}").number_format = PCT_FMT
        ws.cell(r_idx, 5, role)
        for c in range(1, 6):
            ws.cell(r_idx, c).border = THIN_BORDER
        r_idx += 1
    ws.cell(r_idx, 1, "TOTAL").font = BOLD_FONT
    ws.cell(r_idx, 2, f"=SUM(B{start_br}:B{r_idx-1})").number_format = INT_FMT
    ws.cell(r_idx, 3, f"=SUM(C{start_br}:C{r_idx-1})").number_format = INT_FMT
    ws.cell(r_idx, 4, f"=SUM(D{start_br}:D{r_idx-1})").number_format = PCT_FMT
    for c in range(1, 6):
        ws.cell(r_idx, c).fill = KPI_FILL
        ws.cell(r_idx, c).font = BOLD_FONT
        ws.cell(r_idx, c).border = THIN_BORDER

    # Section 3: Top 15 L1 Categories
    r_idx += 2
    ws.cell(r_idx, 1, "3. Top 15 Storefront Categories (L1) & Commercial Signals").font = SEC_FONT
    r_idx += 1
    hdr3 = ["Main Category (L1)", "SKU Count", "Bulk Tier SKUs", "Institute SKUs", "Avg Selling Price (₹)"]
    for idx, h in enumerate(hdr3, 1):
        ws.cell(r_idx, idx, h)
    style_header_row(ws, r_idx, len(hdr3))
    r_idx += 1

    l1_groups = defaultdict(list)
    for r in rows:
        l1_groups[r.get("Main Category (L1)") or "(Uncategorized)"].append(r)
    for l1_name, items in sorted(l1_groups.items(), key=lambda kv: -len(kv[1]))[:15]:
        prices = [float(x["Selling Price"]) for x in items if isinstance(x.get("Selling Price"), (int, float)) and x["Selling Price"] > 0]
        ws.cell(r_idx, 1, l1_name)
        ws.cell(r_idx, 2, len(items)).number_format = INT_FMT
        ws.cell(r_idx, 3, sum(1 for x in items if x.get("Tier Prices (Bulk)"))).number_format = INT_FMT
        ws.cell(r_idx, 4, sum(1 for x in items if x.get("Institute Applicable") is True)).number_format = INT_FMT
        ws.cell(r_idx, 5, round(sum(prices) / len(prices), 2) if prices else 0).number_format = CURR_FMT
        for c in range(1, 6):
            ws.cell(r_idx, c).border = THIN_BORDER
        r_idx += 1

    set_widths(ws, {1: 48, 2: 14, 3: 14, 4: 16, 5: 22, 6: 18, 7: 44})


def build_roadmap_sheet(wb: openpyxl.Workbook) -> None:
    ws = wb.create_sheet("2_Stabilization_Roadmap")
    ws.views.sheetView[0].showGridLines = True
    ws.freeze_panes = "A6"

    ws["A1"] = "Business Launch & Stabilization Roadmap (Phase 0 -> Phase 4)"
    ws["A1"].font = TITLE_FONT

    # Summary strip
    ws["A3"] = "Total Tasks"
    ws["B3"] = "=COUNTA(A6:A29)"
    ws["C3"] = "Done"
    ws["D3"] = '=COUNTIF(H6:H29,"Done")'
    ws["E3"] = "In Progress"
    ws["F3"] = '=COUNTIF(H6:H29,"In Progress")'
    ws["G3"] = "Completion %"
    ws["H3"] = "=IF(B3>0,D3/B3,0)"
    ws["H3"].number_format = PCT_FMT
    for c in range(1, 9):
        ws.cell(3, c).fill = KPI_FILL
        ws.cell(3, c).font = BOLD_FONT
        ws.cell(3, c).border = THIN_BORDER

    headers = ["Task ID", "Phase", "Workstream", "Action Step", "Owner", "Target Timeline", "Priority", "Status", "Exit Criteria / KPI"]
    for idx, h in enumerate(headers, 1):
        ws.cell(5, idx, h)
    style_header_row(ws, 5, len(headers))

    tasks = [
        ("P0-01", "Phase 0: Foundation", "Legal & Compliance", "Incorporate entity, GSTIN, Current Account & Udyam MSME", "Founder / CA", "Week 1-2", "P0", "Not Started", "Active GSTIN & bank account"),
        ("P0-02", "Phase 0: Foundation", "Legal & Compliance", "Apply CDSCO Medical Device Wholesale License (MD-41/42) & Drug License (20B/21B)", "Compliance", "Week 1-3", "P0", "Not Started", "Licenses filed/approved for consumables & pharma"),
        ("P0-03", "Phase 0: Foundation", "Ops & Logistics", "Lease initial central warehouse (2,000-4,000 sq ft) + racks + barcode printers", "Ops Lead", "Week 2-3", "P0", "Not Started", "FEFO bin locations configured"),
        ("P0-04", "Phase 0: Foundation", "Tech & Finance", "Onboard Payment Gateway (Razorpay/Cashfree: UPI/Cards/EMI) & Courier Aggregators", "Tech / Ops", "Week 2-3", "P0", "Not Started", "Test checkout + airwaybill generation live"),
        ("P1-01", "Phase 1: Anchor Supply", "Purchase", "Select top 1,500 fast-moving SKUs across Endo, Restorative, Ortho, Surgery, Sterilization", "Category Mgr", "Week 3-4", "P0", "Not Started", "1,500 SKU assortment locked from benchmark"),
        ("P1-02", "Phase 1: Anchor Supply", "Purchase", "Sign authorized sub-distributors for top MNC brands (Dentsply, 3M, Mani, GC, Septodont)", "Procurement", "Week 3-6", "P0", "Not Started", ">=12% margin & 15-30d credit terms"),
        ("P1-03", "Phase 1: Anchor Supply", "Purchase", "Onboard domestic/OEM manufacturers for high-margin instruments & consumables", "Procurement", "Week 4-7", "P0", "Not Started", ">=35% gross margin on initial domestic batch"),
        ("P1-04", "Phase 1: Anchor Supply", "Tech & Product", "Enrich PIM catalog (grouped variants, specs, directions, HSN, GST %, MRP, images)", "Catalog Team", "Week 4-7", "P0", "Not Started", "100% Legal Metrology & schema compliance"),
        ("P2-01", "Phase 2: MVP Launch", "Tech & Product", "Launch Next.js storefront + faceted search + OTP/Password auth + GST invoice engine", "Engineering", "Week 5-8", "P0", "Not Started", "<2s LCP, <150ms search, 0 checkout bugs"),
        ("P2-02", "Phase 2: MVP Launch", "Sales & Pricing", "Configure bulk tier pricing (2+, 5+, 10+) & contribution-margin floor guardrails", "PM / Pricing", "Week 7-8", "P0", "Not Started", "CM2 >= 8% on every basket"),
        ("P2-03", "Phase 2: MVP Launch", "Marketing", "Launch Google Shopping + exact-SKU search ads in primary metro/tier-2 clusters", "Growth Lead", "Week 8-10", "P0", "Not Started", "CAC < ₹600 per verified clinic"),
        ("P2-04", "Phase 2: MVP Launch", "Sales & B2B", "Deploy field + tele-sales blitz to 1,000 local clinics with top-50 price sheet", "Sales Lead", "Week 8-12", "P0", "Not Started", "First 250-500 active ordering clinics"),
        ("P2-05", "Phase 2: MVP Launch", "Ops & Logistics", "Enforce COD OTP verification, pincode risk blocklist & FEFO dispatch checks", "Ops Lead", "Week 8-12", "P1", "Not Started", "RTO/Return rate < 3.0%"),
        ("P3-01", "Phase 3: Margin & B2B", "Purchase & Brand", "Launch Private Label (top 80-100 high-turn consumables & instruments)", "Category / OEM", "Month 4-6", "P0", "Not Started", "Own brand >= 15% of GMV at 45%+ GM"),
        ("P3-02", "Phase 3: Margin & B2B", "Tech & Product", "Launch Equipment RFQ / Book Demo CRM flow + No-Cost EMI checkout", "PM / Sales", "Month 4-5", "P1", "Not Started", "Equipment AOV share >= 15%"),
        ("P3-03", "Phase 3: Margin & B2B", "Sales & B2B", "Launch Dental College / Institute MOQ portal & BDS/MDS Student Section kits", "B2B Sales", "Month 5-7", "P1", "Not Started", "10+ recurring institutional accounts"),
        ("P3-04", "Phase 3: Margin & B2B", "Marketing & CRM", "Automate Day 21/30/45 WhatsApp reorder nudges + Loyalty Reward Coins", "CRM / Growth", "Month 5-7", "P0", "Not Started", "Repeat order share >= 50%"),
        ("P3-05", "Phase 3: Margin & B2B", "Tech & SEO", "Publish XML sitemaps, JSON-LD schema & 500+ long-tail clinical category pages", "SEO / Eng", "Month 4-8", "P1", "Not Started", "Organic traffic >= 35% of sessions"),
        ("P4-01", "Phase 4: Stabilization", "Finance & Ops", "Optimize Inventory DOS <= 40 days & negotiate 30-45d credit on top 20 vendors", "Finance / Buy", "Month 8-10", "P0", "Not Started", "Near-zero / negative Cash Conversion Cycle"),
        ("P4-02", "Phase 4: Stabilization", "Ops & Logistics", "Open 2nd & 3rd regional spoke warehouses (West + South) for <48h delivery", "Ops Lead", "Month 9-12", "P1", "Not Started", "75%+ orders delivered within 48h"),
        ("P4-03", "Phase 4: Stabilization", "Sales & B2B", "Assign key account managers & monthly credit lines to top 20% clinics", "B2B Sales", "Month 10-12", "P1", "Not Started", "Net Repeat Revenue Retention >= 105%"),
        ("P4-04", "Phase 4: Stabilization", "Purchase & Ops", "Launch Spare Parts & Compatibility catalog + equipment service partner network", "Category / Ops", "Month 11-14", "P2", "Not Started", "Aftermarket attach rate >= 12%"),
        ("P4-05", "Phase 4: Stabilization", "Tech & Growth", "Pilot hyperlocal same-day dark-store delivery for top 300 emergency consumables", "PM / Ops", "Month 12-15", "P2", "Not Started", "4-hour delivery SLA in pilot metro"),
        ("P4-06", "Phase 4: Stabilization", "Governance", "Hit Stabilization Gate: CM2 > 8%, Own Brand > 22%, Repeat > 55%, EBITDA >= 0", "Founder", "Month 12+", "P0", "Not Started", "Self-sustaining profitable unit economics"),
    ]

    for i, t in enumerate(tasks, 6):
        for c, val in enumerate(t, 1):
            cell = ws.cell(i, c, val)
            cell.border = THIN_BORDER
            if c == 8:
                cell.fill = INPUT_FILL

    dv = DataValidation(type="list", formula1='"Not Started,In Progress,Blocked,Done"', allow_blank=False)
    ws.add_data_validation(dv)
    dv.add("H6:H29")

    set_widths(ws, {1: 10, 2: 22, 3: 20, 4: 58, 5: 16, 6: 14, 7: 10, 8: 15, 9: 42})


def build_purchase_sheet(wb: openpyxl.Workbook) -> None:
    ws = wb.create_sheet("3_Purchase_Procurement")
    ws.views.sheetView[0].showGridLines = True
    ws.freeze_panes = "A6"

    ws["A1"] = "Purchase, Vendor Sourcing, Margin & Expiry Control Tracker"
    ws["A1"].font = TITLE_FONT

    # Top KPI strip
    ws["A3"] = "Total PO Value (₹)"
    ws["B3"] = "=SUMPRODUCT(J6:J40,N6:N40)"
    ws["B3"].number_format = CURR_FMT
    ws["C3"] = "Avg Est. Margin %"
    ws["D3"] = '=AVERAGEIF(P6:P40,">0")'
    ws["D3"].number_format = PCT_FMT
    ws["E3"] = "SKUs to Reorder"
    ws["F3"] = '=COUNTIF(U6:U40,"REORDER NOW")'
    ws["G3"] = "Critical Expiry (<6m)"
    ws["H3"] = '=COUNTIF(X6:X40,"CRITICAL (<6m)")'
    for c in range(1, 9):
        ws.cell(3, c).fill = KPI_FILL
        ws.cell(3, c).font = BOLD_FONT
        ws.cell(3, c).border = THIN_BORDER

    headers = [
        "PO ID", "SKU", "Product Name", "Brand", "Brand Type", "Category", "Vendor Name",
        "Vendor Credit (Days)", "MOQ", "Order Qty", "Base Cost Ex-GST (₹)", "GST %",
        "Inbound Freight/Unit (₹)", "Landed Cost/Unit (₹)", "Target Selling Price Incl-GST (₹)",
        "Est. Gross Margin %", "Current Stock", "Avg Daily Sales", "Stock Cover (Days)",
        "Reorder Threshold (Days)", "Reorder Alert", "Batch Expiry Date", "Months to Expiry", "Expiry Risk",
    ]
    for idx, h in enumerate(headers, 1):
        ws.cell(5, idx, h)
    style_header_row(ws, 5, len(headers))

    samples = [
        ("PO-1001", "DEN-PGP-01", "Dentsply Prisma Gloss Polishing Paste - Regular", "Dentsply", "MNC Brand", "Restorative", "Dentsply Auth Dist.", 21, 10, 40, 1480, 0.18, 20, 1993, 28, 1.5, 25, dt.date(2028, 6, 30)),
        ("PO-1002", "OWN-END-01", "Own-Label NiTi Rotary Files 25mm Assorted (Pack of 6)", "Own Label", "Own Label", "Endodontics", "OEM Precision Endo", 30, 100, 300, 260, 0.05, 10, 549, 120, 8.0, 20, dt.date(2029, 3, 31)),
        ("PO-1003", "MAN-KFL-02", "Mani K-Files 21mm #15-40", "Mani", "MNC Brand", "Endodontics", "Mani India Dist.", 15, 50, 150, 185, 0.05, 8, 245, 45, 4.0, 20, dt.date(2028, 12, 31)),
        ("PO-1004", "OWN-INS-03", "Own-Label Extraction Forceps Lower Molar #17", "Own Label", "Own Label", "Instruments", "Jalandhar Surgical OEM", 45, 25, 80, 310, 0.05, 15, 699, 60, 2.0, 25, None),
        ("PO-1005", "3M-FIL-05", "3M ESPE Filtek Z350 XT Syringe A2", "3M ESPE", "MNC Brand", "Restorative", "3M Auth Med Dist.", 21, 12, 36, 1780, 0.18, 25, 2350, 14, 1.2, 20, dt.date(2027, 4, 15)),
        ("PO-1006", "OWN-GLV-06", "Own-Label Nitrile Powder-Free Gloves (Box of 100)", "Own Label", "Own Label", "Sterilization", "Bhiwadi Glove Mfg", 30, 200, 600, 210, 0.05, 12, 399, 180, 18.0, 15, dt.date(2028, 9, 30)),
        ("PO-1007", "OWN-EQP-07", "Own-Label Ultrasonic Piezo Scaler LED", "Own Label", "Own Label", "Equipments", "Shenzhen/India OEM", 30, 10, 20, 4200, 0.18, 180, 8999, 12, 0.5, 30, None),
        ("PO-1008", "SEP-LIG-08", "Septodont Lignospan Special 2% Cartridges (Box 50)", "Septodont", "MNC Brand", "Pharmacy", "Septodont Pharma Dist.", 15, 10, 25, 1450, 0.12, 30, 1890, 18, 1.0, 25, dt.date(2027, 3, 15)),
    ]

    for r_idx in range(6, 41):
        s_idx = r_idx - 6
        if s_idx < len(samples):
            po, sku, pname, br, btype, cat, vend, cred, moq, qty, bcost, gst, frt, sp, stk, daily, thresh, exp = samples[s_idx]
            vals = {1: po, 2: sku, 3: pname, 4: br, 5: btype, 6: cat, 7: vend, 8: cred, 9: moq, 10: qty, 11: bcost, 12: gst, 13: frt, 15: sp, 17: stk, 18: daily, 20: thresh, 22: exp}
            for col, val in vals.items():
                if val is not None:
                    ws.cell(r_idx, col, val)

        ws.cell(r_idx, 14, f'=IF(K{r_idx}="","",K{r_idx}+M{r_idx})')
        ws.cell(r_idx, 16, f'=IF(OR(O{r_idx}="",O{r_idx}=0,N{r_idx}=""),"",((O{r_idx}/(1+L{r_idx}))-N{r_idx})/(O{r_idx}/(1+L{r_idx})))')
        ws.cell(r_idx, 19, f'=IF(OR(Q{r_idx}="",R{r_idx}="",R{r_idx}=0),"",Q{r_idx}/R{r_idx})')
        ws.cell(r_idx, 21, f'=IF(OR(S{r_idx}="",T{r_idx}=""),"",IF(S{r_idx}<=T{r_idx},"REORDER NOW","OK"))')
        ws.cell(r_idx, 23, f'=IF(V{r_idx}="","",ROUND((V{r_idx}-TODAY())/30,1))')
        ws.cell(r_idx, 24, f'=IF(B{r_idx}="","",IF(W{r_idx}="","No Expiry",IF(W{r_idx}<6,"CRITICAL (<6m)",IF(W{r_idx}<12,"WATCH (6-12m)","SAFE"))))')

        for c in range(1, 25):
            cell = ws.cell(r_idx, c)
            cell.border = THIN_BORDER
            if c in (11, 13, 14, 15):
                cell.number_format = CURR_FMT
            elif c in (12, 16):
                cell.number_format = PCT_FMT
            elif c in (19, 23):
                cell.number_format = "0.0"
            elif c == 22:
                cell.number_format = "yyyy-mm-dd"

    dv_bt = DataValidation(type="list", formula1='"Own Label,MNC Brand,Other Domestic"', allow_blank=True)
    ws.add_data_validation(dv_bt)
    dv_bt.add("E6:E40")

    set_widths(ws, {1: 11, 2: 14, 3: 40, 4: 14, 5: 15, 6: 15, 7: 22, 8: 14, 9: 9, 10: 10, 11: 14, 12: 9, 13: 14, 14: 15, 15: 16, 16: 14, 17: 12, 18: 12, 19: 13, 20: 14, 21: 15, 22: 14, 23: 13, 24: 16})


def build_sales_sheet(wb: openpyxl.Workbook) -> None:
    ws = wb.create_sheet("4_Sales_Margin_Tracker")
    ws.views.sheetView[0].showGridLines = True
    ws.freeze_panes = "A6"

    ws["A1"] = "Sales, Channel Mix & Contribution Margin (CM2) Tracker"
    ws["A1"].font = TITLE_FONT

    ws["A3"] = "Total Orders"
    ws["B3"] = "=COUNTA(B6:B40)"
    ws["C3"] = "Gross GMV (₹)"
    ws["D3"] = "=SUM(J6:J40)"
    ws["D3"].number_format = CURR_FMT
    ws["E3"] = "Net Rev Ex-GST (₹)"
    ws["F3"] = "=SUM(K6:K40)"
    ws["F3"].number_format = CURR_FMT
    ws["G3"] = "Total CM2 (₹)"
    ws["H3"] = "=SUM(O6:O40)"
    ws["H3"].number_format = CURR_FMT
    ws["I3"] = "Blended CM2 %"
    ws["J3"] = "=IF(F3>0,H3/F3,0)"
    ws["J3"].number_format = PCT_FMT
    ws["K3"] = "Avg Order Value (₹)"
    ws["L3"] = "=IF(B3>0,D3/B3,0)"
    ws["L3"].number_format = CURR_FMT
    for c in range(1, 13):
        ws.cell(3, c).fill = KPI_FILL
        ws.cell(3, c).font = BOLD_FONT
        ws.cell(3, c).border = THIN_BORDER

    headers = [
        "Order Date", "Order ID", "Channel", "Customer Segment", "SKU / Bundle", "Brand Type",
        "Units", "Unit Price Incl-GST (₹)", "GST %", "Gross Order Value (₹)", "Net Revenue Ex-GST (₹)",
        "COGS Ex-GST (₹)", "Packaging & Shipping (₹)", "PG / COD Fee (₹)", "Contribution Margin CM2 (₹)",
        "CM2 %", "Payment Mode", "Order Status",
    ]
    for idx, h in enumerate(headers, 1):
        ws.cell(5, idx, h)
    style_header_row(ws, 5, len(headers))

    samples = [
        (dt.date(2026, 12, 1), "ORD-5001", "Website B2C", "Solo Dentist", "3M Filtek Z350 + Gloves", "Mixed (MNC + Own)", 4, 1250, 0.12, 3420, 110, 90, "UPI", "Delivered"),
        (dt.date(2026, 12, 1), "ORD-5002", "Clinic Bulk", "Multi-Chair Clinic", "Own-Label Rotary Files (10 Packs)", "Own Label", 10, 499, 0.05, 2700, 95, 85, "Card", "Delivered"),
        (dt.date(2026, 12, 1), "ORD-5003", "WhatsApp Reorder", "Repeat Clinic", "Own-Label Gloves + Suction Tips", "Own Label", 12, 380, 0.05, 2660, 120, 65, "UPI", "Delivered"),
        (dt.date(2026, 12, 2), "ORD-5004", "Institute / College", "Dental College", "BDS Preclinical Student Kits", "Own Label", 50, 1850, 0.05, 51000, 950, 0, "NEFT", "Delivered"),
        (dt.date(2026, 12, 2), "ORD-5005", "Field Sales / RFQ", "New Clinic Setup", "Ultrasonic Scaler + Autoclave Bundle", "Own Label", 2, 28500, 0.18, 30500, 850, 680, "EMI / Card", "Shipped"),
        (dt.date(2026, 12, 2), "ORD-5006", "Website B2C", "Solo Dentist", "Dentsply Prisma Gloss + Mani K-Files", "MNC Brand", 3, 1450, 0.12, 3250, 95, 110, "COD", "Delivered"),
        (dt.date(2026, 12, 3), "ORD-5007", "Clinic Bulk", "Repeat Clinic", "Own-Label Extraction Forceps Set", "Own Label", 6, 649, 0.05, 1950, 90, 65, "UPI", "Delivered"),
        (dt.date(2026, 12, 3), "ORD-5008", "Website B2C", "Dental Student", "Typodont Model + Hand Instruments", "Own Label", 2, 2200, 0.05, 2100, 105, 85, "UPI", "Delivered"),
    ]

    for r_idx in range(6, 41):
        s_idx = r_idx - 6
        if s_idx < len(samples):
            od, oid, ch, seg, sku, bt, units, up, gst, cogs, shp, pg, pmode, st = samples[s_idx]
            vals = {1: od, 2: oid, 3: ch, 4: seg, 5: sku, 6: bt, 7: units, 8: up, 9: gst, 12: cogs, 13: shp, 14: pg, 17: pmode, 18: st}
            for col, val in vals.items():
                ws.cell(r_idx, col, val)

        ws.cell(r_idx, 10, f'=IF(OR(G{r_idx}="",H{r_idx}=""),"",G{r_idx}*H{r_idx})')
        ws.cell(r_idx, 11, f'=IF(J{r_idx}="","",J{r_idx}/(1+I{r_idx}))')
        ws.cell(r_idx, 15, f'=IF(K{r_idx}="","",K{r_idx}-L{r_idx}-M{r_idx}-N{r_idx})')
        ws.cell(r_idx, 16, f'=IF(OR(K{r_idx}="",K{r_idx}=0),"",O{r_idx}/K{r_idx})')

        for c in range(1, 19):
            cell = ws.cell(r_idx, c)
            cell.border = THIN_BORDER
            if c == 1:
                cell.number_format = "yyyy-mm-dd"
            elif c in (8, 10, 11, 12, 13, 14, 15):
                cell.number_format = CURR_FMT
            elif c in (9, 16):
                cell.number_format = PCT_FMT

    dv_ch = DataValidation(type="list", formula1='"Website B2C,Clinic Bulk,Institute / College,WhatsApp Reorder,Field Sales / RFQ"', allow_blank=True)
    ws.add_data_validation(dv_ch)
    dv_ch.add("C6:C40")

    set_widths(ws, {1: 12, 2: 12, 3: 20, 4: 18, 5: 34, 6: 18, 7: 8, 8: 16, 9: 9, 10: 16, 11: 16, 12: 14, 13: 16, 14: 14, 15: 18, 16: 11, 17: 13, 18: 13})


def build_marketing_sheet(wb: openpyxl.Workbook) -> None:
    ws = wb.create_sheet("5_Marketing_Funnel_Tracker")
    ws.views.sheetView[0].showGridLines = True
    ws.freeze_panes = "A6"

    ws["A1"] = "Marketing Acquisition, Dentist Verification, ROAS & Retention Tracker"
    ws["A1"].font = TITLE_FONT

    ws["A3"] = "Total Spend (₹)"
    ws["B3"] = "=SUM(D6:D30)"
    ws["B3"].number_format = CURR_FMT
    ws["C3"] = "Total Revenue (₹)"
    ws["D3"] = "=SUM(M6:M30)"
    ws["D3"].number_format = CURR_FMT
    ws["E3"] = "Blended ROAS"
    ws["F3"] = "=IF(B3>0,D3/B3,0)"
    ws["F3"].number_format = "0.00\"x\""
    ws["G3"] = "Avg CAC (₹)"
    ws["H3"] = "=IF(SUM(J6:J30)>0,B3/SUM(J6:J30),0)"
    ws["H3"].number_format = CURR_FMT
    ws["I3"] = "Repeat Order Share %"
    ws["J3"] = "=IF(SUM(L6:L30)>0,SUM(K6:K30)/SUM(L6:L30),0)"
    ws["J3"].number_format = PCT_FMT
    for c in range(1, 11):
        ws.cell(3, c).fill = KPI_FILL
        ws.cell(3, c).font = BOLD_FONT
        ws.cell(3, c).border = THIN_BORDER

    headers = [
        "Period", "Channel", "Campaign / Initiative", "Spend (₹)", "Impressions", "Clicks",
        "CTR %", "Signups / Leads", "Verified Dentists", "First Orders", "Repeat Orders",
        "Total Orders", "Revenue (₹)", "CAC (₹)", "ROAS", "Repeat Share %",
    ]
    for idx, h in enumerate(headers, 1):
        ws.cell(5, idx, h)
    style_header_row(ws, 5, len(headers))

    samples = [
        ("2026-12 W1", "Google Shopping", "Top 500 Consumables & Endo SKUs", 45000, 180000, 5400, 310, 220, 95, 42, 465000),
        ("2026-12 W1", "Google Search", "Exact Brand/SKU Intent (Dentsply/3M/Mani)", 30000, 62000, 3100, 210, 165, 72, 38, 385000),
        ("2026-12 W1", "WhatsApp CRM", "Day-21 / Day-30 Consumable Reorder Flow", 6000, 12000, 4200, 0, 0, 12, 168, 690000),
        ("2026-12 W1", "Meta Ads", "New Clinic Setup Kits & Scaler Lead Form", 25000, 210000, 2900, 145, 88, 22, 6, 295000),
        ("2026-12 W1", "Field & College", "BDS/MDS Student Kits & Local Clinic Blitz", 18000, 4000, 0, 190, 160, 64, 28, 410000),
        ("2026-12 W1", "SEO / Organic", "Category Pages (/c/) + Product Schema", 12000, 95000, 6800, 260, 185, 88, 115, 620000),
    ]

    for r_idx in range(6, 31):
        s_idx = r_idx - 6
        if s_idx < len(samples):
            per, ch, camp, sp, imp, clk, leads, ver, first, rep, rev = samples[s_idx]
            vals = {1: per, 2: ch, 3: camp, 4: sp, 5: imp, 6: clk, 8: leads, 9: ver, 10: first, 11: rep, 13: rev}
            for col, val in vals.items():
                ws.cell(r_idx, col, val)

        ws.cell(r_idx, 7, f'=IF(OR(E{r_idx}="",E{r_idx}=0),"",F{r_idx}/E{r_idx})')
        ws.cell(r_idx, 12, f'=IF(AND(J{r_idx}="",K{r_idx}=""),"",SUM(J{r_idx}:K{r_idx}))')
        ws.cell(r_idx, 14, f'=IF(OR(J{r_idx}="",J{r_idx}=0),"",D{r_idx}/J{r_idx})')
        ws.cell(r_idx, 15, f'=IF(OR(D{r_idx}="",D{r_idx}=0),"",M{r_idx}/D{r_idx})')
        ws.cell(r_idx, 16, f'=IF(OR(L{r_idx}="",L{r_idx}=0),"",K{r_idx}/L{r_idx})')

        for c in range(1, 17):
            cell = ws.cell(r_idx, c)
            cell.border = THIN_BORDER
            if c in (4, 13, 14):
                cell.number_format = CURR_FMT
            elif c in (5, 6, 8, 9, 10, 11, 12):
                cell.number_format = INT_FMT
            elif c in (7, 16):
                cell.number_format = PCT_FMT
            elif c == 15:
                cell.number_format = "0.00\"x\""

    set_widths(ws, {1: 12, 2: 18, 3: 38, 4: 13, 5: 13, 6: 10, 7: 10, 8: 14, 9: 15, 10: 12, 11: 13, 12: 13, 13: 15, 14: 12, 15: 10, 16: 14})


def build_pnl_sheet(wb: openpyxl.Workbook) -> None:
    ws = wb.create_sheet("6_Monthly_PnL_KPI")
    ws.views.sheetView[0].showGridLines = True
    ws.freeze_panes = "B5"

    ws["A1"] = "12-Month Business Stabilization Financial Model & Gate Tracker"
    ws["A1"].font = TITLE_FONT
    ws["A2"] = "Yellow cells are editable operating assumptions; all financials and stabilization gates auto-calculate."
    ws["A2"].font = Font(italic=True, size=9, color="555555")

    months = [f"Month {m}" for m in range(1, 13)]
    ws.cell(4, 1, "Metric / Assumption")
    for m_idx, m_name in enumerate(months, 2):
        ws.cell(4, m_idx, m_name)
    ws.cell(4, 14, "12M Total / Avg")
    style_header_row(ws, 4, 14)

    # Assumptions rows (5..14)
    assumptions = [
        ("Active Ordering Clinics", [80, 140, 220, 320, 440, 580, 740, 920, 1120, 1350, 1600, 1900], INT_FMT),
        ("Orders per Clinic / Month", [1.2, 1.25, 1.3, 1.35, 1.4, 1.45, 1.5, 1.55, 1.6, 1.65, 1.7, 1.75], "0.00"),
        ("Average Order Value Incl-GST (₹)", [3200, 3300, 3450, 3600, 3750, 3900, 4000, 4150, 4300, 4450, 4600, 4750], CURR_FMT),
        ("Avg Effective GST Rate %", [0.08, 0.08, 0.08, 0.085, 0.085, 0.09, 0.09, 0.09, 0.09, 0.09, 0.09, 0.09], PCT_FMT),
        ("Repeat Revenue Share %", [0.15, 0.25, 0.34, 0.42, 0.48, 0.53, 0.57, 0.60, 0.63, 0.65, 0.67, 0.69], PCT_FMT),
        ("Own-Brand (Private Label) Share %", [0.05, 0.08, 0.12, 0.16, 0.20, 0.23, 0.26, 0.28, 0.30, 0.31, 0.32, 0.33], PCT_FMT),
        ("MNC / 3P Gross Margin %", [0.14, 0.14, 0.145, 0.15, 0.15, 0.155, 0.155, 0.16, 0.16, 0.16, 0.165, 0.165], PCT_FMT),
        ("Own-Brand Gross Margin %", [0.42, 0.43, 0.44, 0.45, 0.46, 0.47, 0.48, 0.48, 0.49, 0.49, 0.50, 0.50], PCT_FMT),
        ("Fulfillment + Pack + PG/COD % of Net Rev", [0.075, 0.072, 0.070, 0.068, 0.065, 0.063, 0.060, 0.058, 0.056, 0.055, 0.054, 0.052], PCT_FMT),
        ("Marketing Spend % of Gross GMV", [0.10, 0.09, 0.085, 0.075, 0.070, 0.065, 0.060, 0.055, 0.052, 0.050, 0.048, 0.045], PCT_FMT),
        ("Fixed Opex (Team, Warehouse, Tech) (₹)", [450000, 450000, 500000, 550000, 600000, 650000, 720000, 780000, 850000, 900000, 950000, 1000000], CURR_FMT),
    ]

    for idx, (label, vals, fmt) in enumerate(assumptions, 5):
        ws.cell(idx, 1, label).border = THIN_BORDER
        for m in range(12):
            cell = ws.cell(idx, m + 2, vals[m])
            cell.number_format = fmt
            cell.fill = INPUT_FILL
            cell.border = THIN_BORDER
        tot_cell = ws.cell(idx, 14, f"=AVERAGE(B{idx}:M{idx})" if idx != 15 else f"=SUM(B{idx}:M{idx})")
        tot_cell.number_format = fmt
        tot_cell.font = BOLD_FONT
        tot_cell.border = THIN_BORDER

    # Calculated rows (17..26)
    calc_specs = [
        (17, "Total Orders", lambda c: f"={c}5*{c}6", INT_FMT, "SUM"),
        (18, "Gross GMV Incl-GST (₹)", lambda c: f"={c}17*{c}7", CURR_FMT, "SUM"),
        (19, "Net Revenue Ex-GST (₹)", lambda c: f"={c}18/(1+{c}8)", CURR_FMT, "SUM"),
        (20, "Blended Gross Margin %", lambda c: f"=({c}10*{c}12)+((1-{c}10)*{c}11)", PCT_FMT, "AVG"),
        (21, "Gross Profit (CM1) (₹)", lambda c: f"={c}19*{c}20", CURR_FMT, "SUM"),
        (22, "Variable Fulfillment & PG Cost (₹)", lambda c: f"={c}19*{c}13", CURR_FMT, "SUM"),
        (23, "Contribution Margin CM2 (₹)", lambda c: f"={c}21-{c}22", CURR_FMT, "SUM"),
        (24, "Contribution Margin CM2 %", lambda c: f"=IF({c}19>0,{c}23/{c}19,0)", PCT_FMT, "AVG"),
        (25, "Marketing Spend (₹)", lambda c: f"={c}18*{c}14", CURR_FMT, "SUM"),
        (26, "EBITDA / Operating Profit (₹)", lambda c: f"={c}23-{c}25-{c}15", CURR_FMT, "SUM"),
        (27, "Cumulative Cash Flow (₹)", None, CURR_FMT, "LAST"),
        (28, "Stabilization Gate Status", lambda c: f'=IF(AND({c}24>=0.08,{c}9>=0.55,{c}26>=0),"STABILIZED","SCALING")', "@", "NONE"),
    ]

    for row_idx, label, formula_fn, fmt, agg in calc_specs:
        ws.cell(row_idx, 1, label).font = BOLD_FONT if row_idx in (18, 21, 23, 26, 28) else REG_FONT
        ws.cell(row_idx, 1).border = THIN_BORDER
        for m in range(12):
            col_l = get_column_letter(m + 2)
            prev_l = get_column_letter(m + 1)
            cell = ws.cell(row_idx, m + 2)
            if row_idx == 27:
                cell.value = f"={col_l}26" if m == 0 else f"={prev_l}27+{col_l}26"
            else:
                cell.value = formula_fn(col_l)
            cell.number_format = fmt
            cell.border = THIN_BORDER
            if row_idx in (26, 28):
                cell.fill = GREEN_FILL if row_idx == 28 else KPI_FILL
                cell.font = BOLD_FONT

        tot_c = ws.cell(row_idx, 14)
        if agg == "SUM":
            tot_c.value = f"=SUM(B{row_idx}:M{row_idx})"
        elif agg == "AVG":
            tot_c.value = f"=AVERAGE(B{row_idx}:M{row_idx})"
        elif agg == "LAST":
            tot_c.value = f"=M{row_idx}"
        else:
            tot_c.value = "-"
        tot_c.number_format = fmt
        tot_c.font = BOLD_FONT
        tot_c.border = THIN_BORDER

    widths = {1: 38, 14: 16}
    for m in range(2, 14):
        widths[m] = 13
    set_widths(ws, widths)


def main() -> None:
    wb = openpyxl.Workbook()
    wb.remove(wb.active)

    build_benchmarks_sheet(wb)
    build_roadmap_sheet(wb)
    build_purchase_sheet(wb)
    build_sales_sheet(wb)
    build_marketing_sheet(wb)
    build_pnl_sheet(wb)

    wb.save(OUTPUT_PATH)
    print(f"Saved business trackers workbook: {OUTPUT_PATH}")


if __name__ == "__main__":
    main()
