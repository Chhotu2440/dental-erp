# Small Dental Dealer & Procurement ERP — Technical Research & Implementation Plan (Render, Zero External DB)

## 1. Research Findings: Running on Render **Without** an External Database

Before writing code, we verified Render's hosting architecture and disk rules so your dealer quotes and price catalogues are **never wiped**:

### 1.1 The Critical Render Constraint
- **Render Free Web Service ($0/mo):**
  - Uses an **ephemeral filesystem**. Every deploy, restart, or 15-minute inactivity spin-down destroys any local SQLite or JSON file written at runtime.
  - Persistent Disks **cannot** be attached to Free web services.
- **Render Paid Starter + Persistent Disk (Recommended — ~$7.50–$9.50/mo, Zero External DB Server):**
  - **Hobby Workspace:** `$0/mo`
  - **Starter Web Service (`0.5 CPU / 512 MB RAM`):** `$7.00/mo` (always-on, no cold starts)
  - **Persistent Disk (`2 GB @ $0.25/GB/mo`):** `$0.50/mo` mounted at `/data`
  - **Result:** Embedded **SQLite** (`/data/dental_erp.db`) lives directly inside the app container's persistent disk — **zero external DB server** (no Postgres/MySQL/Supabase needed), full ACID persistence across redeploys and restarts.
  - **Concurrency Caveat:** Persistent Disks limit the service to **1 instance** (no horizontal multi-container scaling) and cause a brief few-second swap during redeploys—completely fine for an internal procurement/dealer ERP (5–25 team users).

### 1.2 Zero-Loss Safety Net (Works on Both Starter Disk & Free Tier Testing)
Even with Persistent Disk, we should build two safeguards directly into the ERP:
1. **SQLite WAL Mode + Single Worker:** Run `uvicorn app.main:app --workers 1` with `PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA busy_timeout=5000;` so concurrent browser requests never hit `database is locked`.
2. **1-Click Backup & Restore + Optional GitHub Snapshot Sync:**
   - Download full `.db` binary or `.xlsx` multi-sheet backup anytime from the UI.
   - Upload a backup `.db` / `.xlsx` to restore in 1 click.
   - *(Optional if you ever test on Render Free tier)*: Configure a `GITHUB_TOKEN` + `BACKUP_GIST_ID` env var so the app auto-restores its snapshot on boot and pushes JSON backups after edits.

---

## 2. Recommended Tech Stack (Lightweight & `512 MB` RAM Friendly)

- **Backend:** Python `3.11+` + **FastAPI** + `sqlite3` (stdlib, zero ORM bloat)
- **Frontend:** Server-rendered **Jinja2 + HTMX + Tailwind CSS** (snappy multi-page + live inline editing, zero React/Node build pipeline, `< 120 MB` total RAM)
- **Excel/CSV Engine:** `openpyxl` (already used for your catalog & trackers — lets your team bulk-upload dealer price lists and export comparison sheets directly)
- **Auth:** Simple built-in session cookie login (`ADMIN_USER` / `ADMIN_PASS` / `TEAM_USERS` via Render Environment Variables)
- **Deployment:** Single `render.yaml` Blueprint + `Dockerfile` or native Python build on Render.

---

## 3. Pre-Seeded Data & Core ERP Modules

When the ERP boots for the first time with an empty `/data/dental_erp.db`, it automatically seeds:
1. **Your `16,820` Benchmark SKUs** (from `all_products_merged.jsonl`) so every dealer quote immediately compares against Dentalkart's **MRP, Selling Price, GST %, Category, and Brand**.
2. **All `363` Library Brands** (tagged `Own Brand OEM Equivalent` vs `MNC` vs `Domestic`).
3. **Verified Delhi NCR & Brand India Dealers** (from `delhi_ncr_dental_dealers_and_brand_sourcing.xlsx`).

### Core Screens & Workflows
1. **Dashboard & Stabilization Progress Tracker:**
   - Live counters: Active Dealers, Brands Covered (`X / 363`), Quoted SKUs (`Y / 16,820`), Avg Margin vs Dentalkart Selling Price, Pending Follow-Ups Today, Phase 0–4 Stabilization Task Progress.
