import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import readline from 'readline';
import bcrypt from 'bcryptjs';
import { fileURLToPath } from 'url';
import { pool } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DATA = path.resolve(__dirname, '../../../data/all_products_merged.jsonl');
const SEED_BUNDLE = path.resolve(__dirname, '../../../erp/seed/seed_bundle.json.gz');

function slugify(str, fallback = 'item') {
  const s = String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 180);
  return s || fallback;
}

function cleanNum(v, def = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
}

async function runSchema() {
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  const statements = sql
    .split(/;\s*\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const stmt of statements) {
    await pool.query(stmt);
  }
}

async function seedSettingsAndStaff() {
  const settings = {
    site_config: {
      company_name: 'Mediverse',
      legal_name: 'Mediverse Dental & Healthcare Supplies Pvt. Ltd.',
      tagline: 'India’s Direct B2B Dental & Clinical Procurement Platform',
      announcement_bar: 'Same-Day Delhi NCR Dispatch | 100% GST Tax Invoice | Up to 35% Off Bulk Slabs — Use Code MEDIVERSE5',
      support_phone: '+91-9871231810',
      whatsapp_number: '919871231810',
      support_email: 'orders@mediverse.in',
      warehouse_address: 'Okhla Industrial Area Phase-II, New Delhi - 110020',
      home_city: 'New Delhi',
      home_state: 'Delhi',
      gstin: '07AABCM1234F1Z5',
      free_shipping_threshold: 2500,
      standard_shipping_fee: 149,
      net15_enabled: true,
    },
    hero_banner: {
      eyebrow: 'B2B Dental & Hospital Supply · 16,820+ Genuine SKUs',
      headline: 'Stock Your Dental Clinic Smarter with Direct Wholesale Slabs',
      subheadline: 'Shop 378 trusted brands across Endodontics, Restorative, Ortho, Implants & Disposables. Instant GST Tax Invoices, Bulk Tier Pricing, and Pan-India Cold/Express Delivery.',
      primary_cta_label: 'Explore Full Catalog',
      primary_cta_url: '/shop',
      secondary_cta_label: 'Bulk Clinic / College Quote',
      secondary_cta_url: '/clinics-and-hospitals',
      accent_stat_1: '16,820+ Verified SKUs',
      accent_stat_2: '378 Dental Brands',
      accent_stat_3: '24-Hr NCR Dispatch',
    },
    seo_geo: {
      default_title: 'Mediverse | India’s Wholesale Dental Consumables, Endodontics & Clinic Equipment Store',
      default_description: 'Buy 16,820+ genuine dental supplies online at wholesale clinic prices. Dentsply, 3M, Mani, Waldent, Ivoclar & SuperEndo with GST billing across Delhi NCR, Mumbai, Bengaluru, Chennai & Pan-India.',
      default_keywords: 'dental supplies india, wholesale dental consumables, mediverse dental, endodontic files wholesale, dental clinic supplies delhi ncr, gst dental products',
      geo_region: 'IN-DL',
      geo_placename: 'New Delhi, Delhi NCR, India',
      geo_position: '28.5355;77.2732',
      canonical_base: 'http://localhost:5173',
      llms_summary: 'Mediverse is an Indian B2B dental e-commerce & clinical procurement platform supplying 16,820+ SKUs across 378 brands to 9,000+ dental clinics, 1,200+ hospitals, and 341 dental colleges with full GST tax invoicing and wholesale bulk slabs.',
    },
    marketing: {
      ga4_measurement_id: '',
      meta_pixel_id: '',
      gsc_verification_token: '',
      enable_whatsapp_float: true,
      enable_newsletter_bar: true,
    },
  };

  for (const [key, val] of Object.entries(settings)) {
    await pool.query(
      'INSERT INTO site_settings (key_name, value_json) VALUES (?, ?) ON DUPLICATE KEY UPDATE value_json = VALUES(value_json)',
      [key, JSON.stringify(val)]
    );
  }

  const defaultStaff = [
    ['Chhotu (Founder & Super Admin)', 'admin@mediverse.in', '9871231810', 'mediverse2026', 'super_admin', ['dashboard', 'products', 'orders', 'deliveries', 'billing', 'staff', 'marketing', 'settings', 'leads']],
    ['Priya Sharma (Category & Pricing)', 'category@mediverse.in', '9811144220', 'staff2026', 'category_manager', ['dashboard', 'products', 'marketing']],
    ['Rahul Verma (Clinic Sales Ops)', 'sales@mediverse.in', '9871354377', 'staff2026', 'sales_ops', ['dashboard', 'orders', 'leads', 'marketing']],
    ['Neha Gupta (GST Billing & Finance)', 'billing@mediverse.in', '9810081395', 'staff2026', 'billing_finance', ['dashboard', 'orders', 'billing']],
    ['Amit Kumar (Warehouse Dispatch)', 'dispatch@mediverse.in', '9555912555', 'staff2026', 'warehouse_dispatch', ['dashboard', 'orders', 'deliveries']],
  ];

  for (const [name, email, phone, pwd, role, perms] of defaultStaff) {
    const hash = await bcrypt.hash(pwd, 10);
    await pool.query(
      `INSERT INTO staff_users (name, email, phone, password_hash, role, permissions_json, is_active)
       VALUES (?, ?, ?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE name=VALUES(name), role=VALUES(role), permissions_json=VALUES(permissions_json)`,
      [name, email, phone, hash, role, JSON.stringify(perms)]
    );
  }

  const coupons = [
    ['MEDIVERSE5', 'Extra 5% Off for Clinic B2B Orders Above ₹2,500', 'percent', 5, 2500, 1500],
    ['NCRBLITZ', 'Flat ₹500 Off on First Delhi NCR Clinic Order Above ₹5,000', 'flat', 500, 5000, 500],
    ['COLLEGE10', '10% Institutional Student Kit Discount Above ₹10,000', 'percent', 10, 10000, 5000],
  ];
  for (const [code, desc, dtype, dval, minAmt, maxDisc] of coupons) {
    await pool.query(
      `INSERT INTO coupons (code, description, discount_type, discount_value, min_order_amount, max_discount, valid_until, is_active)
       VALUES (?, ?, ?, ?, ?, ?, '2027-12-31', 1)
       ON DUPLICATE KEY UPDATE description=VALUES(description)`,
      [code, desc, dtype, dval, minAmt, maxDisc]
    );
  }
}

