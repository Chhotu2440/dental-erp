import html
import json
import re
import time
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

import openpyxl
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
OUTPUT_XLSX = BASE_DIR / "dentalkart_catalog.xlsx"
MEDIA_BASE = "https://r2dkmedia.dentalkart.com/media/catalog/product"

# Root category IDs that represent brand buckets or promos rather than clinical/product taxonomy
SECONDARY_CAT_ROOTS = {1971, 2566, 2631, 2693}  # Dental Brands, Offer Zone, Price Request, Exclusive

ILLEGAL_XML_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
STYLE_SCRIPT_RE = re.compile(r"<(?:style|script)[^>]*>.*?</(?:style|script)>", re.IGNORECASE | re.DOTALL)
LI_OPEN_RE = re.compile(r"<li[^>]*>", re.IGNORECASE)
BLOCK_END_RE = re.compile(r"</(?:p|div|li|tr|h[1-6])>|<br\s*/?>", re.IGNORECASE)
TAG_RE = re.compile(r"<[^>]+>")
MULTI_SPACE_RE = re.compile(r"[ \t]+")
MULTI_NL_RE = re.compile(r"\n{3,}")


def clean_str(val: Any, max_len: int = 32700) -> str:
    """Sanitize string for Excel XML compatibility and cell length limit."""
    if val is None:
        return ""
    s = str(val)
    s = ILLEGAL_XML_RE.sub("", s).strip()
    if len(s) > max_len:
        s = s[: max_len - 15] + "... [truncated]"
    return s


def html_to_text(raw: Any) -> str:
    """Convert HTML snippet to clean readable plain text."""
    if not raw:
        return ""
    s = str(raw)
    s = STYLE_SCRIPT_RE.sub(" ", s)
    s = LI_OPEN_RE.sub("\n• ", s)
    s = BLOCK_END_RE.sub("\n", s)
    s = TAG_RE.sub(" ", s)
    s = html.unescape(s)
    lines = [MULTI_SPACE_RE.sub(" ", ln).strip() for ln in s.splitlines()]
    text = "\n".join(ln for ln in lines if ln)
    text = MULTI_NL_RE.sub("\n\n", text)
    return clean_str(text)


