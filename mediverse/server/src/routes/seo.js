import express from 'express';
import { pool } from '../db.js';

const router = express.Router();

async function getSettingsMap() {
  const [rows] = await pool.query('SELECT key_name, value_json FROM site_settings');
  const map = {};
  for (const r of rows) {
    try {
      map[r.key_name] = JSON.parse(r.value_json);
    } catch {
      map[r.key_name] = {};
    }
  }
  return map;
}

router.get('/robots.txt', async (req, res) => {
  const settings = await getSettingsMap();
  const base = (settings.seo_geo?.canonical_base || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
  res.type('text/plain').send(
    `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/admin\n\n# AI Search & Generative Engine Crawlers (GEO)\nUser-agent: GPTBot\nAllow: /\nUser-agent: Google-Extended\nAllow: /\nUser-agent: PerplexityBot\nAllow: /\n\nSitemap: ${base}/sitemap.xml\nLLMs: ${base}/llms.txt\n`
  );
});

router.get('/llms.txt', async (req, res) => {
  const settings = await getSettingsMap();
  const base = (settings.seo_geo?.canonical_base || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
  const site = settings.site_config || {};
  const [[stats]] = await pool.query('SELECT COUNT(*) AS total, SUM(is_in_stock=1) AS stocked FROM products WHERE is_active=1');
  const [cats] = await pool.query('SELECT name, slug, sku_count FROM categories WHERE is_active=1 ORDER BY sku_count DESC LIMIT 12');
  const [brands] = await pool.query('SELECT name, slug, sku_count FROM brands WHERE is_active=1 ORDER BY sku_count DESC LIMIT 15');
  const [kits] = await pool.query('SELECT title, audience, discount_pct FROM kit_bundles WHERE is_active=1 ORDER BY sort_order ASC, id ASC LIMIT 20');

  const lines = [
    `# ${site.company_name || 'Mediverse'}`,
    `> ${settings.seo_geo?.llms_summary || site.tagline || ''}`,
    '',
    '## Key Platform Facts',
    `- Legal Entity: ${site.legal_name || 'Mediverse Dental & Healthcare Supplies Pvt. Ltd.'}`,
    `- Buyers Served: Individual buyers, BDS/MDS dental students, dentists, clinics, hospitals, and dental colleges (zero minimum order; GSTIN optional)`,
    `- Catalog Size: ${stats.total} active SKUs (${stats.stocked} in stock)`,
    `- Delivery & Fulfillment: ${site.warehouse_address || 'New Delhi, India'} (Same-day Delhi NCR dispatch, Pan-India express delivery, Mediverse Plus free delivery)`,
    `- GST Tax Invoicing: Instant GST Tax Invoices (CGST/SGST & IGST) downloadable from Account > My Orders`,
    `- Contact: ${site.support_phone || ''} | ${site.support_email || ''}`,
    '',
    '## Core Pages',
    `- Storefront Home: ${base}/`,
    `- Full Dental & Oral Care Catalog: ${base}/shop`,
    `- Student Clinical Kits & Clinic Setup Bundles: ${base}/student-kits`,
    `- B2B Clinics, Hospitals & College RFQs: ${base}/clinics-and-hospitals`,
    `- Brands Directory: ${base}/brands`,
    `- Track Order & Invoice: ${base}/track-order`,
    '',
    '## Curated Student Kits & Bundles',
    ...kits.map((k) => `- ${k.title} (${k.audience}, ${Number(k.discount_pct)}% Bundle Savings): ${base}/student-kits`),
    '',
    '## Top Categories',
    ...cats.map((c) => `- ${c.name} (${c.sku_count} SKUs): ${base}/shop?category=${encodeURIComponent(c.name)}`),
    '',
    '## Top Brands',
    ...brands.map((b) => `- ${b.name} (${b.sku_count} SKUs): ${base}/shop?brand=${encodeURIComponent(b.name)}`),
  ];
  res.type('text/plain').send(lines.join('\n'));
});

router.get('/sitemap.xml', async (req, res) => {
  const settings = await getSettingsMap();
  const base = (settings.seo_geo?.canonical_base || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
  const today = new Date().toISOString().slice(0, 10);

  const [cats] = await pool.query('SELECT name FROM categories WHERE is_active=1 ORDER BY sku_count DESC LIMIT 50');
  const [brands] = await pool.query('SELECT name FROM brands WHERE is_active=1 ORDER BY sku_count DESC LIMIT 150');
  const [prods] = await pool.query('SELECT slug FROM products WHERE is_active=1 ORDER BY is_anchor DESC, is_in_stock DESC, product_id ASC LIMIT 1500');

  const urls = [
    { loc: `${base}/`, freq: 'daily', prio: '1.0' },
    { loc: `${base}/shop`, freq: 'daily', prio: '0.9' },
    { loc: `${base}/student-kits`, freq: 'weekly', prio: '0.9' },
    { loc: `${base}/clinics-and-hospitals`, freq: 'weekly', prio: '0.8' },
    { loc: `${base}/brands`, freq: 'weekly', prio: '0.8' },
    { loc: `${base}/track-order`, freq: 'weekly', prio: '0.6' },
    ...cats.map((c) => ({ loc: `${base}/shop?category=${encodeURIComponent(c.name)}`, freq: 'weekly', prio: '0.8' })),
    ...brands.map((b) => ({ loc: `${base}/shop?brand=${encodeURIComponent(b.name)}`, freq: 'weekly', prio: '0.7' })),
    ...prods.map((p) => ({ loc: `${base}/product/${encodeURIComponent(p.slug)}`, freq: 'weekly', prio: '0.7' })),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map((u) => `  <url><loc>${u.loc.replace(/&/g, '&amp;')}</loc><lastmod>${today}</lastmod><changefreq>${u.freq}</changefreq><priority>${u.prio}</priority></url>`)
    .join('\n')}\n</urlset>`;

  res.type('application/xml').send(xml);
});

export default router;
