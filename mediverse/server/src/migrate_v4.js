import { pool } from './db.js';

async function run() {
  console.log('Running Mediverse schema migration v4 (Full Dynamic Kits, Merchandising & CMS)...');

  const alters = [
    "ALTER TABLE kit_bundles MODIFY COLUMN audience VARCHAR(64) NOT NULL DEFAULT 'bds_1'",
    "ALTER TABLE kit_bundles ADD COLUMN image_url VARCHAR(500) DEFAULT ''",
    "ALTER TABLE kit_bundles ADD COLUMN sort_order INT DEFAULT 0",
    "ALTER TABLE brands ADD COLUMN logo_url VARCHAR(500) DEFAULT ''",
  ];
  for (const q of alters) {
    try {
      await pool.query(q);
    } catch (e) {
      if (!String(e.message).includes('Duplicate column')) {
        console.warn('Note:', e.message);
      }
    }
  }

  const defaultSettings = {
    kits_page: {
      eyebrow: 'Dental College & Clinic Launch Hub',
      headline: 'Student Clinical Kits & Turnkey Clinic Bundles',
      subheadline: 'Built for individual buyers, BDS 1st–4th Year students, MDS residents, college store officers, and doctors opening a new dental operatory.',
      rfq_heading: 'College Batch Tender / 25–200 Student Kits Quote',
      rfq_subheadline: 'Procurement officer or student batch coordinator? Request custom college-branded kits with GST billing & institutional Net-30 credit.',
    },
    membership_config: {
      plan_name: 'Mediverse Plus',
      annual_fee: 499,
      free_delivery_all_orders: true,
      reward_earn_pct: 2,
      priority_support: true,
    },
    home_faqs: {
      heading: 'Frequently Asked Questions — Mediverse Dental Supply',
      items: [
        {
          q: 'Can individual buyers & students order without a clinic GSTIN?',
          a: 'Yes! Mediverse serves individual buyers, BDS/MDS students, and professionals with zero minimum order, alongside B2B clinics, hospitals, and colleges. GSTIN is completely optional at checkout.',
        },
        {
          q: 'Does Mediverse provide valid Tax Invoices on every order?',
          a: 'Yes. Every Mediverse order generates an instant GST Tax Invoice (CGST + SGST for Delhi or IGST inter-state) with full HSN breakdown, downloadable directly from My Orders in your account.',
        },
        {
          q: 'How fast does Mediverse deliver across Delhi NCR and Pan-India?',
          a: 'Orders across New Delhi, Gurugram, Noida, Greater Noida, Faridabad & Ghaziabad qualify for fast Mediverse Express dispatch from our Okhla Phase-II hub. Mediverse Plus members enjoy FREE delivery on every order.',
        },
        {
          q: 'Are products on Mediverse genuine and fresh batch?',
          a: 'All 16,820+ SKUs across 378 brands (Dentsply, 3M, Mani, Ivoclar, GDC, Prevest DenPro, Waldent, SuperEndo) are sourced from authorized importers and Indian manufacturers with strict FEFO batch & expiry tracking.',
        },
      ],
    },
  };

  for (const [k, val] of Object.entries(defaultSettings)) {
    const [existing] = await pool.query('SELECT key_name FROM site_settings WHERE key_name = ? LIMIT 1', [k]);
    if (!existing.length) {
      await pool.query('INSERT INTO site_settings (key_name, value_json) VALUES (?, ?)', [k, JSON.stringify(val)]);
    }
  }

  // Ensure hero_banner also exposes editable hero_image_url
  const [[heroRow]] = await pool.query("SELECT value_json FROM site_settings WHERE key_name='hero_banner' LIMIT 1");
  if (heroRow) {
    const hero = JSON.parse(heroRow.value_json || '{}');
    if (!hero.hero_image_url) {
      hero.hero_image_url = '/hero-mediverse.jpg';
      await pool.query("UPDATE site_settings SET value_json=? WHERE key_name='hero_banner'", [JSON.stringify(hero)]);
    }
  }

  console.log('Migration v4 complete!');
  process.exit(0);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
