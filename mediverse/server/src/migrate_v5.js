import { pool } from './db.js';

async function run() {
  console.log('Running Mediverse schema migration v5 (Manufacturers, Competitors, CRM Socials, Partner Ads)...');

  const leadAlters = [
    "ALTER TABLE crm_leads ADD COLUMN website_url VARCHAR(255) DEFAULT ''",
    "ALTER TABLE crm_leads ADD COLUMN instagram_url VARCHAR(255) DEFAULT ''",
    "ALTER TABLE crm_leads ADD COLUMN facebook_url VARCHAR(255) DEFAULT ''",
    "ALTER TABLE crm_leads ADD COLUMN linkedin_url VARCHAR(255) DEFAULT ''",
    "ALTER TABLE crm_leads ADD COLUMN youtube_url VARCHAR(255) DEFAULT ''",
  ];
  for (const q of leadAlters) {
    try {
      await pool.query(q);
    } catch (e) {
      if (!String(e.message).includes('Duplicate column')) console.warn('Note:', e.message);
    }
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS manufacturers (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(200) NOT NULL UNIQUE,
      city VARCHAR(120) DEFAULT '',
      state VARCHAR(120) DEFAULT '',
      manufacturer_type VARCHAR(100) DEFAULT 'Indian Manufacturer',
      product_lines TEXT,
      certifications VARCHAR(200) DEFAULT 'ISO 13485, CDSCO',
      oem_available TINYINT(1) DEFAULT 1,
      moq_note VARCHAR(160) DEFAULT '',
      contact_person VARCHAR(140) DEFAULT '',
      phone VARCHAR(80) DEFAULT '',
      email VARCHAR(160) DEFAULT '',
      website_url VARCHAR(255) DEFAULT '',
      instagram_url VARCHAR(255) DEFAULT '',
      linkedin_url VARCHAR(255) DEFAULT '',
      youtube_url VARCHAR(255) DEFAULT '',
      notes TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS competitors (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(180) NOT NULL UNIQUE,
      segment VARCHAR(120) DEFAULT 'Full-Line Marketplace',
      website_url VARCHAR(255) DEFAULT '',
      headquarters VARCHAR(140) DEFAULT '',
      key_categories TEXT,
      private_labels VARCHAR(255) DEFAULT '',
      pricing_notes VARCHAR(255) DEFAULT '',
      strengths TEXT,
      gaps_opportunity TEXT,
      instagram_url VARCHAR(255) DEFAULT '',
      facebook_url VARCHAR(255) DEFAULT '',
      linkedin_url VARCHAR(255) DEFAULT '',
      youtube_url VARCHAR(255) DEFAULT '',
      is_active TINYINT(1) DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS partner_ads (
      id INT AUTO_INCREMENT PRIMARY KEY,
      partner_name VARCHAR(160) NOT NULL,
      spot VARCHAR(80) NOT NULL,
      title VARCHAR(200) NOT NULL,
      subtitle VARCHAR(300) DEFAULT '',
      badge_text VARCHAR(60) DEFAULT 'Partner Spotlight',
      image_url VARCHAR(500) DEFAULT '',
      cta_label VARCHAR(80) DEFAULT 'Explore Offer',
      target_url VARCHAR(300) DEFAULT '/shop',
      sort_order INT DEFAULT 0,
      is_active TINYINT(1) DEFAULT 1,
      impressions INT DEFAULT 0,
      clicks INT DEFAULT 0,
      starts_at DATE NULL,
      ends_at DATE NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_ads_spot (spot, is_active, sort_order)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // Derive official website_url from institutional non-freemail emails in crm_leads where website_url is empty
  await pool.query(`
    UPDATE crm_leads
    SET website_url = CONCAT('https://', SUBSTRING_INDEX(LOWER(TRIM(email)), '@', -1))
    WHERE trim(coalesce(website_url,'')) = ''
      AND email LIKE '%@%.%'
      AND LOWER(email) NOT REGEXP '@(gmail|yahoo|rediffmail|hotmail|outlook|live|ymail|icloud)\\.'
  `);

  // Enrich well-known dental colleges & national clinic chains with verified official URLs & social channels
  const knownSocials = [
    ['Maulana Azad Institute', 'https://maids.delhi.gov.in', '', '', 'https://www.linkedin.com/school/maulana-azad-institute-of-dental-sciences/', ''],
    ['Manipal College of Dental Sciences', 'https://manipal.edu/mcods-manipal.html', 'https://www.instagram.com/manipal.mahe/', 'https://www.facebook.com/mahemanipal/', 'https://www.linkedin.com/school/manipal-academy-of-higher-education/', 'https://www.youtube.com/@MAHEManipal'],
    ['Saveetha Dental College', 'https://www.saveethadental.com', 'https://www.instagram.com/saveethadentalcollege/', 'https://www.facebook.com/SaveethaDentalCollege/', 'https://www.linkedin.com/school/saveetha-dental-college/', 'https://www.youtube.com/@SaveethaDentalCollege'],
    ['Clove Dental', 'https://clovedental.in', 'https://www.instagram.com/clovedental/', 'https://www.facebook.com/CloveDentalIndia/', 'https://www.linkedin.com/company/clove-dental/', 'https://www.youtube.com/@CloveDentalIndia'],
    ['Sabka Dentist', 'https://www.sabkadentist.com', 'https://www.instagram.com/sabkadentist/', 'https://www.facebook.com/sabkadentist/', 'https://www.linkedin.com/company/sabka-dentist/', 'https://www.youtube.com/@sabkadentist'],
    ['Apollo White Dental', 'https://www.apollowhitedental.com', 'https://www.instagram.com/apollowhitedental/', 'https://www.facebook.com/ApolloWhiteDental/', 'https://www.linkedin.com/company/apollo-white-dental/', ''],
  ];
  for (const [kw, web, ig, fb, li, yt] of knownSocials) {
    await pool.query(
      `UPDATE crm_leads
       SET website_url = IF(website_url='', ?, website_url),
           instagram_url = IF(instagram_url='', ?, instagram_url),
           facebook_url = IF(facebook_url='', ?, facebook_url),
           linkedin_url = IF(linkedin_url='', ?, linkedin_url),
           youtube_url = IF(youtube_url='', ?, youtube_url)
       WHERE name LIKE ?`,
      [web, ig, fb, li, yt, `%${kw}%`]
    );
  }

  // Seed Pan-India Manufacturers
  const mfgList = [
    ['Prevest DenPro Ltd.', 'Bari Brahmana, Jammu', 'Jammu and Kashmir', 'Indian Manufacturer', 'Composites, GIC, Etchants, Obturation, Bleaching, Root Canal Sealers', 'ISO 13485, CE, US FDA, CDSCO', 1, 'MOQ 50 Packs (OEM Ready)', 'Export & India Desk', '+91-1923-220400', 'info@prevestdenpro.com', 'https://www.prevestdenpro.com', 'https://www.instagram.com/prevestdenpro/', 'https://www.linkedin.com/company/prevest-denpro-limited/', 'https://www.youtube.com/@PrevestDenPro', 'NSE Listed Indian dental biomaterials leader exporting to 80+ countries.'],
    ['ICPA Health Products Ltd.', 'Ankleshwar / Mumbai', 'Gujarat', 'Indian Manufacturer', 'Topical Anesthetics (Nummit), Desensitizers, Mouthwashes, Toothpastes, Periodontal Packs', 'WHO-GMP, ISO 13485, CDSCO', 1, 'MOQ 100 Units', 'Institutional Sales', '+91-22-24372828', 'info@icpahealth.com', 'https://www.icpahealth.com', 'https://www.instagram.com/icpahealth/', 'https://www.linkedin.com/company/icpa-health-products-ltd/', '', 'Strong oral care & dental pharma line across India.'],
    ['GDC Fine Crafted Dental Pvt. Ltd.', 'Hoshiarpur', 'Punjab', 'OEM & Private Label', 'Extraction Forceps, Elevators, Surgical Curettes, Diagnostic Kits, Ortho Pliers', 'ISO 13485, CE, CDSCO', 1, 'MOQ 25 Instruments (Private Label)', 'OEM Desk', '+91-1882-222055', 'sales@gdcdental.com', 'https://www.gdcdental.com', 'https://www.instagram.com/gdcdental/', 'https://www.linkedin.com/company/gdc-fine-crafted-dental/', '', 'India’s largest stainless-steel dental hand instrument manufacturer.'],
    ['Prime Dental Products Pvt. Ltd.', 'Thane', 'Maharashtra', 'Indian Manufacturer', 'Restorative Composites, Zinc Phosphate, Eugenol, Alginate, Polishing Pastes', 'ISO 13485, CE, CDSCO', 1, 'MOQ 40 Boxes', 'Domestic B2B', '+91-22-25824500', 'sales@primedentalproducts.com', 'https://www.primedentalproducts.com', 'https://www.instagram.com/primedentalindia/', 'https://www.linkedin.com/company/prime-dental-products-pvt-ltd/', '', 'High-volume clinic restorative consumables maker.'],
    ['Pyrax Polymers', 'Roorkee', 'Uttarakhand', 'OEM & Private Label', 'Acrylic Denture Base, Teeth Sets, Modeling Wax, Alginate, Plaster & Stone', 'ISO 13485, CE, CDSCO', 1, 'MOQ 50 Packs', 'Factory Direct', '+91-1332-272399', 'info@pyraxpolymers.com', 'https://www.pyraxpolymers.com', '', 'https://www.linkedin.com/company/pyrax-polymers/', '', 'Leading Indian prosthodontic & lab consumables manufacturer.'],
    ['Confident Dental Equipments Pvt. Ltd.', 'Bengaluru', 'Karnataka', 'Equipment Manufacturer', 'Dental Chairs, OPG/CBCT X-Ray Units, Autoclaves, Compressors, RVG Sensors', 'ISO 13485, AERB, CE', 1, '1 Unit (Turnkey Clinic Setup)', 'Equipment Division', '+91-80-28361001', 'sales@confidentdental.com', 'https://www.confidentdental.com', 'https://www.instagram.com/confidentdental/', 'https://www.linkedin.com/company/confident-dental-equipments/', 'https://www.youtube.com/@ConfidentDental', 'Flagship Indian dental chair & imaging equipment manufacturer.'],
    ['Chesa Dental Care Services Ltd.', 'Bengaluru', 'Karnataka', 'Equipment Manufacturer', 'Dental Chairs, Microscopes, Intraoral Scanners, Class-B Autoclaves, Suction Units', 'ISO 13485, CE, CDSCO', 1, '1 Unit', 'B2B Desk', '+91-80-41128899', 'care@chesadentalcare.com', 'https://www.chesadentalcare.com', 'https://www.instagram.com/chesadentalcare/', 'https://www.linkedin.com/company/chesa-dental-care-services/', 'https://www.youtube.com/@chesadental', 'Strong pan-India service network for dental clinics & colleges.'],
    ['Unicorn DenMart Ltd.', 'New Delhi', 'Delhi', 'Equipment Manufacturer', 'Dental Chairs, Endomotors, Apex Locators, RVG, Scalers, Loupes', 'ISO 13485, CE, CDSCO', 0, '1 Unit / Dealer Slab', 'Delhi HQ', '+91-11-45507000', 'info@unicorndenmart.com', 'https://www.unicorndenmart.com', 'https://www.instagram.com/unicorndenmart/', 'https://www.linkedin.com/company/unicorn-denmart-limited/', 'https://www.youtube.com/@UnicornDenMart', 'Major Delhi NCR equipment & rotary importer/assembler.'],
    ['Samit Products', 'New Delhi', 'Delhi', 'OEM & Private Label', 'Carving Wax, Shellac Base Plates, Polishing Strips, Dental Plasters, Burs', 'ISO 9001, CDSCO', 1, 'MOQ 100 Packs (OEM)', 'Mayapuri Plant', '+91-11-28115432', 'info@samitproducts.com', 'https://www.samitproducts.com', '', '', '', 'High-velocity BDS student kit & prostho consumables manufacturer in Delhi.'],
    ['Waldent Innovations (OEM Partner Network)', 'Gurugram', 'Haryana', 'OEM & Private Label', 'Airrotors, Micromotors, Ultrasonic Scalers, LED Curing Lights, Endo Files, Consumables', 'ISO 13485, CE', 1, 'MOQ 20 Units', 'OEM Sourcing', '', '', 'https://www.waldent.com', 'https://www.instagram.com/waldent.official/', '', 'https://www.youtube.com/@Waldent', 'Benchmark private-label model across consumables & small equipment.'],
    ['Mani Medical India Pvt. Ltd.', 'New Delhi / Gurgaon', 'Haryana', 'Global Subsidiary', 'K-Files, H-Files, Diamond Burs, Carbides, Gates Glidden, Sutures', 'ISO 13485, CE, Japanese JIS', 0, 'Dealer Carton', 'India Office', '+91-11-41008000', '', 'https://www.mani.co.jp/en/', '', 'https://www.linkedin.com/company/mani-inc-/', '', 'Market leader in endodontic files & diamond burs across India.'],
    ['Septodont Healthcare India Pvt. Ltd.', 'Raigad / Mumbai', 'Maharashtra', 'Global Subsidiary', 'Lignospan, Septanest, Biodentine, Hemostatic Sponges, Needles', 'US FDA, CE, CDSCO', 0, 'Authorized Distributor', 'India Plant', '+91-22-61108000', '', 'https://www.septodont.co.in', 'https://www.instagram.com/septodontindia/', 'https://www.linkedin.com/company/septodont/', '', 'Pain management & endodontic bioceramics manufacturer with local plant.'],
    ['Dentsply Sirona India Pvt. Ltd.', 'Gurugram', 'Haryana', 'Global Subsidiary', 'ProTaper Gold, WaveOne, Aquasil, Prime&Bond, NeoSpectra, CEREC', 'ISO 13485, FDA, CE', 0, 'Authorized Tier', 'Gurugram HQ', '+91-124-4505000', '', 'https://www.dentsplysirona.com/en-in', 'https://www.instagram.com/dentsplysirona.india/', 'https://www.linkedin.com/company/dentsply-sirona/', 'https://www.youtube.com/@DentsplySironaIndia', 'Global dental leader in endo, restorative & digital CAD/CAM.'],
    ['3M India Oral Care', 'Bengaluru', 'Karnataka', 'Global Subsidiary', 'Filtek Z350 XT, Single Bond Universal, RelyX U200, Impregum, Ketac', 'ISO 13485, FDA, CE', 0, 'Authorized Tier', 'Bengaluru HQ', '+91-80-22231414', '', 'https://www.3mindia.in', '', 'https://www.linkedin.com/company/3m-india/', '', 'Gold standard composites, adhesives & crown-bridge cements.'],
    ['GC India Dental Pvt. Ltd.', 'Patancheru / Hyderabad', 'Telangana', 'Global Subsidiary', 'Fuji II, Fuji IX, Gold Label, G-Premio Bond, Exaflex,Coe-Pak', 'ISO 13485, CE', 0, 'Authorized Tier', 'Hyderabad Plant', '+91-40-23552200', '', 'https://www.gc.dental/india/', 'https://www.instagram.com/gcindiadental/', 'https://www.linkedin.com/company/gc-india-dental/', '', 'World-leading Glass Ionomer Cements (GIC) manufacturer with Indian facility.'],
    ['Ivoclar Vivadent India', 'Mumbai', 'Maharashtra', 'Global Subsidiary', 'Tetric N-Ceram, IPS e.max, Variolink, Bluephase, OptraDam', 'ISO 13485, CE, FDA', 0, 'Authorized Tier', 'Mumbai HQ', '+91-22-66810900', '', 'https://www.ivoclar.com/en_in', 'https://www.instagram.com/ivoclar.india/', 'https://www.linkedin.com/company/ivoclar-india/', '', 'Premium aesthetic composites & ceramic prosthetics manufacturer.'],
    ['Ruthinium Dental Products Pvt. Ltd.', 'Ahmedabad', 'Gujarat', 'Indian Manufacturer', 'Acrylic Teeth, Denture Base Resins, Cold Cure Acrylic, Separating Media', 'ISO 13485, CE', 1, 'MOQ 50 Sets', 'Gujarat Plant', '+91-79-25891122', 'info@ruthinium.in', 'https://www.ruthinium.in', '', 'https://www.linkedin.com/company/ruthinium-dental/', '', 'Indo-Italian acrylic teeth & lab materials manufacturer.'],
    ['Medicept Dental India', 'Bengaluru / Navi Mumbai', 'Maharashtra', 'OEM & Private Label', 'GIC Luting, Calcium Hydroxide, MTA, Composite Syringes, Etch Gel', 'ISO 13485, CE', 1, 'MOQ 50 Packs (Private Label)', 'Sales Desk', '', 'info@medicept.in', 'https://www.medicept.in', 'https://www.instagram.com/mediceptdental/', 'https://www.linkedin.com/company/medicept-dental/', '', 'High-margin value restorative materials manufacturer.'],
    ['Kids-e-Dental LLP', 'Mumbai', 'Maharashtra', 'Indian Manufacturer', 'Pediatric Stainless Steel Crowns, Zirconia Crowns, Space Maintainers, Pedo Files', 'ISO 13485, CDSCO', 1, 'MOQ 20 Boxes', 'Pedo Division', '+91-22-28901234', 'info@kidsedental.com', 'https://www.kidsedental.com', 'https://www.instagram.com/kidsedental/', 'https://www.linkedin.com/company/kids-e-dental/', 'https://www.youtube.com/@KidsEDental', 'India’s top pediatric dentistry specialty manufacturer.'],
    ['Oro Dental / Liberal Traders', 'New Delhi', 'Delhi', 'OEM & Private Label', 'Sterilization Pouches, Cotton Rolls, Suction Tips, Micro-Applicators, Barriers', 'ISO 9001, ISO 13485', 1, 'MOQ 100 Packs (OEM)', 'Delhi Hub', '+91-11-23674411', '', 'https://www.orodental.com', '', '', '', 'High-frequency daily clinic disposables & infection-control maker.'],
  ];

  for (const m of mfgList) {
    await pool.query(
      `INSERT INTO manufacturers
        (name, city, state, manufacturer_type, product_lines, certifications, oem_available, moq_note, contact_person, phone, email, website_url, instagram_url, linkedin_url, youtube_url, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         product_lines = VALUES(product_lines),
         certifications = VALUES(certifications),
         website_url = VALUES(website_url)`,
      m
    );
  }

  // Seed Competitors Directory (Dentalkart & Indian Medical/Dental Peers)
  const compList = [
    ['Dentalkart (VASA Denticity Ltd.)', 'Full-Line Marketplace', 'https://www.dentalkart.com', 'Gurugram, Haryana', 'Consumables, Endo, Ortho, Handpieces, Dental Chairs, Student Kits', 'Waldent, SuperEndo, Endoking, Waldent Alchem', 'Aggressive on own-brand OEM; MRP -15% to -45% on multi-pack slabs', 'Strongest SEO/brand recall, mobile app, 20k+ SKUs, Plus membership, Reward Coins', 'Mediverse can beat on NCR same-day delivery, zero-friction college batch kits & direct dealer rate contracts', 'https://www.instagram.com/dentalkart/', 'https://www.facebook.com/dentalkart/', 'https://www.linkedin.com/company/dentalkart/', 'https://www.youtube.com/@Dentalkart'],
    ['PinkBlue', 'Full-Line Marketplace', 'https://pinkblue.in', 'Bengaluru, Karnataka', 'Dental Consumables, Lab Supplies, Instruments, Ortho', 'PinkBlue Essentials', 'Standard B2B slab pricing; free delivery threshold ~₹2,000', 'Strong South India clinic penetration & fast repeat reorder UX', 'Weaker North/NCR express dispatch and fewer BDS student batch bundles', 'https://www.instagram.com/pinkblue.in/', 'https://www.facebook.com/pinkblue.in/', 'https://www.linkedin.com/company/pinkblue-supply-solutions/', ''],
    ['Medikabazaar', 'Hospital & Lab Supply', 'https://www.medikabazaar.com', 'Mumbai, Maharashtra', 'Hospital Equipment, ICU, Surgical Disposables, Dental Units', 'MedikaPro', 'Institutional tender & credit-led pricing', 'Massive hospital procurement footprint & Net-30/45 financing', 'Less specialized in granular BDS student kits & chairside dental consumables', 'https://www.instagram.com/medikabazaar/', 'https://www.facebook.com/medikabazaar/', 'https://www.linkedin.com/company/medikabazaar/', 'https://www.youtube.com/@Medikabazaar'],
    ['DentalBazaar', 'Consumables & Endo', 'https://www.dentalbazaar.com', 'Mumbai / Pune, Maharashtra', 'Endo Files, Composites, Impression Materials, Small Equipment', 'DB Select', 'Competitive on West India regional distribution', 'Good regional dealer network in Maharashtra & Gujarat', 'Older storefront UX & limited multi-select filtering / student kit customization', 'https://www.instagram.com/dentalbazaar/', 'https://www.facebook.com/dentalbazaar/', '', ''],
    ['DentalStall', 'Instruments & Ortho', 'https://www.dentalstall.com', 'New Delhi, Delhi', 'Surgical Instruments, Endodontics, Orthodontics, Burs', 'DS Instruments', 'Low-cost value pricing on instruments & student packs', 'Strong Chawri Bazar / Delhi wholesale pricing edge', 'Limited live AWB tracking, fewer automated GST invoice workflows', 'https://www.instagram.com/dentalstall/', 'https://www.facebook.com/dentalstall/', 'https://www.linkedin.com/company/dentalstall/', ''],
    ['Dental Avenue India', 'Dental & Medical Equipment', 'https://www.dentalavenue.in', 'Mumbai, Maharashtra', 'RVG Sensors, Dental Chairs, Autoclaves, Intraoral Cameras', 'Avenue Digital', 'Mid-premium equipment & warranty bundles', 'Strong technical installation & servicing team', 'Narrower consumables catalog compared to full-line marketplaces', 'https://www.instagram.com/dentalavenueindia/', '', 'https://www.linkedin.com/company/dental-avenue-india/', 'https://www.youtube.com/@DentalAvenueIndia'],
    ['Moglix Medical & Healthcare', 'Hospital & Lab Supply', 'https://www.moglix.com', 'Noida, Uttar Pradesh', 'PPE, Gloves, Autoclaves, Diagnostic Devices, Hospital Furniture', 'Moglix Pro', 'Bulk GST B2B enterprise invoicing & industrial rates', 'Huge enterprise logistics & corporate hospital procurement', 'Shallow dental-specific clinical catalog (endo/ortho/pedo)', 'https://www.instagram.com/moglix_official/', '', 'https://www.linkedin.com/company/moglix/', ''],
    ['Dentbay', 'Consumables & Endo', 'https://dentbay.in', 'Kochi / Kerala', 'Composites, Burs, Impression Materials, Clinic Consumables', '', 'Discounted South India courier rates', 'Quick WhatsApp ordering & South India reach', 'Smaller SKU depth (< 5,000 active SKUs)', 'https://www.instagram.com/dentbay/', '', '', ''],
    ['Industrybuying Medical', 'Hospital & Lab Supply', 'https://www.industrybuying.com', 'New Delhi, Delhi', 'Medical Equipment, Lab Instruments, Autoclaves, Safety PPE', '', 'B2B GST tax invoice focused', 'Strong B2B industrial buyer traffic', 'No dental specialty navigation or BDS/MDS clinical kits', '', '', 'https://www.linkedin.com/company/industrybuying/', ''],
    ['Unicorn DenMart Direct', 'Dental & Medical Equipment', 'https://www.unicorndenmart.com', 'New Delhi, Delhi', 'Dental Chairs, Scalers, Endomotors, Loupes, Lasers', 'Unicorn OEM', 'Equipment EMI & turnkey operatory pricing', 'High trust among senior practitioners for capital equipment', 'Not optimized for small daily consumables or individual student orders', 'https://www.instagram.com/unicorndenmart/', '', 'https://www.linkedin.com/company/unicorn-denmart-limited/', 'https://www.youtube.com/@UnicornDenMart'],
  ];

  for (const c of compList) {
    await pool.query(
      `INSERT INTO competitors
        (name, segment, website_url, headquarters, key_categories, private_labels, pricing_notes, strengths, gaps_opportunity, instagram_url, facebook_url, linkedin_url, youtube_url, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE
         segment = VALUES(segment),
         website_url = VALUES(website_url),
         key_categories = VALUES(key_categories),
         private_labels = VALUES(private_labels)`,
      c
    );
  }

  // Seed ads_config master toggle + per-spot switches in site_settings
  const defaultAdsCfg = {
    enabled: true,
    spots: {
      home_above_specialty: true,
      product_below_image: true,
      cart_below_items: true,
      orders_tracking: true,
      account_profile: true,
    },
  };
  await pool.query(
    'INSERT INTO site_settings (key_name, value_json) VALUES ("ads_config", ?) ON DUPLICATE KEY UPDATE value_json = value_json',
    [JSON.stringify(defaultAdsCfg)]
  );

  // Seed sample Partner Ads across all 5 placements (only if empty)
  const [[{ adCnt }]] = await pool.query('SELECT COUNT(*) AS adCnt FROM partner_ads');
  if (adCnt === 0) {
    const sampleAds = [
      ['Prevest DenPro', 'home_above_specialty', 'Prevest DenPro Clinical Bioceramics & Composites', 'Direct-from-factory fresh batches with extra 15% wholesale clinic slabs on Crysta & Fusion series.', 'Featured Manufacturer', '/hero-mediverse.jpg', 'Shop Prevest DenPro', '/shop?brand=Prevest%20DenPro', 1],
      ['GDC Fine Crafted', 'home_above_specialty', 'GDC Stainless Steel Surgical & Extraction Kits', 'Precision-balanced forceps, elevators & diagnostic sets trusted by 341 Indian dental colleges.', 'Partner Spotlight', '/hero-mediverse.jpg', 'Browse GDC Range', '/shop?brand=GDC', 2],
      ['3M Oral Care', 'home_above_specialty', '3M Filtek & RelyX Universal Restorative Deals', 'Unlock bulk clinic pricing on Filtek Z350 XT & Single Bond Universal with GST invoice.', 'Authorized Partner', '/hero-mediverse.jpg', 'Explore 3M Oral Care', '/shop?brand=3M', 3],
      ['Mani Inc.', 'product_below_image', 'Upgrade Your Endo Tray with Genuine Mani K-Files', 'Japanese stainless steel & NiTi flexibility — add Mani burs & files with your order.', 'Partner Pick', '', 'Shop Mani Endo', '/shop?brand=Mani', 1],
      ['ICPA Health', 'product_below_image', 'ICPA Nummit & Oral Care Clinic Essentials', 'Fast-moving topical anesthetics & desensitizing gels ready for same-day NCR dispatch.', 'Sponsored', '', 'View ICPA Products', '/shop?brand=ICPA', 2],
      ['Waldent', 'cart_below_items', 'Top Up Your Cart with Waldent Handpieces & Scalers', 'Save up to 35% on chairside airrotors, LED curing lights & sterilization pouches.', 'Partner Add-On', '', 'Browse Waldent Deals', '/shop?brand=Waldent', 1],
      ['Oro Dental', 'cart_below_items', 'Daily Infection Control: Gloves, Masks & Pouches', 'Stock up on clinic disposables and unlock Mediverse Express free dispatch.', 'Partner Spotlight', '', 'Shop Disposables', '/shop?maxPrice=199&inStock=1', 2],
      ['Confident Dental', 'orders_tracking', 'Planning a 2nd Operatory? Request Turnkey Chair Quote', 'Special Mediverse partner EMI & AERB-certified X-Ray/CBCT bundles for active buyers.', 'Equipment Partner', '', 'Get Chair Quote', '/clinics-and-hospitals', 1],
      ['Mediverse Plus', 'account_profile', 'Partner Perk: Priority Lab & Equipment Servicing', 'Exclusive annual maintenance & Prevest/GDC starter offers for Mediverse account holders.', 'Partner Privilege', '', 'Explore Student & Clinic Kits', '/student-kits', 1],
    ];
    for (const a of sampleAds) {
      await pool.query(
        'INSERT INTO partner_ads (partner_name, spot, title, subtitle, badge_text, image_url, cta_label, target_url, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)',
        a
      );
    }
  }

  console.log('Migration v5 complete!');
  process.exit(0);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
