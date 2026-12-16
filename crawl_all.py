import asyncio
import json
import re
import time
from pathlib import Path
from typing import Any

import aiohttp

from discover_catalog import (
    API_BASE,
    BASE_DIR,
    COMMON_HEADERS,
    DATA_DIR,
    fetch_json,
    fetch_text,
    load_env,
    login,
    normalize_url_key,
)


def load_jsonl_map(path: Path, key_field: str) -> dict[int, dict]:
    """Load existing JSONL records keyed by integer field for resume support."""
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


def extract_product_id_from_rsc(rsc_text: str) -> int | None:
    """Extract product_id from Next.js RSC payload."""
    for pat in (
        r'"productId":(\d+)',
        r'"product_id":(\d+)',
        r'\\"id\\":\\"(\d+)\\",\\"type\\":\\"p\\"',
    ):
        m = re.search(pat, rsc_text)
        if m:
            return int(m.group(1))
    return None


async def resolve_missing_sitemaps(
    session: aiohttp.ClientSession,
    missing_urls: list[str],
    out_path: Path,
) -> dict[str, int]:
    """Fetch RSC payloads for sitemap URLs not yet resolved to product_id."""
    resolved: dict[str, int] = {}
    if out_path.exists():
        with out_path.open("r", encoding="utf-8") as f:
            for line in f:
                if line.strip():
                    rec = json.loads(line)
                    resolved[rec["url"]] = int(rec["product_id"]) if rec.get("product_id") else 0

    todo = [u for u in missing_urls if u not in resolved]
    if not todo:
        print(f"All {len(missing_urls)} missing sitemap URLs already resolved.")
        return {u: pid for u, pid in resolved.items() if pid}

    print(f"Resolving {len(todo)} remaining sitemap URLs via RSC...")
    sem = asyncio.Semaphore(20)
    rsc_headers = {"User-Agent": COMMON_HEADERS["User-Agent"], "RSC": "1"}

    async def one(u: str) -> tuple[str, int | None, int]:
        st, txt = await fetch_text(session, sem, u, rsc_headers)
        if st == 200:
            return u, extract_product_id_from_rsc(txt), st
        return u, None, st

    with out_path.open("a", encoding="utf-8") as f:
        for i in range(0, len(todo), 100):
            chunk = todo[i : i + 100]
            res = await asyncio.gather(*[one(u) for u in chunk])
            ok = 0
            for u, pid, st in res:
                resolved[u] = pid or 0
                f.write(json.dumps({"url": u, "product_id": pid, "status": st}) + "\n")
                if pid:
                    ok += 1
            f.flush()
            print(f"  Sitemap resolve progress: {min(i+100, len(todo))}/{len(todo)} (found {ok}/{len(chunk)})")

    return {u: pid for u, pid in resolved.items() if pid}


