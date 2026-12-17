# Mediverse — Full-Stack B2B & Clinical Dental E-Commerce + Enterprise ERP

## Architecture
- **Frontend:** React 18 + Vite + Tailwind CSS v3 + React Router (`mediverse/client`)
- **Backend:** Node.js + Express + `mysql2` (`mediverse/server`)
- **Database:** Local MySQL / MariaDB (`mediverse` DB, `root` user)

## Quick Start (Local Windows / XAMPP)
```powershell
# 1. Start XAMPP MySQL + build React + launch Unified App on http://localhost:4000
.\start_mediverse.ps1
```

## Fresh Setup / Re-Seed
```powershell
cd server
npm install
node src/seed.js
npm run migrate

cd ../client
npm install
npm run build
```

## Key URLs
- **Storefront & Multi-Select Shop:** `http://localhost:4000/` · `http://localhost:4000/shop`
- **Student Kits & Clinic Setup:** `http://localhost:4000/student-kits`
- **Buyer Profile, Orders, Rewards & Invoices:** `http://localhost:4000/account`
- **Order Tracking & Printable Tax Invoice:** `http://localhost:4000/track-order`
- **Admin & Staff ERP Portal:** `http://localhost:4000/admin/login`
- **SEO & GEO:** `/robots.txt`, `/sitemap.xml`, `/llms.txt`