def load_jsonl_map(path: Path, key_field: str) -> dict[int, dict]:
    out: dict[int, dict] = {}
    if not path.exists():
        return out
    with path.open("r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                obj = json.loads(line)
                if obj.get(key_field) is not None:
                    out[int(obj[key_field])] = obj
            except Exception:
                pass
    return out


def build_category_index(cats_json: dict) -> tuple[dict[int, dict], list[dict]]:
    """Flatten category hierarchy into lookup map and ordered tree rows."""
    cat_map: dict[int, dict] = {}
    tree_rows: list[dict] = []

    def walk(nodes: list[dict], path_names: list[str], path_ids: list[int], is_root_default: bool = False) -> None:
        for n in nodes:
            cid = int(n["id"])
            name = (n.get("name") or "").strip()
            if is_root_default and cid == 2:
                walk(n.get("children") or [], [], [], is_root_default=False)
                continue
            cur_names = path_names + [name]
            cur_ids = path_ids + [cid]
            is_secondary = any(pid in SECONDARY_CAT_ROOTS for pid in cur_ids)
            url_path = (n.get("url_path") or "").lstrip("/")
            full_url = f"https://www.dentalkart.com/{url_path}" if url_path else ""
            if full_url and not full_url.endswith(".html"):
                full_url += ".html"
            info = {
                "id": cid,
                "name": name,
                "level": len(cur_names),
                "url_path": url_path,
                "url": full_url,
                "parent_id": path_ids[-1] if path_ids else None,
                "parent_name": path_names[-1] if path_names else "",
                "full_path": " > ".join(cur_names),
                "path_names": cur_names,
                "is_secondary": is_secondary,
                "position": n.get("position"),
                "children_count": len(n.get("children") or []),
            }
            cat_map[cid] = info
            tree_rows.append(info)
            walk(n.get("children") or [], cur_names, cur_ids, is_root_default=False)

    walk(cats_json.get("collection") or [], [], [], is_root_default=True)
    return cat_map, tree_rows


def build_brand_index(brands_json: dict) -> tuple[dict[int, dict], dict[str, dict], list[dict]]:
    by_id: dict[int, dict] = {}
    by_name: dict[str, dict] = {}
    rows: list[dict] = []
    for _letter, items in (brands_json.get("brands") or {}).items():
        for b in items:
            bid = b.get("brand_id") or b.get("id")
            bname = (b.get("brand_name") or "").strip()
            if bid is not None:
                by_id[int(bid)] = b
            if bname:
                by_name[bname.lower()] = b
            rows.append(b)
    return by_id, by_name, rows


def full_media_url(path_or_url: str | None) -> str:
    if not path_or_url:
        return ""
    s = str(path_or_url).strip()
    if s.startswith("http://") or s.startswith("https://"):
        return s
    if not s.startswith("/"):
        s = "/" + s
    return MEDIA_BASE + s


def format_tier_prices(tiers: Any) -> str:
    if not tiers or not isinstance(tiers, list):
        return ""
    parts = []
    for t in tiers:
        if isinstance(t, dict):
            qty = t.get("qty") or t.get("min_qty")
            val = t.get("value") or t.get("price")
            grp = t.get("customer_group")
            if qty is not None and val is not None:
                parts.append(f"Qty {qty}+: ₹{val}" + (f" ({grp})" if grp and grp != "ALL GROUPS" else ""))
    return " | ".join(parts)


def pick_primary_category(cat_objs: list[dict], cat_map: dict[int, dict]) -> tuple[str, str, str, list[str], list[str]]:
    """Return (L1, L2, L3+, all_paths, all_names) from product categories."""
    all_paths: list[str] = []
    all_names: list[str] = []
    primary_candidates: list[dict] = []
    secondary_candidates: list[dict] = []

    for c in cat_objs or []:
        if not isinstance(c, dict):
            continue
        cid = c.get("id")
        cname = (c.get("name") or "").strip()
        if cname and cname not in all_names:
            all_names.append(cname)
        info = cat_map.get(int(cid)) if cid is not None else None
        if info:
            if info["full_path"] not in all_paths:
                all_paths.append(info["full_path"])
            if info["is_secondary"]:
                secondary_candidates.append(info)
            else:
                primary_candidates.append(info)
        elif cname:
            if cname not in all_paths:
                all_paths.append(cname)

    chosen_list = primary_candidates or secondary_candidates
    if chosen_list:
        # Prefer deepest category path (most specific categorization)
        best = max(chosen_list, key=lambda x: (x["level"], len(x["full_path"])))
        parts = best["path_names"]
        l1 = parts[0] if len(parts) >= 1 else ""
        l2 = parts[1] if len(parts) >= 2 else ""
        l3 = " > ".join(parts[2:]) if len(parts) >= 3 else ""
        return l1, l2, l3, all_paths, all_names

    return (all_names[0] if all_names else ""), "", "", all_paths, all_names


def main() -> None:
    t0 = time.time()
    print("Loading crawled datasets...")
    cats_json = json.loads((DATA_DIR / "categories.json").read_text(encoding="utf-8"))
    brands_json = json.loads((DATA_DIR / "brands.json").read_text(encoding="utf-8"))
    search_list = json.loads((DATA_DIR / "search_hits.json").read_text(encoding="utf-8"))
    search_map = {int(h["id"]): h for h in search_list if h.get("id")}
    core_map = load_jsonl_map(DATA_DIR / "products_core.jsonl", "product_id")
    details_map = load_jsonl_map(DATA_DIR / "products_details_batch.jsonl", "product_id")
    attrs_map = load_jsonl_map(DATA_DIR / "products_attrs.jsonl", "product_id")

    cat_map, tree_rows = build_category_index(cats_json)
    brand_by_id, brand_by_name, brand_rows = build_brand_index(brands_json)

    all_pids = sorted(set(core_map.keys()) | set(details_map.keys()) | set(search_map.keys()))
    print(f"Total unique products to export: {len(all_pids)}")

    # Build parent lookup so child variants can inherit parent taxonomy/category/search metadata if missing
    parent_lookup: dict[int, dict] = {}
    for pid in all_pids:
        c = core_map.get(pid, {})
        d = details_map.get(pid, {})
        sh = search_map.get(pid, {})
        parent_lookup[pid] = {"core": c, "det": d, "sh": sh}

    headers = [
        "Product ID",
        "SKU",
        "Parent ID",
        "Parent SKU",
        "Product Type",
        "Product Name",
        "Product URL",
        "Status",
        "Visibility",
        # Categorization
        "Master Category",
        "Primary Clinical Activity",
        "Secondary Clinical Activity",
        "Product Group",
        "Main Category (L1)",
        "Subcategory (L2)",
        "Leaf Category (L3+)",
        "All Category Paths",
        "All Category Names",
        "Clinical Activities",
        "Medical Use Cases",
        "Tags",
        # Brand
        "Brand ID",
        "Brand Name",
        "Brand Label",
        "Is Inhouse Brand",
        "Is International Brand",
        # Pricing
        "Currency",
        "MRP (Price)",
        "Selling Price",
        "Discount %",
        "Discount Label",
        "Price Excl Tax",
        "Tax %",
        "Tax Amount",
        "Tier Prices (Bulk)",
        "Is Price Request",
        "Institute Applicable",
        "Institute Price",
        "Institute MOQ",
        "Institute Tier Prices",
        "Dealer Applicable",
        "Dealer Tier Prices",
        "Waldent Applicable",
        "Waldent Tier Prices",
        "Custom Fee",
        "Handling Charges",
        "Reward Points",
        # Inventory & Fulfillment
        "Is In Stock",
        "Available Qty",
        "Back Orders",
        "Is Salable",
        "Min Sale Qty",
        "Max Sale Qty",
        "Dispatch Days",
        "Express Delivery",
        "Is COD",
        "Is Demo",
        "Returnable Days",
        "Warranty Duration",
        "Expiry Date",
        "Weight (g)",
        "Tax Class ID",
        "WH_BLR",
        "WH_BOM",
        "WH_CWH",
        "WH_DWH",
        "WH_DWK",
        "WH_FNG",
        "WH_GAU",
        "WH_KOL",
        # Ratings
        "Average Rating",
        "Rating Summary",
        "Rating Count",
        "Review Summaries",
        # Content & Specifications
        "Short Description",
        "Description",
        "Features",
        "Key Specifications",
        "Packaging",
        "Directions to Use",
        "Warranty Info",
        "Manufacturer & Origin Info",
        "Other Specifications",
        # Media & SEO
        "Primary Image URL",
        "All Image URLs",
        "Video URLs",
        "Meta Title",
        "Meta Description",
        "Meta Keywords",
        "Child SKUs",
    ]

    product_rows: list[list[Any]] = []
    cat_product_counts: Counter[int] = Counter()
    brand_product_counts: Counter[str] = Counter()
    master_cat_stats: dict[str, dict[str, Any]] = defaultdict(lambda: {"count": 0, "in_stock": 0, "prices": []})
    clinical_stats: dict[str, dict[str, Any]] = defaultdict(lambda: {"count": 0, "in_stock": 0, "prices": []})
    l1_stats: dict[str, dict[str, Any]] = defaultdict(lambda: {"count": 0, "in_stock": 0, "prices": []})

    merged_out = DATA_DIR / "all_products_merged.jsonl"
    with merged_out.open("w", encoding="utf-8") as mf:
        for pid in all_pids:
            c = core_map.get(pid) or {}
            d = details_map.get(pid) or {}
            sh = search_map.get(pid) or {}
            attr_list = (attrs_map.get(pid) or {}).get("attributes") or []

            raw_parent = c.get("parent_id") or d.get("parent_id")
            parent_id = int(raw_parent) if raw_parent and str(raw_parent).isdigit() and int(raw_parent) != pid else None
            p_info = parent_lookup.get(parent_id, {}) if parent_id else {}
            p_core = p_info.get("core") or {}
            p_sh = p_info.get("sh") or {}

            sku = c.get("sku") or d.get("sku") or sh.get("sku") or ""
            parent_sku = d.get("parent_sku") or p_core.get("sku") or ""
            ptype = c.get("type") or d.get("type") or sh.get("type_id") or ""
            name = c.get("name") or d.get("name") or sh.get("name") or ""
            c_attrs = c.get("attributes") if isinstance(c.get("attributes"), dict) else {}
            url_key = c_attrs.get("url_key") or d.get("url_key") or sh.get("url_key") or ""
            url_key_clean = url_key.lstrip("/")
            if url_key_clean and not url_key_clean.endswith(".html"):
                url_key_clean += ".html"
            full_url = f"https://www.dentalkart.com/{url_key_clean}" if url_key_clean else ""

            status = c.get("status") if c.get("status") is not None else sh.get("status")
            visibility = c.get("visibility") if c.get("visibility") is not None else sh.get("visibility")

            # Taxonomy
            tax = c.get("taxonomy") or p_core.get("taxonomy") or {}
            master_cat = (tax.get("master_category") or {}).get("name") or sh.get("master_category") or p_sh.get("master_category") or ""
            prim_clin = (tax.get("primary_clinical_activity") or {}).get("name") or sh.get("primary_clinical_activity") or p_sh.get("primary_clinical_activity") or ""
            sec_clin = (tax.get("secondary_clinical_activity") or {}).get("name") or sh.get("secondary_clinical_activity") or p_sh.get("secondary_clinical_activity") or ""
            prod_grp = (tax.get("product_group") or {}).get("name") or sh.get("product_group") or p_sh.get("product_group") or ""

            # Categories
            cat_objs = c.get("categories") or p_core.get("categories") or []
            for co in cat_objs:
                if isinstance(co, dict) and co.get("id") is not None:
                    cat_product_counts[int(co["id"])] += 1
            l1, l2, l3, all_cat_paths, all_cat_names = pick_primary_category(cat_objs, cat_map)
            if not l1 and (sh.get("categories_level0") or sh.get("categories_level0_raw")):
                lv0 = sh.get("categories_level0") or sh.get("categories_level0_raw") or []
                l1 = lv0[0].strip() if lv0 else ""

            clin_acts = sh.get("clinical_activities") or p_sh.get("clinical_activities") or []
            med_uses = sh.get("medical_use_cases") or p_sh.get("medical_use_cases") or []
            tags = c.get("tags") or d.get("tags") or sh.get("tags") or []
            if isinstance(tags, list):
                tags_str = ", ".join(str(t.get("name") if isinstance(t, dict) else t) for t in tags if t)
            else:
                tags_str = str(tags or "")

            # Brand
            b_obj = c.get("brand") or d.get("brand") or {}
            if not isinstance(b_obj, dict):
                b_obj = {}
            brand_id = b_obj.get("id") or d.get("manufacturer")
            brand_name = (b_obj.get("name") or sh.get("manufacturer") or "").strip()
            b_meta = (brand_by_id.get(int(brand_id)) if brand_id and str(brand_id).isdigit() else None) or brand_by_name.get(brand_name.lower(), {})
            if brand_name:
                brand_product_counts[brand_name.lower()] += 1
            brand_label = b_meta.get("additional_label") or sh.get("brand_additional_label") or ""
            is_inhouse = b_meta.get("is_inhouse")
            is_intl = b_meta.get("is_international")

            # Pricing
            pricing = c.get("pricing") or {}
            currency = pricing.get("currency_symbol") or d.get("currency_symbol") or "₹"
            mrp = pricing.get("price") if pricing.get("price") is not None else d.get("price")
            selling_price = pricing.get("selling_price") if pricing.get("selling_price") is not None else d.get("selling_price")
            if selling_price is None:
                selling_price = sh.get("special_price") or sh.get("price_numeric")
            disc = pricing.get("discount") or d.get("discount") or {}
            disc_val = disc.get("value") if isinstance(disc, dict) else sh.get("discount_percentage")
            disc_label = disc.get("label") if isinstance(disc, dict) else ""
            price_excl = pricing.get("price_exclusive_of_tax")
            tax_pct = pricing.get("tax_percentage")
            tax_amt = pricing.get("tax_amount")
            tier_str = format_tier_prices(pricing.get("tier_price") or d.get("tier_prices") or sh.get("tier_prices"))
            is_price_req = pricing.get("is_price_request") if pricing.get("is_price_request") is not None else d.get("is_price_request")
            custom_fee = pricing.get("custom_fee") if pricing.get("custom_fee") is not None else d.get("custom_fee")

            # Inventory & fulfillment
            inv = c.get("inventory") or {}
            is_in_stock = inv.get("is_in_stock") if inv.get("is_in_stock") is not None else (c.get("is_in_stock") if c.get("is_in_stock") is not None else d.get("is_in_stock"))
            avail_qty = inv.get("available_qty") if inv.get("available_qty") is not None else (d.get("available_qty") if d.get("available_qty") is not None else sh.get("available_qty"))
            back_orders = inv.get("back_orders") if inv.get("back_orders") is not None else d.get("back_orders")
            is_salable = d.get("is_salable")
            min_qty = inv.get("min_sale_qty") or d.get("min_sale_qty") or sh.get("min_sale_qty")
            max_qty = inv.get("max_sale_qty") or d.get("max_sale_qty") or sh.get("max_sale_qty")
            dispatch_days = c_attrs.get("dispatch_days")
            express_del = c_attrs.get("express_delivery")
            is_cod = c_attrs.get("is_cod") if c_attrs.get("is_cod") is not None else d.get("is_cod")
            is_demo = c_attrs.get("is_demo") if c_attrs.get("is_demo") is not None else d.get("is_demo")
            ret_days = c_attrs.get("returnable_days") if c_attrs.get("returnable_days") is not None else d.get("returnable_days")
            warranty_dur = c_attrs.get("warranty_duration") if c_attrs.get("warranty_duration") is not None else d.get("warranty_duration")
            reward_pts = c_attrs.get("reward_points") if c_attrs.get("reward_points") is not None else d.get("reward_points")
            handling_chg = c_attrs.get("handling_charges")
            exp_obj = c_attrs.get("expiry_date") or {}
            expiry_str = exp_obj.get("label") or exp_obj.get("value") or "" if isinstance(exp_obj, dict) else str(exp_obj or "")

            # Attribute metadata (HTML -> clean text)
            attr_by_code: dict[str, str] = {}
            other_specs: list[str] = []
            for a in attr_list:
                code = (a.get("attribute_code") or "").strip().lower()
                label = (a.get("attribute_label") or code).strip()
                txt = html_to_text(a.get("attribute_value"))
                if not txt:
                    continue
                attr_by_code[code] = txt
                if code not in ("description", "features", "key_specifications", "packaging", "directions_to_use", "direction_to_use", "htext", "warranty", "other_info", "short_description"):
                    other_specs.append(f"[{label}]\n{txt}")

            short_desc = html_to_text(c_attrs.get("short_description") or d.get("short_description") or sh.get("short_description") or attr_by_code.get("short_description"))
            desc_txt = attr_by_code.get("description", "")
            features_txt = attr_by_code.get("features") or html_to_text(sh.get("features"))
            specs_txt = attr_by_code.get("key_specifications", "")
            packaging_txt = attr_by_code.get("packaging") or html_to_text(sh.get("packaging_contents"))
            directions_txt = attr_by_code.get("directions_to_use") or attr_by_code.get("direction_to_use") or attr_by_code.get("htext") or ""
            warranty_txt = attr_by_code.get("warranty", "")
            origin_txt = attr_by_code.get("other_info", "")
            other_specs_txt = "\n\n".join(other_specs)

            # Media
            images: list[str] = []
            videos: list[str] = []
            primary_img = full_media_url(c_attrs.get("image_url") or (d.get("media") or {}).get("web_image"))
            if primary_img:
                images.append(primary_img)
            for m in (c.get("media") or []) if isinstance(c.get("media"), list) else (d.get("carousel_gallery") or []):
                if isinstance(m, dict):
                    mtype = m.get("media_type") or ""
                    f_url = full_media_url(m.get("file"))
                    if "video" in mtype:
                        vc = m.get("video_content") or {}
                        vurl = vc.get("video_url") if isinstance(vc, dict) else ""
                        if vurl and vurl not in videos:
                            videos.append(vurl)
                    elif f_url and f_url not in images:
                        images.append(f_url)

            child_skus = ", ".join(str(x) for x in (d.get("child_products") or []) if x)

            # Stats
            for bucket_map, key in [
                (master_cat_stats, master_cat or "(Uncategorized)"),
                (clinical_stats, prim_clin or "(Uncategorized)"),
                (l1_stats, l1 or "(Uncategorized)"),
            ]:
                bucket_map[key]["count"] += 1
                if is_in_stock:
                    bucket_map[key]["in_stock"] += 1
                if isinstance(selling_price, (int, float)) and selling_price > 0:
                    bucket_map[key]["prices"].append(float(selling_price))

            row = [
                pid,
                clean_str(sku),
                parent_id or "",
                clean_str(parent_sku),
                clean_str(ptype),
                clean_str(name),
                clean_str(full_url),
                status if status is not None else "",
                visibility if visibility is not None else "",
                clean_str(master_cat),
                clean_str(prim_clin),
                clean_str(sec_clin),
                clean_str(prod_grp),
                clean_str(l1),
                clean_str(l2),
                clean_str(l3),
                clean_str(" | ".join(all_cat_paths)),
                clean_str(", ".join(all_cat_names)),
                clean_str(", ".join(str(x) for x in clin_acts)),
                clean_str(", ".join(str(x) for x in med_uses)),
                clean_str(tags_str),
                brand_id if brand_id is not None else "",
                clean_str(brand_name),
                clean_str(brand_label),
                is_inhouse if is_inhouse is not None else "",
                is_intl if is_intl is not None else "",
                clean_str(currency),
                mrp if mrp is not None else "",
                selling_price if selling_price is not None else "",
                disc_val if disc_val is not None else "",
                clean_str(disc_label),
                price_excl if price_excl is not None else "",
                tax_pct if tax_pct is not None else "",
                tax_amt if tax_amt is not None else "",
                clean_str(tier_str),
                bool(is_price_req) if is_price_req is not None else "",
                sh.get("institute_applicable") if "institute_applicable" in sh else "",
                sh.get("institute_price") if sh.get("institute_price") is not None else "",
                sh.get("institute_moq") if sh.get("institute_moq") is not None else "",
                clean_str(format_tier_prices(sh.get("institute_tier_prices"))),
                sh.get("dealer_applicable") if "dealer_applicable" in sh else "",
                clean_str(format_tier_prices(sh.get("dealer_tier_prices"))),
                sh.get("waldent_applicable") if "waldent_applicable" in sh else "",
                clean_str(format_tier_prices(sh.get("waldent_tier_prices"))),
                custom_fee if custom_fee is not None else "",
                handling_chg if handling_chg is not None else "",
                reward_pts if reward_pts is not None else "",
                bool(is_in_stock) if is_in_stock is not None else "",
                avail_qty if avail_qty is not None else "",
                bool(back_orders) if back_orders is not None else "",
                bool(is_salable) if is_salable is not None else "",
                min_qty if min_qty is not None else "",
                max_qty if max_qty is not None else "",
                dispatch_days if dispatch_days is not None else "",
                bool(express_del) if express_del is not None else "",
                is_cod if is_cod is not None else "",
                bool(is_demo) if is_demo is not None else "",
                ret_days if ret_days is not None else "",
                warranty_dur if warranty_dur is not None else "",
                clean_str(expiry_str),
                c.get("weight") if c.get("weight") is not None else "",
                c.get("tax_class_id") if c.get("tax_class_id") is not None else "",
                sh.get("wh_BLR", ""),
                sh.get("wh_BOM", ""),
                sh.get("wh_CWH", ""),
                sh.get("wh_DWH", ""),
                sh.get("wh_DWK", ""),
                sh.get("wh_FNG", ""),
                sh.get("wh_GAU", ""),
                sh.get("wh_KOL", ""),
                d.get("average_rating") if d.get("average_rating") is not None else "",
                sh.get("rating_summary") if sh.get("rating_summary") is not None else "",
                d.get("rating_count") if d.get("rating_count") is not None else sh.get("rating_count", ""),
                clean_str(json.dumps(sh.get("review_summaries"), ensure_ascii=False) if sh.get("review_summaries") else ""),
                short_desc,
                desc_txt,
                features_txt,
                specs_txt,
                packaging_txt,
                directions_txt,
                warranty_txt,
                origin_txt,
                clean_str(other_specs_txt),
                clean_str(primary_img),
                clean_str(" | ".join(images)),
                clean_str(" | ".join(videos)),
                clean_str(d.get("meta_title")),
                clean_str(d.get("meta_description")),
                clean_str(d.get("meta_keyword")),
                clean_str(child_skus),
            ]
            product_rows.append(row)
            mf.write(json.dumps(dict(zip(headers, row)), ensure_ascii=False) + "\n")

    print(f"Prepared {len(product_rows)} rows in {time.time()-t0:.1f}s. Writing Excel workbook...")

    wb = openpyxl.Workbook(write_only=True)
    header_fill = PatternFill(start_color="0F4C81", end_color="0F4C81", fill_type="solid")
    header_font = Font(bold=True, color="FFFFFF", size=11)
    bold_font = Font(bold=True, size=11)

    def make_header_cells(ws, cols: list[str]):
        cells = []
        for col_name in cols:
            cell = openpyxl.cell.WriteOnlyCell(ws, value=col_name)
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
            cells.append(cell)
        return cells

    # 1. Summary sheet
    ws_sum = wb.create_sheet("Summary")
    ws_sum.column_dimensions["A"].width = 36
    ws_sum.column_dimensions["B"].width = 16
    ws_sum.column_dimensions["C"].width = 16
    ws_sum.column_dimensions["D"].width = 18
    ws_sum.column_dimensions["E"].width = 18
    ws_sum.column_dimensions["F"].width = 18

    total_in_stock = sum(1 for r in product_rows if r[47] is True)
    ws_sum.append(["Dentalkart Product Library Summary"])
    ws_sum.append(["Total Products & Variants", len(product_rows)])
    ws_sum.append(["In-Stock Products", total_in_stock])
    ws_sum.append(["Total Categories in Tree", len(tree_rows)])
    ws_sum.append(["Total Brands in Directory", len(brand_rows)])
    ws_sum.append([])

    def write_breakdown(title: str, stats: dict[str, dict[str, Any]]):
        ws_sum.append([title])
        ws_sum.append(make_header_cells(ws_sum, ["Category", "Product Count", "In Stock", "Avg Selling Price (₹)", "Min Price (₹)", "Max Price (₹)"]))
        for k, v in sorted(stats.items(), key=lambda kv: -kv[1]["count"]):
            prices = v["prices"]
            avg_p = round(sum(prices) / len(prices), 2) if prices else ""
            min_p = round(min(prices), 2) if prices else ""
            max_p = round(max(prices), 2) if prices else ""
            ws_sum.append([clean_str(k), v["count"], v["in_stock"], avg_p, min_p, max_p])
        ws_sum.append([])

    write_breakdown("Breakdown by Master Category", master_cat_stats)
    write_breakdown("Breakdown by Primary Clinical Activity", clinical_stats)
    write_breakdown("Breakdown by Main Store Category (L1)", l1_stats)

    # 2. All_Products sheet
    ws_prod = wb.create_sheet("All_Products")
    ws_prod.freeze_panes = "A2"
    for idx, col in enumerate(headers, 1):
        col_letter = get_column_letter(idx)
        if col in ("Product Name", "All Category Paths", "Short Description", "Description", "Features", "Key Specifications", "Packaging", "Directions to Use", "Warranty Info", "Manufacturer & Origin Info", "Other Specifications"):
            ws_prod.column_dimensions[col_letter].width = 40
        elif "URL" in col or "Meta" in col:
            ws_prod.column_dimensions[col_letter].width = 32
        else:
            ws_prod.column_dimensions[col_letter].width = 18
    ws_prod.append(make_header_cells(ws_prod, headers))
    for r in product_rows:
        ws_prod.append(r)

    # 3. Categories sheet
    ws_cat = wb.create_sheet("Categories")
    ws_cat.freeze_panes = "A2"
    cat_headers = ["Category ID", "Level", "Category Name", "Parent Category", "Full Category Path", "Storefront Type", "Catalog Product Count", "Subcategories Count", "Position", "Category URL"]
    for idx in range(1, len(cat_headers) + 1):
        ws_cat.column_dimensions[get_column_letter(idx)].width = 32 if idx in (3, 5, 10) else 18
    ws_cat.append(make_header_cells(ws_cat, cat_headers))
    for cinfo in tree_rows:
        ws_cat.append([
            cinfo["id"],
            cinfo["level"],
            clean_str(cinfo["name"]),
            clean_str(cinfo["parent_name"]),
            clean_str(cinfo["full_path"]),
            "Brand / Promo Bucket" if cinfo["is_secondary"] else "Primary Catalog Category",
            cat_product_counts.get(cinfo["id"], 0),
            cinfo["children_count"],
            cinfo["position"] if cinfo["position"] is not None else "",
            clean_str(cinfo["url"]),
        ])

    # 4. Brands sheet
    ws_brand = wb.create_sheet("Brands")
    ws_brand.freeze_panes = "A2"
    brand_headers = ["Brand ID", "Brand Name", "Label", "Catalog Product Count", "Is Active", "Is Inhouse", "Is International", "Is Top", "Is Featured", "Logo URL"]
    for idx in range(1, len(brand_headers) + 1):
        ws_brand.column_dimensions[get_column_letter(idx)].width = 30 if idx in (2, 10) else 16
    ws_brand.append(make_header_cells(ws_brand, brand_headers))
    for b in sorted(brand_rows, key=lambda x: (x.get("brand_name") or "").lower()):
        bname = (b.get("brand_name") or "").strip()
        ws_brand.append([
            b.get("brand_id") or b.get("id") or "",
            clean_str(bname),
            clean_str(b.get("additional_label")),
            brand_product_counts.get(bname.lower(), 0),
            b.get("is_active", ""),
            b.get("is_inhouse", ""),
            b.get("is_international", ""),
            b.get("is_top", ""),
            b.get("is_featured", ""),
            clean_str(b.get("logo")),
        ])

    try:
        wb.save(OUTPUT_XLSX)
        print(f"Saved Excel workbook: {OUTPUT_XLSX} in {time.time()-t0:.1f}s")
    except PermissionError:
        alt_path = BASE_DIR / "dentalkart_catalog_v2.xlsx"
        wb.save(alt_path)
        print(f"{OUTPUT_XLSX.name} is open/locked; saved updated workbook to: {alt_path} in {time.time()-t0:.1f}s")


if __name__ == "__main__":
    main()
