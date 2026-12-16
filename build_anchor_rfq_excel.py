"""Generate Phase 1 Anchor 1,500 SKUs & NCR Dealer / OEM RFQ Excel Workbook."""
import gzip
import json
from collections import Counter, defaultdict
from pathlib import Path

import openpyxl
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

BASE_DIR = Path(__file__).resolve().parent
SEED_GZ = BASE_DIR / "erp" / "seed" / "seed_bundle.json.gz"
OUT_PATH = BASE_DIR / "anchor_1500_skus_and_ncr_rfq.xlsx"

NAVY_FILL = PatternFill(start_color="0F4C81", end_color="0F4C81", fill_type="solid")
SOFT_FILL = PatternFill(start_color="F0F9FF", end_color="F0F9FF", fill_type="solid")
HEADER_FONT = Font(bold=True, color="FFFFFF", size=10)
TITLE_FONT = Font(bold=True, color="0F4C81", size=14)
BOLD_FONT = Font(bold=True, size=10)
THIN_BORDER = Border(
    left=Side(style="thin", color="D0D7DE"),
    right=Side(style="thin", color="D0D7DE"),
    top=Side(style="thin", color="D0D7DE"),
    bottom=Side(style="thin", color="D0D7DE"),
)


def style_header(ws, row_idx: int, ncols: int) -> None:
    ws.row_dimensions[row_idx].height = 28
    for c in range(1, ncols + 1):
        cell = ws.cell(row_idx, c)
        cell.fill = NAVY_FILL
        cell.font = HEADER_FONT
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = THIN_BORDER


def set_widths(ws, widths: dict[int, int]) -> None:
    for col, w in widths.items():
        ws.column_dimensions[get_column_letter(col)].width = w