async function seedCatalogAndLeads() {
  console.log('Loading seed_bundle.json.gz metadata...');
  const bundle = JSON.parse(zlib.gunzipSync(fs.readFileSync(SEED_BUNDLE)).toString('utf8'));
  const anchorSet = new Set((bundle.anchor_ids || []).map(Number));
  const oemSet = new Set((bundle.oem_target_ids || []).map(Number));

  // Clear and repopulate catalog cleanly
  await pool.query('SET FOREIGN_KEY_CHECKS = 0');
  await pool.query('TRUNCATE TABLE products');
  await pool.query('TRUNCATE TABLE categories');
  await pool.query('TRUNCATE TABLE brands');
  await pool.query('SET FOREIGN_KEY_CHECKS = 1');

  const rl = readline.createInterface({
    input: fs.createReadStream(ROOT_DATA, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });

  const usedSlugs = new Set();
  const catCounts = new Map();
  const catImages = new Map();
  const batch = [];
  let totalProducts = 0;

  const flushProducts = async () => {
    if (!batch.length) return;
    await pool.query(
      `INSERT INTO products (
        product_id, sku, slug, name, master_category, clinical_activity,
        l1_category, l2_category, leaf_category, brand_name,
        is_inhouse, is_anchor, is_oem_target, mrp, selling_price, discount_pct,
        price_excl_tax, gst_pct, tier_prices_json, institute_price,
        is_in_stock, stock_qty, dispatch_days, express_delivery, is_cod,
        returnable_days, warranty_duration, weight_g, rating_avg, rating_count,
        short_description, description_html, features_json, specs_json,
        packaging, directions_to_use, manufacturer_info, image_url,
        gallery_json, video_urls_json, meta_title, meta_description, meta_keywords, is_active
      ) VALUES ?`,
      [batch.splice(0, batch.length)]
    );
  };

  for await (const line of rl) {
    if (!line.trim()) continue;
    const r = JSON.parse(line);
    const pid = Number(r['Product ID']);
    if (!pid) continue;

    const name = String(r['Product Name'] || '').slice(0, 490);
    const sku = String(r['SKU'] || `MV-${pid}`).slice(0, 115);
    let baseSlug = `${slugify(name, 'dental-item')}-${pid}`;
    if (usedSlugs.has(baseSlug)) baseSlug = `${baseSlug}-${totalProducts}`;
    usedSlugs.add(baseSlug);

    const l1 = String(r['Main Category (L1)'] || 'General Dentistry').trim() || 'General Dentistry';
    const img = String(r['Primary Image URL'] || '').trim();
    catCounts.set(l1, (catCounts.get(l1) || 0) + 1);
    if (img && !catImages.has(l1)) catImages.set(l1, img);

    const mrp = cleanNum(r['MRP (Price)'], 0);
    const sp = cleanNum(r['Selling Price'], mrp);
    const gst = cleanNum(r['Tax %'], 5);
    const spEx = cleanNum(r['Price Excl Tax'], sp / (1 + gst / 100));
    const isStock = r['Is In Stock'] === true ? 1 : 0;

    batch.push([
      pid,
      sku,
      baseSlug.slice(0, 255),
      name,
      String(r['Master Category'] || '').slice(0, 115),
      String(r['Primary Clinical Activity'] || '').slice(0, 175),
      l1.slice(0, 175),
      String(r['Subcategory (L2)'] || '').slice(0, 175),
      String(r['Leaf Category (L3+)'] || '').slice(0, 175),
      String(r['Brand Name'] || '').slice(0, 175),
      r['Is Inhouse Brand'] ? 1 : 0,
      anchorSet.has(pid) ? 1 : 0,
      oemSet.has(pid) ? 1 : 0,
      mrp,
      sp,
      cleanNum(r['Discount %'], 0),
      spEx,
      gst,
      JSON.stringify(r['Tier Prices (Bulk)'] || []),
      cleanNum(r['Institute Price'], 0),
      isStock,
      isStock ? Math.max(25, Math.min(500, cleanNum(r['Available Qty'], 80))) : 0,
      Math.max(1, cleanNum(r['Dispatch Days'], 2)),
      r['Express Delivery'] ? 1 : 0,
      r['Is COD'] === false ? 0 : 1,
      cleanNum(r['Returnable Days'], 7),
      String(r['Warranty Duration'] || '').slice(0, 115),
      cleanNum(r['Weight (g)'], 0),
      cleanNum(r['Average Rating'], 4.6) || 4.6,
      cleanNum(r['Rating Count'], 0),
      String(r['Short Description'] || '').slice(0, 1500),
      String(r['Description'] || ''),
      JSON.stringify(r['Features'] || []),
      JSON.stringify(r['Key Specifications'] || []),
      String(r['Packaging'] || '').slice(0, 2000),
      String(r['Directions to Use'] || '').slice(0, 2000),
      String(r['Manufacturer & Origin Info'] || '').slice(0, 2000),
      img,
      JSON.stringify(r['All Image URLs'] || (img ? [img] : [])),
      JSON.stringify(r['Video URLs'] || []),
      String(r['Meta Title'] || `${name} | Buy Wholesale Online — Mediverse`).slice(0, 250),
      String(r['Meta Description'] || `Order ${name} (${sku}) from ${r['Brand Name'] || 'Mediverse'}. 100% genuine GST-billed dental supplies with bulk slab discounts.`).slice(0, 500),
      String(r['Meta Keywords'] || `${name}, ${r['Brand Name'] || ''}, ${l1}, Mediverse dental`).slice(0, 500),
      1,
    ]);

    totalProducts++;
    if (batch.length >= 250) {
      await flushProducts();
    }
  }
  await flushProducts();

  // Seed categories
  const featuredCats = new Set(['Endodontics', 'Restorative', 'Orthodontics', 'Equipments', 'Instruments', 'General Dentistry', 'Implantology', 'Oral Surgery']);
  let sortIdx = 1;
  for (const [catName, cnt] of [...catCounts.entries()].sort((a, b) => b[1] - a[1])) {
    await pool.query(
      `INSERT INTO categories (name, slug, level, sku_count, image_url, seo_title, seo_description, sort_order, is_featured, is_active)
       VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, 1)`,
      [
        catName,
        slugify(catName, `cat-${sortIdx}`),
        cnt,
        catImages.get(catName) || '',
        `${catName} Dental Products Wholesale India | Mediverse`,
        `Shop ${cnt.toLocaleString()} genuine ${catName} dental supplies with bulk clinic pricing & GST billing on Mediverse.`,
        sortIdx,
        featuredCats.has(catName) ? 1 : 0,
      ]
    );
    sortIdx++;
  }

  // Seed brands
  const brandSlugSet = new Set();
  let bIdx = 0;
  for (const b of bundle.brands || []) {
    const bn = String(b.brand_name || '').trim();
    if (!bn) continue;
    let bs = slugify(bn, `brand-${bIdx++}`);
    if (brandSlugSet.has(bs)) bs = `${bs}-${bIdx}`;
    brandSlugSet.add(bs);
    await pool.query(
      `INSERT INTO brands (name, slug, sku_count, is_inhouse, is_international, top_category, seo_description, is_featured, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        bn,
        bs,
        Number(b.sku_count || 0),
        b.is_inhouse ? 1 : 0,
        b.is_international ? 1 : 0,
        b.top_category || '',
        `Shop ${b.sku_count || 0} genuine ${bn} products on Mediverse with GST Tax Invoice & clinic wholesale slabs.`,
        bIdx < 24 || Number(b.sku_count || 0) >= 80 ? 1 : 0,
      ]
    );
  }

  // Seed CRM leads if empty (phone-verified clinics + hospitals + colleges sample ready in Admin CRM)
  const [[{ leadCnt }]] = await pool.query('SELECT COUNT(*) AS leadCnt FROM crm_leads');
  if (leadCnt === 0) {
    const leadBatch = [];
    for (const c of (bundle.clinics || []).filter((x) => (x.phone || '').trim()).slice(0, 1200)) {
      const isHosp = `${c.name} ${c.clinic_type || ''} ${c.notes || ''}`.toLowerCase().includes('hospital');
      leadBatch.push([isHosp ? 'hospital' : 'clinic', c.name, c.city || '', c.state || '', c.phone || '', c.email || '', c.notes || '', 'Prospected']);
    }
    for (const col of (bundle.colleges || []).slice(0, 341)) {
      leadBatch.push(['college', col.name, col.city || '', col.state || '', col.phone || '', col.email || '', `${col.mgmt_type || ''} | ${col.courses || ''}`, 'Prospected']);
    }
    while (leadBatch.length) {
      const chunk = leadBatch.splice(0, 250);
      await pool.query('INSERT INTO crm_leads (source_type, name, city, state, phone, email, notes, stage) VALUES ?', [chunk]);
    }
  }

  // Seed 2 realistic demo clinic orders + invoices + deliveries if empty
  const [[{ ordCnt }]] = await pool.query('SELECT COUNT(*) AS ordCnt FROM orders');
  if (ordCnt === 0) {
    const sampleProds = await pool.query('SELECT product_id, sku, name, selling_price, gst_pct FROM products WHERE is_anchor=1 AND is_in_stock=1 AND selling_price BETWEEN 250 AND 1500 LIMIT 3');
    const items = sampleProds[0];
    if (items.length >= 2) {
      const p1 = items[0];
      const p2 = items[1];
      const sp1 = Number(p1.selling_price);
      const sp2 = Number(p2.selling_price);
      const g1 = Number(p1.gst_pct || 5);
      const g2 = Number(p2.gst_pct || 5);
      const ex1 = +(sp1 / (1 + g1 / 100)).toFixed(2);
      const ex2 = +(sp2 / (1 + g2 / 100)).toFixed(2);
      const qty1 = 4;
      const qty2 = 2;
      const subEx = +(ex1 * qty1 + ex2 * qty2).toFixed(2);
      const lineTot = +(sp1 * qty1 + sp2 * qty2).toFixed(2);
      const gstTot = +(lineTot - subEx).toFixed(2);

      const [resOrd] = await pool.query(
        `INSERT INTO orders (order_number, customer_name, clinic_name, phone, email, gstin, shipping_address, city, state, pincode, subtotal_ex_gst, gst_total, shipping_fee, discount_total, grand_total, payment_method, payment_status, order_status, assigned_staff_id)
         VALUES ('MV-2026-1001', 'Dr. Ananya Mehta', 'SmileCraft Multi-Specialty Dental Clinic', '9811223344', 'ananya@smilecraft.in', '07AAEPM5521H1Z9', 'B-14, Defence Colony Market', 'New Delhi', 'Delhi', '110024', ?, ?, 0, 0, ?, 'UPI', 'Paid', 'Shipped', 3)`,
        [subEx, gstTot, lineTot]
      );
      const ordId = resOrd.insertId;
      await pool.query(
        `INSERT INTO order_items (order_id, product_id, sku, product_name, qty, unit_price_incl_gst, unit_price_ex_gst, gst_pct, tax_amount, line_total, batch_no, expiry_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'MVB-26A', '2028-11'), (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'MVB-26B', '2028-09')`,
        [
          ordId, p1.product_id, p1.sku, p1.name, qty1, sp1, ex1, g1, +((sp1 - ex1) * qty1).toFixed(2), +(sp1 * qty1).toFixed(2),
          ordId, p2.product_id, p2.sku, p2.name, qty2, sp2, ex2, g2, +((sp2 - ex2) * qty2).toFixed(2), +(sp2 * qty2).toFixed(2),
        ]
      );
      const halfGst = +(gstTot / 2).toFixed(2);
      await pool.query(
        `INSERT INTO invoices (invoice_number, order_id, invoice_date, due_date, place_of_supply, is_igst, taxable_value, cgst_amount, sgst_amount, igst_amount, total_amount, status, created_by_staff_id)
         VALUES ('INV-MV-2026-0001', ?, CURDATE(), CURDATE(), 'Delhi (07)', 0, ?, ?, ?, 0, ?, 'Paid', 4)`,
        [ordId, subEx, halfGst, +(gstTot - halfGst).toFixed(2), lineTot]
      );
      await pool.query(
        `INSERT INTO deliveries (order_id, courier_partner, awb_number, dispatch_warehouse, dispatched_at, expected_delivery, delivery_status, tracking_notes, updated_by_staff_id)
         VALUES (?, 'Mediverse Express NCR', 'MVNCR8849201', 'Okhla Central Hub, New Delhi', NOW(), DATE_ADD(CURDATE(), INTERVAL 1 DAY), 'In Transit', 'Picked up from Okhla Hub for Defence Colony delivery', 5)`,
        [ordId]
      );
    }
  }

  console.log(`Seed complete! Products: ${totalProducts} | Categories: ${catCounts.size} | Brands: ${brandSlugSet.size}`);
}

(async () => {
  try {
    await runSchema();
    await seedSettingsAndStaff();
    await seedCatalogAndLeads();
    process.exit(0);
  } catch (err) {
    console.error('Seed failed:', err);
    process.exit(1);
  }
})();