async def main() -> None:
    t0 = time.time()
    env = load_env(BASE_DIR / ".env")
    conn = aiohttp.TCPConnector(limit=40, ttl_dns_cache=300)

    async with aiohttp.ClientSession(connector=conn) as session:
        token = await login(session, env.get("PHONE", ""), env.get("PASS", ""))
        headers = dict(COMMON_HEADERS)
        if token:
            headers["Authorization"] = f"Bearer {token}"

        # Load discovery outputs
        search_hits = json.loads((DATA_DIR / "search_hits.json").read_text(encoding="utf-8"))
        batch_search = json.loads((DATA_DIR / "batch_products_from_search.json").read_text(encoding="utf-8"))
        children_map: dict[str, list[dict]] = json.loads((DATA_DIR / "children_from_parents.json").read_text(encoding="utf-8"))
        missing_urls: list[str] = json.loads((DATA_DIR / "missing_sitemap_urls.json").read_text(encoding="utf-8"))

        # 1. Resolve remaining sitemap URLs
        resolved_sm = await resolve_missing_sitemaps(session, missing_urls, DATA_DIR / "sitemap_resolved.jsonl")

        # Build complete product_id set + seed core objects from children_map
        core_path = DATA_DIR / "products_core.jsonl"
        core_map = load_jsonl_map(core_path, "product_id")

        # Seed child products we already got in full from /children
        new_seeded = 0
        parent_of_child: dict[int, int] = {}
        for parent_id_str, ch_list in children_map.items():
            parent_id = int(parent_id_str)
            for ch in ch_list:
                if isinstance(ch, dict) and ch.get("product_id"):
                    cid = int(ch["product_id"])
                    parent_of_child[cid] = parent_id
                    if cid not in core_map:
                        ch_copy = dict(ch)
                        ch_copy.setdefault("parent_id", parent_id)
                        core_map[cid] = ch_copy
                        new_seeded += 1

        if new_seeded:
            with core_path.open("a", encoding="utf-8") as f:
                for cid, parent_id in parent_of_child.items():
                    if cid in core_map:
                        # Only append newly seeded ones? Better: rewrite cleanly once
                        pass
            # Rewrite core_path cleanly with all seeded items
            with core_path.open("w", encoding="utf-8") as f:
                for obj in core_map.values():
                    f.write(json.dumps(obj, ensure_ascii=False) + "\n")
            print(f"Seeded {new_seeded} child products into products_core.jsonl")

        all_ids: set[int] = set(int(h["id"]) for h in search_hits if h.get("id"))
        all_ids |= set(int(p["product_id"]) for p in batch_search if p.get("product_id"))
        all_ids |= set(parent_of_child.keys())
        all_ids |= set(resolved_sm.values())
        all_ids_sorted = sorted(all_ids)
        print(f"Total unique product IDs discovered across entire site: {len(all_ids_sorted)}")

        sem = asyncio.Semaphore(25)

        # 2. Fetch /products/{id}/ for IDs missing from core_map
        todo_core = [pid for pid in all_ids_sorted if pid not in core_map]
        print(f"Fetching /products/{{id}}/ for {len(todo_core)} products (already have {len(core_map)})...")
        if todo_core:
            with core_path.open("a", encoding="utf-8") as f:
                for i in range(0, len(todo_core), 250):
                    chunk = todo_core[i : i + 250]
                    res = await asyncio.gather(*[
                        fetch_json(session, sem, "GET", f"{API_BASE}/node_svlss/api/v1/products/{pid}/", headers)
                        for pid in chunk
                    ])
                    extra_parent_ids: list[int] = []
                    for pid, (st, data) in zip(chunk, res):
                        if st == 200 and isinstance(data, dict) and data.get("product_id"):
                            core_map[pid] = data
                            f.write(json.dumps(data, ensure_ascii=False) + "\n")
                            if data.get("type") in ("grouped", "configurable"):
                                extra_parent_ids.append(pid)
                    f.flush()
                    # Check if any newly discovered sitemap product was a grouped parent with unseen children
                    if extra_parent_ids:
                        ch_res = await asyncio.gather(*[
                            fetch_json(session, sem, "GET", f"{API_BASE}/node_svlss/api/v1/products/{pid}/children", headers)
                            for pid in extra_parent_ids
                        ])
                        for ppid, (cst, cdata) in zip(extra_parent_ids, ch_res):
                            if cst == 200 and isinstance(cdata, dict):
                                for ch in cdata.get("child_products") or []:
                                    if isinstance(ch, dict) and ch.get("product_id"):
                                        cid = int(ch["product_id"])
                                        if cid not in core_map:
                                            ch_copy = dict(ch)
                                            ch_copy.setdefault("parent_id", ppid)
                                            core_map[cid] = ch_copy
                                            all_ids.add(cid)
                                            f.write(json.dumps(ch_copy, ensure_ascii=False) + "\n")
                        f.flush()
                    print(f"  Core progress: {min(i+250, len(todo_core))}/{len(todo_core)} ({time.time()-t0:.1f}s)")

        all_ids_sorted = sorted(all_ids)
        print(f"Final unique product IDs (including any extra children): {len(all_ids_sorted)}")

        # 3. Fetch POST /products/details in batches of 100 for all IDs not in batch_search
        details_path = DATA_DIR / "products_details_batch.jsonl"
        details_map = load_jsonl_map(details_path, "product_id")
        for p in batch_search:
            pid = int(p["product_id"])
            if pid not in details_map:
                details_map[pid] = p
        if not details_path.exists() and details_map:
            with details_path.open("w", encoding="utf-8") as f:
                for p in details_map.values():
                    f.write(json.dumps(p, ensure_ascii=False) + "\n")

        todo_det = [pid for pid in all_ids_sorted if pid not in details_map]
        print(f"Fetching batch /products/details for {len(todo_det)} products...")
        if todo_det:
            det_batches = [todo_det[i : i + 100] for i in range(0, len(todo_det), 100)]
            with details_path.open("a", encoding="utf-8") as f:
                for idx in range(0, len(det_batches), 20):
                    sub_batches = det_batches[idx : idx + 20]
                    res = await asyncio.gather(*[
                        fetch_json(session, sem, "POST", f"{API_BASE}/node_svlss/api/v1/products/details", headers, {"product_ids": b})
                        for b in sub_batches
                    ])
                    for st, data in res:
                        if st == 200 and isinstance(data, dict):
                            for p in data.get("products", []):
                                pid = int(p["product_id"])
                                details_map[pid] = p
                                f.write(json.dumps(p, ensure_ascii=False) + "\n")
                    f.flush()
                    print(f"  Batch details progress: {min(idx+20, len(det_batches))}/{len(det_batches)} batches ({time.time()-t0:.1f}s)")

        # 4. Fetch /products/{id}/attribute-meta-data for all products
        attrs_path = DATA_DIR / "products_attrs.jsonl"
        attrs_map = load_jsonl_map(attrs_path, "product_id")
        todo_attrs = [pid for pid in all_ids_sorted if pid not in attrs_map]
        print(f"Fetching attribute-meta-data for {len(todo_attrs)} products (already have {len(attrs_map)})...")
        if todo_attrs:
            with attrs_path.open("a", encoding="utf-8") as f:
                for i in range(0, len(todo_attrs), 300):
                    chunk = todo_attrs[i : i + 300]
                    res = await asyncio.gather(*[
                        fetch_json(session, sem, "GET", f"{API_BASE}/node_svlss/api/v1/products/{pid}/attribute-meta-data", headers)
                        for pid in chunk
                    ])
                    for pid, (st, data) in zip(chunk, res):
                        if st == 200 and isinstance(data, dict):
                            rec = {"product_id": pid, "attributes": data.get("attributes") or []}
                            attrs_map[pid] = rec
                            f.write(json.dumps(rec, ensure_ascii=False) + "\n")
                    f.flush()
                    print(f"  Attrs progress: {min(i+300, len(todo_attrs))}/{len(todo_attrs)} ({time.time()-t0:.1f}s)")

        print(f"DONE! Total elapsed: {time.time()-t0:.1f}s | core={len(core_map)} | details={len(details_map)} | attrs={len(attrs_map)}")


if __name__ == "__main__":
    asyncio.run(main())
