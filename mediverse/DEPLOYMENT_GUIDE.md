# Mediverse Production Deployment Guide (VPS / Hostinger / Cloud)

## Option A: Hostinger KVM VPS / Ubuntu Server (PM2 + MySQL + Nginx SSL)
1. Install Node.js 22+, MySQL 8 / MariaDB 10.4+, Nginx, and PM2 (`npm i -g pm2`).
2. Import your full Mediverse database (16,820 SKUs, 154 dealers, 9,386 CRM buyers, staff RBAC):
   ```bash
   mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS mediverse CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
   gunzip -c db/mediverse_backup.sql.gz | mysql -u root -p mediverse
   ```
3. Configure `server/.env` from `server/.env.example`:
   - Set strong `JWT_SECRET`
   - Set `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME=mediverse`
   - Set `SITE_URL=https://yourdomain.com`
4. Install, build frontend, and launch via PM2:
   ```bash
   cd client && npm ci && npm run build
   cd ../server && npm ci --omit=dev
   cd .. && pm2 start ecosystem.config.cjs && pm2 save
   ```
5. Reverse-proxy port `80/443` in Nginx to `http://127.0.0.1:4000` with Certbot SSL (`certbot --nginx -d yourdomain.com`).

## Option B: Docker / Cloud Container
Use the provided `Dockerfile`:
```bash
docker build -t mediverse-web .
docker run -d -p 4000:4000 --env-file server/.env mediverse-web
```
Once deployed, sign in to `https://yourdomain.com/admin/login` and update `Canonical Base`, `GA4 Measurement ID`, `Meta Pixel ID`, and `GSTIN` under **Dynamic CMS, SEO & GEO**.
