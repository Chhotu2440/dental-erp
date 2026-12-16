"""Generate formatted Pan-India Dental Clinics, all 341 DCI Dental Colleges, and State Dental Councils Excel workbook."""
import gzip
import json
from collections import Counter
from pathlib import Path

import openpyxl
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

BASE_DIR = Path(__file__).resolve().parent
SEED_GZ = BASE_DIR / "erp" / "seed" / "seed_bundle.json.gz"
OUT_PATH = BASE_DIR / "india_dental_clinics_and_colleges.xlsx"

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

    clinics = bundle.get("clinics", [])
    colleges = bundle.get("colleges", [])
    councils = bundle.get("councils", [])

    wb = openpyxl.Workbook()
    wb.remove(wb.active)

    # Sheet 1: Summary & State-wise Coverage
    ws1 = wb.create_sheet("1_Summary_State_Coverage")
    ws1["A1"] = "Pan-India Dental Clinics & DCI-Recognized BDS/MDS Colleges Directory"
    ws1["A1"].font = TITLE_FONT
    ws1["A2"] = (
        "Note: Clinics tab lists verified national chains (covering 1,100+ branches pan-India) plus major city specialty clinics. "
        "Colleges tab contains all 341 DCI-recognized full-time BDS/MDS dental colleges & AIIMS CDER across India."
    )

    with_contact = sum(1 for c in colleges if c.get("phone") or c.get("email"))
    clinic_cities = len({c.get("city", "") for c in clinics if c.get("city")})
    college_states = Counter(c.get("state", "Other") for c in colleges)
    clinic_states = Counter(c.get("state", "Other") for c in clinics)

    kpis = [
        ("Verified Dental Clinics & National Chains Listed", len(clinics)),
        ("Cities Directly Represented in Clinics Sheet", clinic_cities),
        ("Total Official Full-Time Dental Colleges (DCI + AIIMS)", len(colleges)),
        ("Colleges with Direct Verified Phone/Email Populated", with_contact),
        ("States & UTs Covered (Colleges)", len(college_states)),
        ("Official Dental Councils (National + State)", len(councils)),
    ]
    for r_i, (k, v) in enumerate(kpis, 4):
        c1, c2 = ws1.cell(r_i, 1, k), ws1.cell(r_i, 2, v)
        c1.font, c2.font = BOLD_FONT, BOLD_FONT
        c1.fill, c2.fill = SOFT_FILL, SOFT_FILL
        c1.border, c2.border = THIN_BORDER, THIN_BORDER

    ws1.cell(12, 1, "State / UT")
    ws1.cell(12, 2, "Dental Colleges (DCI/Apex)")
    ws1.cell(12, 3, "Verified Clinics/Chains Listed")
    style_header(ws1, 12, 3)

    all_states = sorted(set(college_states.keys()) | set(clinic_states.keys()))
    for r_i, st in enumerate(all_states, 13):
        vals = [st, college_states.get(st, 0), clinic_states.get(st, 0)]
        for c_i, val in enumerate(vals, 1):
            cell = ws1.cell(r_i, c_i, val)
            cell.border = THIN_BORDER
    set_widths(ws1, {1: 42, 2: 24, 3: 28})

    # Sheet 2: Verified Pan-India Dental Clinics & Chains
    ws2 = wb.create_sheet("2_Pan_India_Dental_Clinics")
    ws2.freeze_panes = "A4"
    ws2["A1"] = f"Verified Pan-India Dental Clinic Chains & City Specialty Clinics ({len(clinics)} Entries)"
    ws2["A1"].font = TITLE_FONT
    h2 = ["Clinic / Chain Name", "City", "State", "Type / Network", "Phone / Helpline", "Email", "Website", "Address / Branch Coverage", "Notes"]
    for i, h in enumerate(h2, 1):
        ws2.cell(3, i, h)
    style_header(ws2, 3, len(h2))
    for r_i, c in enumerate(clinics, 4):
        vals = [
            c.get("name", ""), c.get("city", ""), c.get("state", ""), c.get("clinic_type", ""),
            c.get("phone", ""), c.get("email", ""), c.get("website", ""), c.get("address", ""), c.get("notes", ""),
        ]
        for c_i, val in enumerate(vals, 1):
            cell = ws2.cell(r_i, c_i, val)
            cell.border = THIN_BORDER
            cell.alignment = Alignment(vertical="top", wrap_text=True)
    set_widths(ws2, {1: 36, 2: 15, 3: 16, 4: 26, 5: 26, 6: 28, 7: 26, 8: 44, 9: 38})

    # Sheet 3: All 341 Official Full-Time Dental Colleges in India (BDS/MDS)
    ws3 = wb.create_sheet("3_All_Dental_Colleges_341")
    ws3.freeze_panes = "A4"
    ws3["A1"] = f"Official India Dental Colleges Offering Full-Time BDS / MDS ({len(colleges)} Institutions)"
    ws3["A1"].font = TITLE_FONT
    h3 = ["DCI Code", "College / Institute Name", "City", "State", "Management Type", "Full-Time Courses", "Phone", "Email", "Website", "Address", "Notes / Seats"]
    for i, h in enumerate(h3, 1):
        ws3.cell(3, i, h)
    style_header(ws3, 3, len(h3))

    sorted_colleges = sorted(
        colleges,
        key=lambda x: (0 if (x.get("phone") or x.get("email")) else 1, x.get("state", ""), x.get("city", ""), x.get("name", "")),
    )
    for r_i, co in enumerate(sorted_colleges, 4):
        vals = [
            co.get("dci_id", ""), co.get("name", ""), co.get("city", ""), co.get("state", ""),
            co.get("mgmt_type", ""), co.get("courses", ""), co.get("phone", ""), co.get("email", ""),
            co.get("website", ""), co.get("address", ""), co.get("notes", ""),
        ]
        for c_i, val in enumerate(vals, 1):
            cell = ws3.cell(r_i, c_i, val)
            cell.border = THIN_BORDER
            cell.alignment = Alignment(vertical="top", wrap_text=True)
    set_widths(ws3, {1: 11, 2: 46, 3: 18, 4: 18, 5: 24, 6: 22, 7: 26, 8: 28, 9: 28, 10: 42, 11: 36})

    # Sheet 4: State Dental Councils Directory
    ws4 = wb.create_sheet("4_State_Dental_Councils")
    ws4.freeze_panes = "A4"
    ws4["A1"] = f"Official National & State Dental Councils Contact Directory ({len(councils)} Entries)"
    ws4["A1"].font = TITLE_FONT
    h4 = ["Dental Council Name", "City", "State", "Phone", "Email", "Website", "Official Address"]
    for i, h in enumerate(h4, 1):
        ws4.cell(3, i, h)
    style_header(ws4, 3, len(h4))
    for r_i, cn in enumerate(councils, 4):
        vals = [cn.get("name", ""), cn.get("city", ""), cn.get("state", ""), cn.get("phone", ""), cn.get("email", ""), cn.get("website", ""), cn.get("address", "")]
        for c_i, val in enumerate(vals, 1):
            cell = ws4.cell(r_i, c_i, val)
            cell.border = THIN_BORDER
            cell.alignment = Alignment(vertical="top", wrap_text=True)
    set_widths(ws4, {1: 36, 2: 18, 3: 16, 4: 26, 5: 30, 6: 26, 7: 48})

    wb.save(OUT_PATH)
    print(f"Saved Excel workbook: {OUT_PATH} | clinics={len(clinics)} | colleges={len(colleges)} | councils={len(councils)}")


if __name__ == "__main__":
    main()
