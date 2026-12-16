import asyncio
import json
import os
import re
import time
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any

import aiohttp

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(exist_ok=True)

API_BASE = "https://apis.dentalkart.com"
WEB_BASE = "https://www.dentalkart.com"

COMMON_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Origin": "https://www.dentalkart.com",
    "Referer": "https://www.dentalkart.com/",
    "platform": "web",
    "x-environment": "live",
    "x-service": "dentalkart",
}


def load_env(path: Path) -> dict[str, str]:
    """Load key=value pairs from a .env file."""
    env: dict[str, str] = {}
    if not path.exists():
        return env
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            env[k.strip()] = v.strip().strip('"').strip("'")
    return env


async def login(session: aiohttp.ClientSession, phone: str, password: str) -> str | None:
    """Authenticate against Dentalkart customer auth API and return JWT token."""
    if not phone or not password:
        print("No PHONE/PASS in .env; continuing unauthenticated.")
        return None
    auth_type = "email" if "@" in phone else "mobile"
    payload = {
        "action": "login",
        "verification_type": "password",
        "authentication_type": auth_type,
        "recipient": phone,
        "credential": password,
    }
    async with session.post(
        f"{API_BASE}/customer/api/v1/customers/auth/verify",
        json=payload,
        headers=COMMON_HEADERS,
        timeout=aiohttp.ClientTimeout(total=20),
    ) as resp:
        data = await resp.json(content_type=None)
        if resp.status == 200 and data.get("token"):
            print(f"Logged in successfully (customer id={data.get('customer', {}).get('id')}).")
            return data["token"]
        print(f"Login failed (status={resp.status}): {data.get('message')}")
        return None


async def fetch_json(
    session: aiohttp.ClientSession,
    sem: asyncio.Semaphore,
    method: str,
    url: str,
    headers: dict[str, str],
    json_body: Any = None,
    retries: int = 4,
) -> tuple[int, Any]:
    """Fetch JSON with semaphore concurrency control and exponential backoff."""
    for attempt in range(retries):
        try:
            async with sem:
                async with session.request(
                    method,
                    url,
                    headers=headers,
                    json=json_body,
                    timeout=aiohttp.ClientTimeout(total=30),
                ) as resp:
                    text = await resp.text()
                    if resp.status == 200:
                        return 200, json.loads(text)
                    if resp.status in (429, 500, 502, 503, 504):
                        await asyncio.sleep(0.7 * (2 ** attempt))
                        continue
                    return resp.status, text[:300]
        except Exception as e:
            if attempt == retries - 1:
                return -1, str(e)
            await asyncio.sleep(0.7 * (2 ** attempt))
    return -1, "max retries"


async def fetch_text(
    session: aiohttp.ClientSession,
    sem: asyncio.Semaphore,
    url: str,
    headers: dict[str, str],
    retries: int = 4,
) -> tuple[int, str]:
    """Fetch text/RSC payload with retries."""
    for attempt in range(retries):
        try:
            async with sem:
                async with session.get(
                    url,
                    headers=headers,
                    timeout=aiohttp.ClientTimeout(total=30),
                ) as resp:
                    text = await resp.text()
                    if resp.status == 200:
                        return 200, text
                    if resp.status in (429, 500, 502, 503, 504):
                        await asyncio.sleep(0.8 * (2 ** attempt))
                        continue
                    return resp.status, text[:200]
        except Exception as e:
            if attempt == retries - 1:
                return -1, str(e)
            await asyncio.sleep(0.8 * (2 ** attempt))
    return -1, "max retries"


def normalize_url_key(url: str) -> str:
    """Normalize a Dentalkart product URL or url_key to 'p/<slug>'."""
    u = url.strip()
    u = re.sub(r"^https?://[^/]+/", "", u)
    u = u.split("?", 1)[0].split("#", 1)[0].lstrip("/")
    if u.endswith(".html"):
        u = u[:-5]
    if not u.startswith("p/"):
        u = f"p/{u}"
    return u


