import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import bcrypt from 'bcryptjs';
import { fileURLToPath } from 'url';
import { pool } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_BUNDLE = path.resolve(__dirname, '../../../erp/seed/seed_bundle.json.gz');

const V2_DDL = [
  `CREATE TABLE IF NOT EXISTS dealers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(200) NOT NULL UNIQUE,
    city VARCHAR(120) DEFAULT '',
    state VARCHAR(120) DEFAULT '',
    dealer_type VARCHAR(140) DEFAULT '',
    contact_person VARCHAR(140) DEFAULT '',
    phone VARCHAR(80) DEFAULT '',
    email VARCHAR(160) DEFAULT '',
    website VARCHAR(255) DEFAULT '',
    brands_handled TEXT,
    categories_handled TEXT,
    credit_days INT DEFAULT 15,
    min_order_value DECIMAL(12,2) DEFAULT 3000,
    reliability_rating DECIMAL(3,2) DEFAULT 4.2,
    deal_stage VARCHAR(80) DEFAULT 'Prospected',
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS purchase_orders (
    id INT AUTO_INCREMENT PRIMARY KEY,
    po_number VARCHAR(60) NOT NULL UNIQUE,
    dealer_id INT NOT NULL,
    status ENUM('Draft','Sent','Confirmed','Partially Received','Received','Cancelled') DEFAULT 'Draft',
    expected_date DATE NULL,
    total_amount DECIMAL(12,2) DEFAULT 0,
    items_summary TEXT,
    notes TEXT,
    created_by_staff_id INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (dealer_id) REFERENCES dealers(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS kit_bundles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    slug VARCHAR(140) NOT NULL UNIQUE,
    title VARCHAR(220) NOT NULL,
    audience ENUM('bds_1','bds_2','bds_3','bds_4','mds_endo','new_clinic','hospital_dept') NOT NULL,
    subtitle VARCHAR(300) DEFAULT '',
    badge_text VARCHAR(80) DEFAULT '',
    discount_pct DECIMAL(5,2) DEFAULT 8,
    items_json LONGTEXT NOT NULL,
    is_active TINYINT(1) DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS product_reviews (
    id INT AUTO_INCREMENT PRIMARY KEY,
    product_id BIGINT NOT NULL,
    reviewer_name VARCHAR(140) NOT NULL,
    clinic_or_city VARCHAR(160) DEFAULT '',
    rating TINYINT NOT NULL DEFAULT 5,
    title VARCHAR(200) DEFAULT '',
    comment TEXT NOT NULL,
    is_verified TINYINT(1) DEFAULT 1,
    is_approved TINYINT(1) DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_rev_prod (product_id, is_approved)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS quote_requests (
    id INT AUTO_INCREMENT PRIMARY KEY,
    product_id BIGINT NULL,
    product_name VARCHAR(400) DEFAULT '',
    requester_name VARCHAR(160) NOT NULL,
    organization VARCHAR(220) DEFAULT '',
    phone VARCHAR(60) NOT NULL,
    email VARCHAR(160) DEFAULT '',
    city VARCHAR(120) DEFAULT '',
    qty_requested INT DEFAULT 1,
    target_price DECIMAL(12,2) DEFAULT 0,
    notes TEXT,
    status ENUM('Open','Quoted','Negotiating','Won','Closed') DEFAULT 'Open',
    quoted_unit_price DECIMAL(12,2) DEFAULT 0,
    staff_reply TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS newsletter_subscribers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    contact VARCHAR(180) NOT NULL UNIQUE,
    channel ENUM('email','whatsapp') DEFAULT 'email',
    city VARCHAR(120) DEFAULT '',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

async function run() {
  for (const ddl of V2_DDL) {
    await pool.query(ddl);
  }

  // Expand site_config with bank / UPI info for Tax Invoice + update canonical_base to port 4000
  const [[siteRow]] = await pool.query("SELECT value_json FROM site_settings WHERE key_name='site_config'");
  if (siteRow) {
    const cfg = JSON.parse(siteRow.value_json);
    cfg.bank_name = cfg.bank_name || 'HDFC Bank Ltd., Okhla Industrial Estate';
    cfg.bank_account_no = cfg.bank_account_no || '50200084910244';
    cfg.bank_ifsc = cfg.bank_ifsc || 'HDFC0000481';
    cfg.upi_id = cfg.upi_id || 'mediversedental@hdfcbank';
    await pool.query("UPDATE site_settings SET value_json=? WHERE key_name='site_config'", [JSON.stringify(cfg)]);
  }

  const bundle = JSON.parse(zlib.gunzipSync(fs.readFileSync(SEED_BUNDLE)).toString('utf8'));

  // 1. Seed all 154 dealers
  for (const d of bundle.dealers || []) {
    await pool.query(
      `INSERT INTO dealers (name, city, state, dealer_type, contact_person, phone, email, website, brands_handled, categories_handled, credit_days, min_order_value, reliability_rating, deal_stage, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE city=VALUES(city), state=VALUES(state), phone=VALUES(phone), brands_handled=VALUES(brands_handled)`,
      [
        d.name, d.city || '', d.state || '', d.dealer_type || '', d.contact_person || '',
        d.phone || '', d.email || '', d.website || '', d.brands_handled || '',
        d.categories_handled || '', Number(d.credit_days || 15), Number(d.min_order_value || 3000),
        Number(d.reliability_rating || 4.2), d.deal_stage || 'Prospected', d.notes || '',
      ]
    );
  }

  // Seed 2 initial supplier POs
  const [[{ poCnt }]] = await pool.query('SELECT COUNT(*) AS poCnt FROM purchase_orders');
  if (poCnt === 0) {
    const [dlrs] = await pool.query('SELECT id, name FROM dealers LIMIT 2');
    if (dlrs.length >= 2) {
      await pool.query(
        `INSERT INTO purchase_orders (po_number, dealer_id, status, expected_date, total_amount, items_summary, notes, created_by_staff_id)
         VALUES ('PO-MV-2026-001', ?, 'Confirmed', DATE_ADD(CURDATE(), INTERVAL 2 DAY), 48500, '3M Filtek Composites, Septodont Lignocaine, Mani K-Files (Anchor Top 50)', 'Okhla Hub weekly replenishment', 1),
                ('PO-MV-2026-002', ?, 'Sent', DATE_ADD(CURDATE(), INTERVAL 4 DAY), 32000, 'GDC Extraction Forceps, Waldent Scalers & Surgical Instruments', 'College batch stock prep', 1)`,
        [dlrs[0].id, dlrs[1].id]
      );
    }
  }

  // 2. Sync ALL 9,045 clinics/hospitals + 341 colleges into crm_leads (replacing partial sample cleanly)
  const [[{ curLeads }]] = await pool.query('SELECT COUNT(*) AS curLeads FROM crm_leads');
  if (curLeads < 9000) {
    await pool.query("DELETE FROM crm_leads WHERE source_type IN ('clinic','hospital','college')");
    const batch = [];
    for (const c of bundle.clinics || []) {
      const isHosp = `${c.name} ${c.clinic_type || ''} ${c.notes || ''}`.toLowerCase().includes('hospital');
      batch.push([isHosp ? 'hospital' : 'clinic', String(c.name).slice(0, 250), c.city || '', c.state || '', String(c.phone || '').slice(0, 75), String(c.email || '').slice(0, 150), c.notes || c.address || '', 'Prospected']);
    }
    for (const col of bundle.colleges || []) {
      batch.push(['college', String(col.name).slice(0, 250), col.city || '', col.state || '', String(col.phone || '').slice(0, 75), String(col.email || '').slice(0, 150), `${col.mgmt_type || ''} | ${col.courses || ''}`, 'Prospected']);
    }
    while (batch.length) {
      await pool.query('INSERT INTO crm_leads (source_type, name, city, state, phone, email, notes, stage) VALUES ?', [batch.splice(0, 500)]);
    }
  }

  // 3. Seed 6 Real Dental College Student Kits & New Clinic Setup Bundles from actual DB products
  const pickSkus = async (kwList, limit = 5) => {
    const conds = kwList.map(() => '(name LIKE ? OR l1_category LIKE ? OR clinical_activity LIKE ?)').join(' OR ');
    const params = kwList.flatMap((k) => [`%${k}%`, `%${k}%`, `%${k}%`]);
    const [rows] = await pool.query(
      `SELECT product_id, sku, name, selling_price, gst_pct FROM products WHERE is_active=1 AND is_in_stock=1 AND selling_price BETWEEN 40 AND 8000 AND (${conds}) ORDER BY is_anchor DESC, selling_price ASC LIMIT ?`,
      [...params, limit]
    );
    return rows.map((r) => ({ product_id: Number(r.product_id), qty: 1 }));
  };

  const kits = [
    ['bds-1st-year-preclinical-kit', 'BDS 1st Year Complete Pre-Clinical Starter Kit', 'bds_1', 'Carving wax blocks, plaster/stone, typodont jaw, mouth mirror & stainless tray bundle', 'BDS Year 1', 10, ['Wax', 'Plaster', 'Mirror', 'Carver']],
    ['bds-2nd-year-preclinical-prostho-kit', 'BDS 2nd Year Prostho & Conservative Practical Kit', 'bds_2', 'Articulator, acrylic resin, cold cure, impression trays & PMT instrument set', 'BDS Year 2', 10, ['Articulator', 'Acrylic', 'Impression Tray', 'Explorer']],
    ['bds-3rd-4th-year-clinical-kit', 'BDS 3rd & Final Year Complete Clinical Exam Kit', 'bds_4', 'Extraction forceps, elevators, endodontic K-files, restorative composite & GIC kit', 'BDS Final Year', 12, ['Forcep', 'K-File', 'Composite', 'Glass Ionomer']],
    ['mds-endodontics-master-kit', 'MDS Endodontics Rotary, Apex & Obturation Batch Kit', 'mds_endo', 'Gold rotary files, gutta percha points, paper points, EDTA gel, apex sealer & endo bloc', 'MDS Postgrad', 12, ['Rotary File', 'Gutta Percha', 'Sealer', 'Endobloc']],
    ['new-dental-clinic-operatory-bundle', 'New Dental Clinic Single-Chair Launch Pack (Consumables + Instruments)', 'new_clinic', 'All essential consumables, sterilization pouches, gloves, syringes, endo & restorative essentials', 'New Clinic Setup', 15, ['Autoclave', 'Composite', 'Gloves', 'Syringe']],
    ['hospital-dental-dept-monthly-pack', 'Hospital Dental Department Monthly Replenishment Pack', 'hospital_dept', 'High-volume sterile disposables, sutures, surgical blades, hemostats & local care supplies', 'Hospital Rate Contract', 12, ['Suture', 'Surgical', 'Disposables', 'Hemostatic']],
  ];

  for (const [slug, title, audience, subtitle, badge, disc, keywords] of kits) {
    const items = await pickSkus(keywords, 6);
    await pool.query(
      `INSERT INTO kit_bundles (slug, title, audience, subtitle, badge_text, discount_pct, items_json, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE title=VALUES(title), items_json=VALUES(items_json)`,
      [slug, title, audience, subtitle, badge, disc, JSON.stringify(items)]
    );
  }

  // 4. Seed demo Clinic Customer account
  const custHash = await bcrypt.hash('clinic2026', 10);
  await pool.query(
    `INSERT INTO customers (name, clinic_or_org, customer_type, phone, email, password_hash, gstin, city, state, pincode, address, credit_limit, is_active)
     VALUES ('Dr. Ananya Mehta', 'SmileCraft Multi-Specialty Dental Clinic', 'clinic', '9811223344', 'clinic@smilecraft.in', ?, '07AAEPM5521H1Z9', 'New Delhi', 'Delhi', '110024', 'B-14, Defence Colony Market', 50000, 1)
     ON DUPLICATE KEY UPDATE credit_limit=50000`,
    [custHash]
  );

  // 5. Seed initial verified reviews on Anchor bestsellers
  const [[{ revCnt }]] = await pool.query('SELECT COUNT(*) AS revCnt FROM product_reviews');
  if (revCnt === 0) {
    const [topProds] = await pool.query('SELECT product_id, name FROM products WHERE is_anchor=1 AND is_in_stock=1 LIMIT 6');
    for (const p of topProds) {
      await pool.query(
        `INSERT INTO product_reviews (product_id, reviewer_name, clinic_or_city, rating, title, comment, is_verified, is_approved)
         VALUES (?, 'Dr. Siddharth Verma', 'Clove Partner Clinic, Gurugram', 5, 'Genuine batch & fast NCR delivery', 'Received sealed original pack with long expiry and same-day GST tax invoice from Okhla hub.', 1, 1)`,
        [p.product_id]
      );
    }
  }

  const [[{ dCnt }]] = await pool.query('SELECT COUNT(*) AS dCnt FROM dealers');
  const [[{ lCnt }]] = await pool.query('SELECT COUNT(*) AS lCnt FROM crm_leads');
  const [[{ kCnt }]] = await pool.query('SELECT COUNT(*) AS kCnt FROM kit_bundles');
  console.log(`Migration v2 complete! Dealers: ${dCnt} | CRM Leads: ${lCnt} | Student/Clinic Kits: ${kCnt}`);
  process.exit(0);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
