# Dental Procurement & Pan-India B2B Directory ERP — Deployment Guide

Embedded dataset pre-bundled in `erp/seed/seed_bundle.json.gz` (zero external database required):
- **16,820** Dental Products (**1,500** tagged Anchor Fast-Moving SKUs)
- **378** Brands & **154** Pan-India Suppliers/OEMs (**78** mapped brand agreements)
- **9,045** Dental Clinics & Chains across **822** cities and **35** States/UTs
- **341 / 341** DCI-Recognized & Apex Dental Colleges (`BDS` / `MDS`) + **27** National/State Dental Councils

---

## Option A: Render Free Web Service ($0/mo, Zero External DB)
Both the root `Dockerfile` and `render.yaml` build cleanly on Render Free with SQLite pre-seeded right inside the container image:

1. Push this repository to GitHub (`https://github.com/Chhotu2440/dental-erp.git`).
2. Go to [https://dashboard.render.com](https://dashboard.render.com) → click **New +** → **Blueprint** (select `Chhotu2440/dental-erp`) *or* **New +** → **Web Service** → choose **Docker** runtime on **Free** tier.
3. Under **Environment Variables**, set:
   - `ERP_USER` = `admin`
   - `ERP_PASS` = `<your chosen login password>` (defaults to `dental2026` if left unset)
4. *(Optional for persisting edits across Free-tier container sleeps)* Create one private GitHub Gist (`dental_erp_snapshot.json` with `{}`), and set `GITHUB_TOKEN` (classic `gist` scope) + `GITHUB_GIST_ID` in Render Environment Variables. Every edit/quote/PO auto-syncs to your Gist and auto-restores on boot.
5. Click **Apply / Deploy** — the image pre-builds `storage/dental_erp.db` during Docker build and serves your live ERP on HTTPS!

---

## Option B: Hostinger Shared Web Hosting (Persistent Disk, $0 Extra Cost)
Hostinger Shared Hosting natively runs **PHP 8.2+ & PDO SQLite** with permanent disk storage.

1. Upload the contents of `erp/` into `public_html/erp/` (or your subdomain root).
2. Ensure `erp/storage/` is writable (`755`). `.htaccess` blocks direct HTTP access to `storage/`, `seed/`, `lib/`, and `views/`.
3. Optional custom login in `erp/.htaccess`:
   ```apache
   SetEnv ERP_USER admin
   SetEnv ERP_PASS YourStrongPassword!
   ```
4. Visit your URL — `get_db()` automatically initializes `storage/dental_erp.db` from `seed/seed_bundle.json.gz` on first request.

---

## Option C: Run Locally on Windows
```powershell
cd c:\chhotu\dental\erp
C:\xampp\php\php.exe -S 127.0.0.1:8080
```
Open `http://127.0.0.1:8080` and sign in with `admin` / `dental2026`.