async def main() -> None:
    t0 = time.time()
    env = load_env(BASE_DIR / ".env")
    conn = aiohttp.TCPConnector(limit=40, ttl_dns_cache=300)
    async with aiohttp.ClientSession(connector=conn) as session:
        token = await login(session, env.get("PHONE", ""), env.get("PASS", ""))
        headers = dict(COMMON_HEADERS)
        if token:
            headers["Authorization"] = f"Bearer {token}"

        sem = asyncio.Semaphore(25)

        # 1. Categories & Brands
        cats_path = DATA_DIR / "categories.json"
        brands_path = DATA_DIR / "brands.json"
        if not cats_path.exists():
            print("Fetching category tree...")
            st_c, cats_data = await fetch_json(session, sem, "GET", f"{API_BASE}/node_svlss/api/v1/categories", headers)
            if st_c == 200:
                cats_path.write_text(json.dumps(cats_data, ensure_ascii=False), encoding="utf-8")
        if not brands_path.exists():
            print("Fetching brands...")
            st_b, brands_data = await fetch_json(session, sem, "GET", f"{API_BASE}/catalog/api/v1/brands", headers)
            if st_b == 200:
                brands_path.write_text(json.dumps(brands_data, ensure_ascii=False), encoding="utf-8")

        # 2. Sitemaps
        sm_path = DATA_DIR / "sitemap_product_urls.json"
        if sm_path.exists():
            sitemap_urls = json.loads(sm_path.read_text(encoding="utf-8"))
        else:
            print("Fetching product sitemaps...")
            ns = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9"}
            sitemap_urls = []
            for i in range(1, 5):
                st, xml_txt = await fetch_text(session, sem, f"{WEB_BASE}/pub/sitemap-1-{i}.xml", {"User-Agent": COMMON_HEADERS["User-Agent"]})
                if st == 200:
                    root = ET.fromstring(xml_txt.encode("utf-8"))
                    sitemap_urls.extend([el.text.strip() for el in root.findall(".//sm:loc", ns) if el.text])
            sitemap_urls = list(dict.fromkeys(sitemap_urls))
            sm_path.write_text(json.dumps(sitemap_urls, ensure_ascii=False), encoding="utf-8")
        print(f"Unique sitemap product URLs: {len(sitemap_urls)}")

        # 3. Search Index (all pages)
        sh_path = DATA_DIR / "search_hits.json"
        search_hits: dict[int, dict] = {}
        if sh_path.exists():
            for h in json.loads(sh_path.read_text(encoding="utf-8")):
                if h.get("id"):
                    search_hits[int(h["id"])] = h
        else:
            print("Fetching search index pages...")
            st0, first = await fetch_json(session, sem, "GET", f"{API_BASE}/search/api/v1/query/results?page=0&platform=web", headers)
            nb_pages = first.get("hits", {}).get("nbPages", 0)
            print(f"Search nbHits={first.get('hits', {}).get('nbHits')}, nbPages={nb_pages}")
            for h in first.get("hits", {}).get("hits", []):
                if h.get("id"):
                    search_hits[int(h["id"])] = h
            tasks = [
                fetch_json(session, sem, "GET", f"{API_BASE}/search/api/v1/query/results?page={p}&platform=web", headers)
                for p in range(1, nb_pages)
            ]
            for st, data in await asyncio.gather(*tasks):
                if st == 200 and isinstance(data, dict):
                    for h in data.get("hits", {}).get("hits", []):
                        if h.get("id"):
                            search_hits[int(h["id"])] = h
            sh_path.write_text(json.dumps(list(search_hits.values()), ensure_ascii=False), encoding="utf-8")
        print(f"Search unique product IDs: {len(search_hits)}")

        # 4. Batch details on search IDs
        all_ids = sorted(search_hits.keys())
        batches = [all_ids[i : i + 100] for i in range(0, len(all_ids), 100)]
        batch_res = await asyncio.gather(*[
            fetch_json(session, sem, "POST", f"{API_BASE}/node_svlss/api/v1/products/details", headers, {"product_ids": b})
            for b in batches
        ])
        known_url_keys: dict[str, int] = {}
        for pid, h in search_hits.items():
            if h.get("url_key"):
                known_url_keys[normalize_url_key(h["url_key"])] = pid

        batch_products: dict[int, dict] = {}
        parent_ids_with_children: list[int] = []
        for st, data in batch_res:
            if st == 200 and isinstance(data, dict):
                for p in data.get("products", []):
                    pid = int(p["product_id"])
                    batch_products[pid] = p
                    if p.get("url_key"):
                        known_url_keys[normalize_url_key(p["url_key"])] = pid
                    if p.get("child_products") or p.get("type") in ("grouped", "configurable"):
                        parent_ids_with_children.append(pid)

        (DATA_DIR / "batch_products_from_search.json").write_text(
            json.dumps(list(batch_products.values()), ensure_ascii=False), encoding="utf-8"
        )
        print(f"Batch details fetched: {len(batch_products)} | Parents with children: {len(parent_ids_with_children)}")

        # 5. Fetch /children for grouped/configurable parents
        child_res = await asyncio.gather(*[
            fetch_json(session, sem, "GET", f"{API_BASE}/node_svlss/api/v1/products/{pid}/children", headers)
            for pid in parent_ids_with_children
        ])
        children_map: dict[int, list[dict]] = {}
        child_ids: set[int] = set()
        for pid, (st, data) in zip(parent_ids_with_children, child_res):
            if st == 200 and isinstance(data, dict):
                ch_list = data.get("child_products") or []
                children_map[pid] = ch_list
                for ch in ch_list:
                    if isinstance(ch, dict) and ch.get("product_id"):
                        cid = int(ch["product_id"])
                        child_ids.add(cid)
                        uk = ch.get("url_key") or ch.get("attributes", {}).get("url_key")
                        if uk:
                            known_url_keys[normalize_url_key(uk)] = cid

        (DATA_DIR / "children_from_parents.json").write_text(
            json.dumps(children_map, ensure_ascii=False), encoding="utf-8"
        )

        all_known_ids = set(search_hits.keys()) | set(batch_products.keys()) | child_ids
        missing_sitemap = [u for u in sitemap_urls if normalize_url_key(u) not in known_url_keys]
        (DATA_DIR / "missing_sitemap_urls.json").write_text(
            json.dumps(missing_sitemap, ensure_ascii=False), encoding="utf-8"
        )
        summary = {
            "search_ids": len(search_hits),
            "batch_products": len(batch_products),
            "parents_with_children": len(parent_ids_with_children),
            "child_ids": len(child_ids),
            "all_known_ids": len(all_known_ids),
            "known_url_keys": len(known_url_keys),
            "sitemap_total": len(sitemap_urls),
            "missing_sitemap_count": len(missing_sitemap),
            "elapsed_s": round(time.time() - t0, 1),
        }
        (DATA_DIR / "discovery_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
        print("Discovery summary:", json.dumps(summary, indent=2))


if __name__ == "__main__":
    asyncio.run(main())