2. **Dealers CRM & Outreach Tracker (`/dealers`):**
   - Filter by City/Hub (`Daryaganj`, `Paiwalan`, `Okhla`, `Karol Bagh`, `Gurugram`, `Noida`, etc.), Brand, and Deal Stage (`Prospected` -> `Contacted` -> `Quote Requested` -> `Negotiating` -> `Active Supplier` -> `Paused`).
   - Quick-add/edit dealer contact person, phone/WhatsApp link (`wa.me/91...`), email, GSTIN, credit days, MOQ terms, and brands carried.
   - **Follow-up & Activity Log:** Log every call/visit, quote status, sample check, and next follow-up date.
3. **Dealer Price Catalogue & Margin Comparator (`/catalogue`):**
   - Link any **Library SKU** (or Brand-level % discount off MRP) to one or more **Dealers**.
   - Track per dealer quote: `Quoted Base Cost (Ex-GST)`, `GST %`, `Inbound Freight/Unit`, `Landed Cost`, `MOQ`, `Validity Date`, `Updated At`.
   - **Auto-Computed Comparison:** Shows `Dentalkart Selling Price`, `Your Target Price`, **`Margin ₹ & %`**, and highlights the **Lowest Landed Cost Dealer (L1)** per SKU!
   - **Bulk Excel/CSV Import & Export:** Upload a dealer's price sheet (`.xlsx`/`.csv`) to update hundreds of SKU quotes in seconds, and log every price change in `price_history`.
4. **Purchase Orders & Progress Tracker (`/orders` & `/roadmap`):**
   - Create simple POs from the best-quoted dealer (`Draft` -> `Sent` -> `Dispatched` -> `Received`), track payment due date based on credit days, and update Phase 0–4 stabilization checklist tasks directly in the UI.
5. **Backup & Settings (`/backup`):**
   - 1-click **Download SQLite DB**, **Download Full Excel Snapshot**, and **Restore from Backup**.

---

## 4. SQLite Schema Overview (7 Clean Tables)

- `products` (`product_id`, `sku`, `name`, `brand_name`, `brand_type`, `l1_category`, `master_category`, `mrp`, `benchmark_selling_price`, `gst_pct`)
- `brands` (`brand_name`, `sku_count`, `brand_label`, `is_inhouse`, `sourcing_strategy`)
- `dealers` (`id`, `name`, `hub_city`, `dealer_type`, `contact_person`, `phone`, `email`, `gstin`, `address`, `brands_handled`, `credit_days`, `deal_stage`, `next_followup_date`, `notes`, `updated_at`)
- `dealer_logs` (`id`, `dealer_id`, `log_type`, `summary`, `outcome`, `followup_date`, `created_by`, `created_at`)
- `dealer_quotes` (`id`, `dealer_id`, `product_id`, `dealer_sku`, `base_cost_ex_gst`, `gst_pct`, `freight_per_unit`, `landed_cost`, `moq`, `target_selling_price`, `est_margin_pct`, `valid_until`, `notes`, `updated_at`)
- `quote_history` (`id`, `quote_id`, `old_cost`, `new_cost`, `changed_by`, `changed_at`)
- `roadmap_tasks` & `purchase_orders` (for live stabilization & PO tracking)

---

## 5. Implementation & Deployment Steps (Once Approved)

1. **Step 1 — Scaffold FastAPI + SQLite ERP (`erp/`):** Build DB schema, WAL-mode connection manager, seed loader from `data/`, and auth middleware.
2. **Step 2 — Build UI & API Routes:** Dashboard, Dealers CRM + call logs, SKU Search + Dealer Price Catalogue + Margin Comparator, Bulk Excel Import/Export, PO & Stabilization Progress Tracker, Backup/Restore.
3. **Step 3 — Local Testing:** Run locally with `uvicorn`, verify seeding (`16,820` SKUs + NCR dealers), test quote updates, bulk Excel import, and backup/restore.
4. **Step 4 — Render Deployment Package:** Add `requirements.txt`, `render.yaml` (Starter + `/data` Persistent Disk), and step-by-step GitHub -> Render deployment instructions.