def main() -> None:
    with gzip.open(SEED_GZ, "rt", encoding="utf-8") as gf:
        bundle = json.load(gf)

    anchor_ids = set(bundle.get("anchor_ids") or [])
    anchors = [p for p in bundle.get("products", []) if p["product_id"] in anchor_ids]
    anchors.sort(key=lambda x: (x.get("clinical_activity") or "", x.get("brand_name") or "", x.get("name") or ""))

    dealers = bundle.get("dealers", [])
    ncr_and_oem = [
        d for d in dealers
        if d.get("state") in ("Delhi", "Haryana", "Uttar Pradesh")
        or any(k in (d.get("brands_handled") or "").lower() for k in ("gdc", "pyrax", "prevest", "api", "orikam", "dentsply", "3m", "mani"))
    ]

    wb = openpyxl.Workbook()
    wb.remove(wb.active)

    # Sheet 1: RFQ Summary
    ws1 = wb.create_sheet("1_RFQ_Summary_and_Plan")
    ws1["A1"] = "Phase 1 Anchor Supply (P1-01 / P1-02 / P1-03): Top 1,500 SKUs & NCR RFQ Pack"
    ws1["A1"].font = TITLE_FONT
    ws1["A2"] = "Curated fast-moving in-stock tradeable SKUs prioritized by bulk tier demand, clinical repeat workflow, and benchmark MNC/domestic brands."

    by_act = Counter(p.get("clinical_activity") or "Other" for p in anchors)
    by_brand = Counter(p.get("brand_name") or "Other" for p in anchors)

    kpis = [
        ("Total Anchor Fast-Moving SKUs Locked (P1-01)", len(anchors)),
        ("Distinct Brands in Anchor Basket", len(by_brand)),
        ("Distinct Clinical Workflows Covered", len(by_act)),
        ("NCR & Priority OEM Dealer RFQ Targets", len(ncr_and_oem)),
        ("Target Reference Margin Floor (Ex-GST vs Selling)", "18% - 22%"),
    ]
    for r_i, (k, v) in enumerate(kpis, 4):
        c1, c2 = ws1.cell(r_i, 1, k), ws1.cell(r_i, 2, v)
        c1.font, c2.font = BOLD_FONT, BOLD_FONT
        c1.fill, c2.fill = SOFT_FILL, SOFT_FILL
        c1.border, c2.border = THIN_BORDER, THIN_BORDER

    r0 = 11
    ws1.cell(r0, 1, "Clinical Activity")
    ws1.cell(r0, 2, "Anchor SKUs")
    ws1.cell(r0, 3, "Avg Selling Price (INR)")
    style_header(ws1, r0, 3)

    act_prices = defaultdict(list)
    for p in anchors:
        act_prices[p.get("clinical_activity") or "Other"].append(float(p.get("selling_price") or 0))
    for i, (act, cnt) in enumerate(by_act.most_common(), r0 + 1):
        avg_sp = round(sum(act_prices[act]) / max(1, len(act_prices[act])), 1)
        ws1.cell(i, 1, act).border = THIN_BORDER
        ws1.cell(i, 2, cnt).border = THIN_BORDER
        ws1.cell(i, 3, avg_sp).border = THIN_BORDER

    r_b0 = r0
    ws1.cell(r_b0, 5, "Top 25 Anchor Brands")
    ws1.cell(r_b0, 6, "Anchor SKUs")
    style_header(ws1, r_b0, 6)
    for c in (1, 2, 3):
        ws1.cell(r_b0, c).fill = NAVY_FILL
    ws1.cell(r_b0, 4).fill = PatternFill(fill_type=None)
    for i, (bn, cnt) in enumerate(by_brand.most_common(25), r_b0 + 1):
        ws1.cell(i, 5, bn).border = THIN_BORDER
        ws1.cell(i, 6, cnt).border = THIN_BORDER
    set_widths(ws1, {1: 44, 2: 18, 3: 24, 4: 4, 5: 30, 6: 16})

    # Sheet 2: Anchor 1,500 SKUs Master
    ws2 = wb.create_sheet("2_Anchor_1500_SKUs")
    headers2 = [
        "Product ID", "SKU", "Product Name", "Brand", "Master Category",
        "Clinical Activity", "L1 Category", "MRP (INR)", "Dentalkart Selling (INR)",
        "GST %", "Target Ex-GST Landing Cost (20% GM Ceiling)", "Bulk Tier", "Suggested Opening Qty",
        "Dealer Quote Ex-GST (Fill)", "Quoted Dealer Name", "Product URL",
    ]
    for c, h in enumerate(headers2, 1):
        ws2.cell(1, c, h)
    style_header(ws2, 1, len(headers2))
    ws2.freeze_panes = "A2"
    ws2.auto_filter.ref = f"A1:{get_column_letter(len(headers2))}{len(anchors)+1}"

    for r_i, p in enumerate(anchors, 2):
        sp = float(p.get("selling_price") or 0)
        gst = float(p.get("gst_pct") or 5)
        sp_ex = sp / (1.0 + gst / 100.0) if sp > 0 else 0
        target_land = round(sp_ex * 0.80, 2)
        open_qty = 10 if sp < 500 else (5 if sp < 2500 else 2)
        vals = [
            p["product_id"], p["sku"], p["name"], p["brand_name"], p["master_category"],
            p["clinical_activity"], p["l1_category"], p["mrp"], sp, gst,
            target_land, "Yes" if p.get("has_tier") else "No", open_qty, "", "", p.get("url", ""),
        ]
        for c, v in enumerate(vals, 1):
            ws2.cell(r_i, c, v).border = THIN_BORDER
    set_widths(ws2, {1: 12, 2: 16, 3: 46, 4: 20, 5: 15, 6: 26, 7: 22, 8: 12, 9: 16, 10: 10, 11: 20, 12: 11, 13: 14, 14: 18, 15: 26, 16: 36})

    # Sheet 3: NCR & OEM Dealer RFQ Targets
    ws3 = wb.create_sheet("3_NCR_Dealers_and_OEM_RFQ")
    headers3 = [
        "Dealer / OEM Name", "City", "State", "Type", "Contact Person", "Phone", "Email",
        "Brands Handled", "Categories", "Credit Days", "Min Order (INR)", "Outreach Stage", "Address",
    ]
    for c, h in enumerate(headers3, 1):
        ws3.cell(1, c, h)
    style_header(ws3, 1, len(headers3))
    ws3.freeze_panes = "A2"
    for r_i, d in enumerate(ncr_and_oem, 2):
        vals = [
            d.get("name", ""), d.get("city", ""), d.get("state", ""), d.get("dealer_type", ""),
            d.get("contact_person", ""), d.get("phone", ""), d.get("email", ""),
            d.get("brands_handled", ""), d.get("categories_handled", ""),
            d.get("credit_days", 0), d.get("min_order_value", 0), d.get("deal_stage", "Prospected"), d.get("address", ""),
        ]
        for c, v in enumerate(vals, 1):
            ws3.cell(r_i, c, v).border = THIN_BORDER
    set_widths(ws3, {1: 34, 2: 15, 3: 16, 4: 28, 5: 18, 6: 16, 7: 26, 8: 34, 9: 28, 10: 12, 11: 14, 12: 14, 13: 42})

    # Sheet 4: ERP Quote Upload Template
    ws4 = wb.create_sheet("4_ERP_Quote_Upload_Template")
    headers4 = ["sku", "product_name", "brand_name", "mrp", "dentalkart_selling_price", "base_cost", "gst_pct", "freight", "moq", "credit_days", "valid_until", "notes"]
    for c, h in enumerate(headers4, 1):
        ws4.cell(1, c, h)
    style_header(ws4, 1, len(headers4))
    ws4.freeze_panes = "A2"
    for r_i, p in enumerate(anchors, 2):
        vals = [p["sku"], p["name"], p["brand_name"], p["mrp"], p["selling_price"], "", p["gst_pct"], 0, 1, 15, "", "Anchor 1500 RFQ"]
        for c, v in enumerate(vals, 1):
            ws4.cell(r_i, c, v).border = THIN_BORDER
    set_widths(ws4, {1: 16, 2: 44, 3: 20, 4: 12, 5: 18, 6: 14, 7: 10, 8: 10, 9: 8, 10: 12, 11: 14, 12: 20})

    wb.save(OUT_PATH)
    print(f"Saved RFQ Workbook: {OUT_PATH} | anchor_skus={len(anchors)} | ncr_oem_dealers={len(ncr_and_oem)}")


if __name__ == "__main__":
    main()
