import json
from collections import Counter, defaultdict
from pathlib import Path

import openpyxl
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
OUT_PATH = BASE_DIR / "delhi_ncr_dental_dealers_and_brand_sourcing.xlsx"

NAVY_FILL = PatternFill(start_color="0F4C81", end_color="0F4C81", fill_type="solid")
KPI_FILL = PatternFill(start_color="EDF4FA", end_color="EDF4FA", fill_type="solid")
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
    wb = openpyxl.Workbook()
    wb.remove(wb.active)

    # Sheet 1: Verified Delhi NCR Multi-Brand Dealers & Hubs
    ws1 = wb.create_sheet("1_NCR_MultiBrand_Dealers")
    ws1.freeze_panes = "A4"
    ws1["A1"] = "Verified Delhi NCR Dental Dealers, Wholesalers & Regional Hubs"
    ws1["A1"].font = TITLE_FONT

    h1 = [
        "Dealer / Organization", "Hub / City", "Dealer Type", "Address",
        "Phone / Mobile", "Email / Website", "Key Brands / Categories Handled", "Notes / Verification Source",
    ]
    for i, h in enumerate(h1, 1):
        ws1.cell(3, i, h)
    style_header(ws1, 3, len(h1))

    ncr_dealers = [
        ("Libral Traders Pvt. Ltd. (HO)", "Okhla Phase 2, New Delhi", "Major Multi-Brand Importer & Distributor",
         "B-84/1, Okhla Industrial Area, Phase-2, New Delhi - 110020", "+91-9871231810 / 011-40726678",
         "onlineorders@libral.in | libraltraders.com", "Multi-brand consumables, ortho, lab, surgical, Mani/DPI/Prime/MAARC & imports", "Official website + trade listings"),
        ("Unicorn Denmart Ltd. (HO & Showroom)", "New Rajender Nagar, New Delhi", "Corporate Importer & National Equipment Dist.",
         "3, Local Shopping Center, M.O.R. Land, DDA Market, Near J-Block, New Rajender Nagar, New Delhi - 110060", "+91-11-45551200",
         "unicorndenmart.net", "NSK (official partner), dental chairs, CBCT/RVG imaging, lasers, CAD/CAM, autoclaves", "Official NSK/Unicorn listings"),
        ("Ruby Dental Pvt. Ltd.", "Jama Masjid / Chandni Chowk, Delhi", "Multi-Brand Stockist & Wholesaler",
         "1085, Bazar Paiwalan, Opp. Jama Masjid Fire Station, Near Gate No. 3, Delhi - 110006", "+91-11-23266400 / +91-11-23285001 / +91-9811144220",
         "-", "Indian & imported dental materials, instruments (incl. Oracraft/GDC/MNC consumables), clinic equipment", "SMTA / Commercial directories"),
        ("Universal Dental Traders", "Karol Bagh, New Delhi", "Multi-Brand Wholesaler & Lab Dealer",
         "16/867, MRG Chamber, 2nd Floor, Nos. 208-210, Joshi Road, Karol Bagh, New Delhi - 110005", "+91-11-41546646 / +91-9810081395",
         "udtarun@hotmail.com", "Dental laboratory products, amalgamators, mixers, clinical consumables & supplies", "SMTA directory"),
        ("Dental Avenue India Pvt. Ltd.", "Udyog Vihar Phase V, Gurugram", "Multi-Brand Corporate Supplier",
         "28-B, Udyog Vihar, Phase V, Gurugram, Haryana - 122016", "+91-9820013631 / +91-124-4275999",
         "info@dentalavenue.net | dentalavenueindia.com", "Multi-brand clinic consumables, instruments (incl. Hu-Friedy dealer network), equipment", "SMTA / Official website"),
        ("Confident Dental Equipments Ltd.", "Mayapuri Phase 2, New Delhi", "Equipment Manufacturer & Regional Depot",
         "Shop No. A-28, Mayapuri Industrial Area, Phase-2, Opp. New Era Public School, New Delhi - 110064", "+91-11-28112991 / +91-9871800309",
         "-", "Dental chairs, X-rays, compressors, clinical setup equipment", "Commercial directory"),
        ("Chaman Dental Supplier", "Daryaganj (Near MAIDS), New Delhi", "Retail & Wholesale Dental Dealer",
         "Shop No. 3, Makki Masjid, Meerdard Road, Near Maulana Azad Dental College, New Delhi - 110002", "+91-9871354377",
         "-", "Student kits, consumables, instruments & general clinic supplies", "SMTA directory"),
        ("Dental Tree Supply Co.", "Jama Masjid, Delhi", "Wholesale Dental Dealer",
         "1109, Bazar Paiwala, Near Jama Masjid Gate No. 3, Delhi - 110006", "+91-9555912555",
         "-", "General dental consumables, instruments & clinic materials", "SMTA directory"),
        ("Sunshine Dental Co.", "Chawri Bazar / Dariba Kalan, Delhi", "Wholesale Dental Dealer",
         "1393, Ground Floor, Bazar Guliyan, Dariba Kalan, Delhi - 110006", "+91-9773661853 / +91-9711007476",
         "-", "General dental supplies, consumables & instruments", "SMTA directory"),
        ("Star Dental Mart", "Daryaganj, New Delhi", "Dental Store & Supplier",
         "Shop No. 305, First Floor, Delhi Gate, Sitaram Bazar Road, Near Telephone Exchange, Daryaganj, New Delhi - 110002", "+91-9810865312",
         "-", "Clinical consumables & instruments", "Local directory"),
        ("Ashoosons (API Dental Products)", "Wazirpur Industrial Area, New Delhi", "Manufacturer & Wholesale Distributor",
         "Plot No. WP-547, Wazirpur Industrial Area, Near Wazirpur Village, Ashok Vihar, New Delhi - 110052", "+91-11-42267285 / +91-8700961929",
         "info@dentalbigbazaar.com / ashoosons@vsnl.com", "API brand dental instruments, consumables, endodontic & surgical items", "Official / TradeIndia / Delhi Chamber"),
        ("Orikam Healthcare India Pvt. Ltd.", "Gurugram, Haryana", "Importer & Equipment/Consumable Brand",
         "3rd Floor, Arogyam Building, Subhash Nagar, New Railway Road, Gurugram, Haryana - 122001", "+91-124-4361189 / +91-9560394007",
         "orikamhealthcare.com", "Dental equipment, endomotors, apex locators, scalers (Woodpecker/Orikam lines) & consumables", "Official website"),
        ("DentalMart (Online/Warehouse)", "Ghitorni, New Delhi", "Online B2B/B2C Dental Supplier",
         "Khasra No. 385, Second Floor Front Side, Near 100 Ft Road, Ghitorni, New Delhi - 110030", "-",
         "dentalmart.in", "Multi-brand consumables & dental materials", "Official website"),
        ("Chesa Dental Care Services Ltd. (Branch)", "Bali Nagar, New Delhi", "Equipment Manufacturer & Branch",
         "Bali Nagar, New Delhi (HQ: Whitefield, Bengaluru - 560066)", "+91-7338186333 (HQ Enquiries)",
         "chesadentalcare.com", "Dental chairs, compressors, clinical equipment", "Official website / directory"),
        ("SMTA (Surgical Manufacturers & Traders Assoc.)", "Daryaganj, New Delhi", "Apex Industry Trade Association",
         "60, Daryaganj, New Delhi - 110002", "+91-11-41674300",
         "smta@smta.in | smta.in", "Directory of verified Delhi NCR dental/surgical wholesalers & importers", "Official SMTA directory"),
    ]
    for r_i, row in enumerate(ncr_dealers, 4):
        for c_i, val in enumerate(row, 1):
            cell = ws1.cell(r_i, c_i, val)
            cell.border = THIN_BORDER
            cell.alignment = Alignment(vertical="top", wrap_text=True)

    set_widths(ws1, {1: 32, 2: 24, 3: 26, 4: 44, 5: 28, 6: 30, 7: 38, 8: 26})

    # Sheet 2: Brand Official India Offices & Master Distributors
    ws2 = wb.create_sheet("2_Brand_Official_Offices")
    ws2.freeze_panes = "A4"
    ws2["A1"] = "Official Brand India Offices & Master Distribution Contacts (For Direct Dealership / Sub-Distributors)"
    ws2["A1"].font = TITLE_FONT

    h2 = ["Brand Name", "Library SKUs", "Office Location", "Full Address", "Phone / Toll-Free", "Email / Website", "Distribution Model"]
    for i, h in enumerate(h2, 1):
        ws2.cell(3, i, h)
    style_header(ws2, 3, len(h2))

    brand_offices = [
        ("Dentsply Sirona (Dentsply)", 422, "Gurugram (NCR)", "15th Floor, Building No. 9A, DLF Cyber City, Phase-3, Gurugram, Haryana - 122002", "+91-124-6630000 / 1800-208-1011", "info.india@dentsplysirona.com", "Corporate NCR office + authorized regional dealers"),
        ("3M ESPE (3M Oral Care)", 189, "Gurugram (NCR Branch) / Bengaluru HQ", "60-61, Udyog Vihar, Phase IV, Gurugram, Haryana - 122001", "+91-124-3854100 / 1800-425-3030", "3mindia.in", "Authorized distributor network via Gurgaon branch"),
        ("Ivoclar Vivadent", 164, "Gurugram (NCR)", "Emaar Digital Greens, Tower A, 8th Floor, Unit 824-827, Sec-61, Golf Course Ext Rd, Gurugram - 122011", "+91-8448897498 / +91-8527421144 (Tech)", "customercare.in@ivoclar.com", "Direct corporate NCR office + authorized dealers"),
        ("Septodont India", 16, "Pitampura, New Delhi", "No. 101-104, 1st Floor, Plot No. 3, Sagar Complex, LSC, Pitampura, Delhi - 110088", "+91-8657774545 / +91-8655880800", "info@septodontindia.com", "Regional office + pharma/dental stockists"),
        ("Shofu Dental India", 56, "Okhla Phase-II, New Delhi", "B-6/7, First Floor, Okhla Industrial Area, Phase-II, New Delhi - 110020", "+91-11-49441400 / +91-9831011088", "info@shofudental.co.in", "Direct Delhi office + authorized dealers"),
        ("Coltene India", 84, "New Delhi / Navi Mumbai", "Registered in New Delhi; manufacturing in Navi Mumbai", "+91-7045307478 / +91-8043808881", "info@colteneindia.in", "Corporate India team + regional distributors"),
        ("Straumann Dental India", 4, "Gurugram (NCR Office)", "8th Floor, Unit 801, Emaar Capital Tower-1, M.G. Road, Gurugram, Haryana - 122002", "+91-124-4310600", "customerservice.in@straumann.com", "Direct implant sales & training hub"),
        ("Dentium India (Implantium)", 13, "Gurugram (NCR HQ)", "8th Floor, The Palm Spring Plaza Building, Golf Course Road, Sec-54, Gurugram - 122002", "+91-9625994598", "info.india@dentium.com", "Direct NCR HQ"),
        ("Osstem Implant India", 14, "Gurugram (NCR Depot)", "Sector 47 / Sector 49, Gurugram, Haryana - 122018", "-", "Via Osstem regional NCR office", "Direct regional sales & implant depot"),
        ("Kerr & Ormco (Envista)", 86, "Mumbai HQ (North Zone Support)", "2nd Floor, SFB-11, Art Guild House, CTS 124, LBS Marg, Kurla West, Mumbai - 400070", "1800-267-4321 / +91-9555578734 (Ormco North)", "kerrmarketingindia@envistaco.com", "North Zone manager + authorized NCR stockists"),
        ("Nobel Biocare India", 1, "Mumbai HQ", "2nd Floor, SFB-11, Art Guild House, CTS 124, LBS Marg, Kurla West, Mumbai - 400070", "1800-267-4321 / 1800-266-9998", "customercare.india@nobelbiocare.com", "Direct corporate team + regional dealers"),
        ("GC India Dental", 125, "Medak / Hyderabad HQ", "Plot No. 233, Phase III, IDA Pashamylaram, Patancheru, Medak, Telangana - 502307", "+91-7032555369", "info.gcindia@gc.dental", "Pan-India depot + Delhi/Chandni Chowk dealers"),
        ("GDC Fine Crafted Dental", 1138, "Hoshiarpur, Punjab", "PPL 409 Complex, Katcha Shergarh Road, Near Ravidass Nagar, Hoshiarpur, Punjab - 146001", "+91-7009545466 / +91-9815019566", "gdcdental.com", "Direct manufacturer + NCR multi-brand dealers"),
        ("JULL-DENT", 457, "Jalandhar / Mumbai", "Jalandhar (Mfg) / Mumbai Operations", "+91-9082242914", "julldent.com", "Direct manufacturer + NCR dental depots"),
        ("Prevest DenPro Ltd.", 60, "Jammu (EPIP Park)", "EPIP Park, Bari Brahmana, Jammu, India", "+91-8899074151 / +91-9858511041", "prevestdenpro.com", "Direct manufacturer + authorized NCR distributors"),
        ("DPI (Dental Products of India)", 107, "Fort, Mumbai", "Commercial Union House, 9 Wallace Street, Fort, Mumbai - 400001", "+91-22-22197101", "dpi.co.in", "Stocked by Libral Traders & Paiwalan/Karol Bagh dealers"),
        ("Prime Dental Products", 107, "Thane (West), Maharashtra", "Plot No. A-148, Road No. 24, MIDC, Wagle Industrial Estate, Thane (W) - 400604", "+91-9272235922 / +91-7942616415", "prime-dental.in", "Stocked by Libral Traders & NCR dealers"),
        ("MAARC (Shiva Products)", 202, "Vasai East, Palghar, MH", "214, Bluebell Industrial Estate, Chinchpada, Vasai East, Palghar - 401208", "+91-9967806543 / +91-9987637290", "maarcdental.com", "Stocked by Libral Traders & NCR dealers"),
        ("Pyrax Polymers", 86, "Roorkee, Uttarakhand", "Khasra No. 104/2M & 106M, Village Salempur Rajputana, Roorkee, UK - 247667", "+91-9412070794 / +91-9568889797", "pyrax.polymars123@gmail.com", "Close to NCR; direct factory & wholesale supply"),
        ("API (Ashoosons)", 166, "Wazirpur, New Delhi", "Plot No. WP-547, Wazirpur Industrial Area, Ashok Vihar, New Delhi - 110052", "+91-11-42267285 / +91-8700961929", "info@dentalbigbazaar.com", "Direct Delhi NCR manufacturer"),
        ("Hu-Friedy", 27, "Global / NCR Dealer Network", "Supplied via NCR dealers (Dental Avenue, Hawk Denmart, etc.)", "1-800-483-7433 (Global)", "care@hu-friedy.com", "Via authorized NCR surgical/instrument dealers"),
        ("NSK (via Unicorn Denmart)", 45, "New Rajender Nagar, Delhi", "3, LSC, MOR Land, DDA Market, New Rajender Nagar, New Delhi - 110060", "+91-11-45551200", "unicorndenmart.net", "Authorized India partner"),
    ]
    for r_i, row in enumerate(brand_offices, 4):
        for c_i, val in enumerate(row, 1):
            cell = ws2.cell(r_i, c_i, val)
            cell.border = THIN_BORDER
            cell.alignment = Alignment(vertical="top", wrap_text=True)

    set_widths(ws2, {1: 28, 2: 12, 3: 24, 4: 44, 5: 28, 6: 30, 7: 34})

    # Sheet 3: All 363 Library Brands mapped to Sourcing Channel & Recommended NCR Contact
    ws3 = wb.create_sheet("3_All_363_Brands_Sourcing")
    ws3.freeze_panes = "A4"
    ws3["A1"] = "All 363 Product Library Brands -> Sourcing Strategy & Primary NCR Channel"
    ws3["A1"].font = TITLE_FONT

    h3 = [
        "Brand Name", "SKU Count", "Brand Type (Library Label)", "Top L1 Category",
        "Avg Selling Price (₹)", "Sourcing Classification", "Recommended NCR Channel / Contact",
    ]
    for i, h in enumerate(h3, 1):
        ws3.cell(3, i, h)
    style_header(ws3, 3, len(h3))

    rows = [json.loads(l) for l in (DATA_DIR / "all_products_merged.jsonl").read_text(encoding="utf-8").splitlines() if l.strip()]
    brands_raw = json.loads((DATA_DIR / "brands.json").read_text(encoding="utf-8")).get("brands", {})
    brand_meta = {}
    for items in brands_raw.values():
        for b in items:
            brand_meta[(b.get("brand_name") or "").strip().lower()] = b

    by_brand = defaultdict(list)
    for r in rows:
        bn = (r.get("Brand Name") or "").strip()
        if bn:
            by_brand[bn].append(r)

    # Include any brand in brands.json with 0 SKUs too
    all_brand_names = list(by_brand.keys())
    seen_lower = {b.lower() for b in all_brand_names}
    for items in brands_raw.values():
        for b in items:
            bn = (b.get("brand_name") or "").strip()
            if bn and bn.lower() not in seen_lower:
                all_brand_names.append(bn)
                seen_lower.add(bn.lower())

    direct_map = {
        "dentsply": "Dentsply Sirona Gurugram (+91-124-6630000) / Paiwalan & Libral Traders",
        "3m espe": "3M Oral Care Gurugram (+91-124-3854100) / Libral Traders Okhla",
        "ivoclar vivadent": "Ivoclar Gurugram (+91-8448897498)",
        "septodont": "Septodont Pitampura Delhi (+91-8657774545)",
        "shofu": "Shofu Okhla Phase-II Delhi (+91-11-49441400)",
        "coltene": "Coltene India (+91-7045307478) / Paiwalan wholesalers",
        "straumann": "Straumann Gurugram (+91-124-4310600)",
        "dentium": "Dentium Gurugram HQ (+91-9625994598)",
        "osstem": "Osstem Gurugram Sector 47/49 Depot",
        "kerr": "Kerr India (1800-267-4321) / Libral Traders Okhla",
        "ormco": "Ormco North Zone (+91-9555578734)",
        "nobel biocare": "Nobel Biocare India (1800-267-4321)",
        "gc": "GC India (+91-7032555369) / Ruby Dental Paiwalan",
        "gdc": "GDC Hoshiarpur (+91-7009545466) / Ruby Dental & Paiwalan Hub",
        "jull-dent": "JULL-DENT (+91-9082242914) / NCR Depots",
        "prevest denpro": "Prevest DenPro (+91-8899074151) / Libral Traders Okhla",
        "dpi": "DPI Mumbai (+91-22-22197101) / Libral Traders & Karol Bagh",
        "prime dental products": "Prime Dental Thane (+91-9272235922) / Libral Traders Okhla",
        "maarc": "MAARC Vasai (+91-9967806543) / Libral Traders Okhla",
        "pyrax": "Pyrax Roorkee (+91-9412070794) / Direct NCR delivery",
        "api": "Ashoosons Wazirpur Delhi (+91-11-42267285)",
        "hu-friedy": "Dental Avenue Gurugram (+91-9820013631) / Hawk Denmart",
        "nsk": "Unicorn Denmart New Rajender Nagar (+91-11-45551200)",
        "woodpecker": "Orikam Healthcare Gurugram (+91-124-4361189) / Unicorn Denmart",
        "chesa": "Chesa Dental Bali Nagar Delhi (+91-7338186333)",
        "confident": "Confident Dental Mayapuri Delhi (+91-11-28112991)",
        "oracraft": "Ruby Dental Paiwalan (+91-9811144220) / Delhi wholesalers",
        "mani": "Libral Traders Okhla (+91-9871231810) / Ruby Dental Paiwalan",
    }

    sorted_brands = sorted(all_brand_names, key=lambda b: (-len(by_brand.get(b, [])), b.lower()))
    for r_i, bn in enumerate(sorted_brands, 4):
        items = by_brand.get(bn, [])
        m = brand_meta.get(bn.lower(), {})
        lbl = m.get("additional_label") or ("own brands" if m.get("is_inhouse") else "other domestic")
        is_own = bool(m.get("is_inhouse")) or lbl in ("own brands", "own mnc")
        is_intl = bool(m.get("is_international"))
        top_cat = Counter(x.get("Main Category (L1)") or "-" for x in items).most_common(1)[0][0] if items else "-"
        prices = [float(x["Selling Price"]) for x in items if isinstance(x.get("Selling Price"), (int, float)) and x["Selling Price"] > 0]
        avg_p = round(sum(prices) / len(prices), 2) if prices else 0

        if is_own:
            strat = "Competitor Private Label — Source OEM Equivalent (Own Brand)"
            rec = "Jalandhar/Hoshiarpur (instruments), Bhiwadi/Delhi (consumables), China/Roorkee OEMs"
        elif bn.lower() in direct_map:
            strat = "Direct Brand Office / Authorized NCR Distributor"
            rec = direct_map[bn.lower()]
        elif is_intl or lbl == "other mnc":
            strat = "Authorized Importer / NCR Multi-Brand Wholesaler"
            rec = "Libral Traders Okhla (+91-9871231810) / Ruby Dental Paiwalan / SMTA Member Hub"
        else:
            strat = "Domestic Manufacturer / Delhi Wholesale Hub"
            rec = "Ruby Dental Paiwalan (+91-9811144220) / Universal Dental Karol Bagh (+91-11-41546646)"

        vals = [bn, len(items), str(lbl), top_cat, avg_p, strat, rec]
        for c_i, val in enumerate(vals, 1):
            cell = ws3.cell(r_i, c_i, val)
            cell.border = THIN_BORDER
            if c_i == 5:
                cell.number_format = "₹#,##0"

    set_widths(ws3, {1: 28, 2: 11, 3: 20, 4: 24, 5: 18, 6: 44, 7: 54})

    # Sheet 4: Full Pan-India Dealers Directory (from ERP seed bundle)
    import gzip
    seed_gz = BASE_DIR / "erp" / "seed" / "seed_bundle.json.gz"
    if seed_gz.exists():
        with gzip.open(seed_gz, "rt", encoding="utf-8") as gf:
            seed_dealers = json.load(gf).get("dealers", [])
        ws4 = wb.create_sheet("4_Pan_India_Dealers")
        ws4.freeze_panes = "A4"
        ws4["A1"] = f"Pan-India Verified Dental Dealers & Brand Distributors ({len(seed_dealers)} Entries)"
        ws4["A1"].font = TITLE_FONT
        h4 = ["Dealer Name", "City", "State", "Hub / Area", "Dealer Type", "Phone / Mobile", "Alt Phone", "Email / Website", "Address", "Brands Handled", "Categories Handled", "Notes"]
        for i, h in enumerate(h4, 1):
            ws4.cell(3, i, h)
        style_header(ws4, 3, len(h4))
        for r_i, d in enumerate(seed_dealers, 4):
            vals = [
                d.get("name", ""), d.get("city", ""), d.get("state", ""), d.get("hub_city", ""),
                d.get("dealer_type", ""), d.get("phone", ""), d.get("alt_phone", ""),
                " | ".join(x for x in [d.get("email", ""), d.get("website", "")] if x),
                d.get("address", ""), d.get("brands_handled", ""), d.get("categories_handled", ""), d.get("notes", ""),
            ]
            for c_i, val in enumerate(vals, 1):
                cell = ws4.cell(r_i, c_i, val)
                cell.border = THIN_BORDER
                cell.alignment = Alignment(vertical="top", wrap_text=True)
        set_widths(ws4, {1: 30, 2: 15, 3: 16, 4: 26, 5: 26, 6: 16, 7: 16, 8: 28, 9: 42, 10: 32, 11: 28, 12: 30})

    wb.save(OUT_PATH)
    print(f"Saved dealer & brand sourcing workbook: {OUT_PATH} (brands={len(sorted_brands)})")


if __name__ == "__main__":
    main()
