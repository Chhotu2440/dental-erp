CREATE TABLE IF NOT EXISTS site_settings (
  key_name VARCHAR(100) PRIMARY KEY,
  value_json LONGTEXT NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS staff_users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  phone VARCHAR(40) DEFAULT '',
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('super_admin','category_manager','sales_ops','billing_finance','warehouse_dispatch') NOT NULL DEFAULT 'sales_ops',
  permissions_json TEXT NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  clinic_or_org VARCHAR(200) DEFAULT '',
  customer_type ENUM('individual','student','dentist','clinic','hospital','college','distributor') DEFAULT 'individual',
  phone VARCHAR(40) NOT NULL,
  email VARCHAR(160) DEFAULT '',
  password_hash VARCHAR(255) DEFAULT '',
  gstin VARCHAR(30) DEFAULT '',
  city VARCHAR(100) DEFAULT '',
  state VARCHAR(100) DEFAULT '',
  pincode VARCHAR(20) DEFAULT '',
  address TEXT,
  credit_limit DECIMAL(12,2) DEFAULT 0,
  reward_points INT DEFAULT 100,
  membership_tier VARCHAR(60) DEFAULT 'Standard',
  referral_code VARCHAR(40) DEFAULT '',
  is_active TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_cust_phone (phone),
  INDEX idx_cust_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(180) NOT NULL UNIQUE,
  slug VARCHAR(200) NOT NULL UNIQUE,
  level TINYINT DEFAULT 1,
  sku_count INT DEFAULT 0,
  image_url TEXT,
  seo_title VARCHAR(255) DEFAULT '',
  seo_description TEXT,
  sort_order INT DEFAULT 0,
  is_featured TINYINT(1) DEFAULT 0,
  is_active TINYINT(1) DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS brands (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(180) NOT NULL UNIQUE,
  slug VARCHAR(200) NOT NULL UNIQUE,
  sku_count INT DEFAULT 0,
  logo_url VARCHAR(500) DEFAULT '',
  is_inhouse TINYINT(1) DEFAULT 0,
  is_international TINYINT(1) DEFAULT 0,
  top_category VARCHAR(180) DEFAULT '',
  seo_description TEXT,
  is_featured TINYINT(1) DEFAULT 0,
  is_active TINYINT(1) DEFAULT 1,
  INDEX idx_brand_featured (is_featured, sku_count)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS products (
  product_id BIGINT PRIMARY KEY,
  sku VARCHAR(120) NOT NULL,
  slug VARCHAR(260) NOT NULL UNIQUE,
  name VARCHAR(500) NOT NULL,
  master_category VARCHAR(120) DEFAULT '',
  clinical_activity VARCHAR(180) DEFAULT '',
  l1_category VARCHAR(180) DEFAULT '',
  l2_category VARCHAR(180) DEFAULT '',
  leaf_category VARCHAR(180) DEFAULT '',
  brand_name VARCHAR(180) DEFAULT '',
  is_inhouse TINYINT(1) DEFAULT 0,
  is_anchor TINYINT(1) DEFAULT 0,
  is_oem_target TINYINT(1) DEFAULT 0,
  mrp DECIMAL(12,2) DEFAULT 0,
  selling_price DECIMAL(12,2) DEFAULT 0,
  discount_pct DECIMAL(6,2) DEFAULT 0,
  price_excl_tax DECIMAL(12,2) DEFAULT 0,
  gst_pct DECIMAL(5,2) DEFAULT 5,
  tier_prices_json LONGTEXT,
  institute_price DECIMAL(12,2) DEFAULT 0,
  is_in_stock TINYINT(1) DEFAULT 1,
  stock_qty INT DEFAULT 50,
  dispatch_days INT DEFAULT 2,
  express_delivery TINYINT(1) DEFAULT 0,
  is_cod TINYINT(1) DEFAULT 1,
  returnable_days INT DEFAULT 7,
  warranty_duration VARCHAR(120) DEFAULT '',
  weight_g DECIMAL(10,2) DEFAULT 0,
  rating_avg DECIMAL(3,2) DEFAULT 4.5,
  rating_count INT DEFAULT 0,
  short_description TEXT,
  description_html LONGTEXT,
  features_json LONGTEXT,
  specs_json LONGTEXT,
  packaging TEXT,
  directions_to_use TEXT,
  manufacturer_info TEXT,
  image_url TEXT,
  gallery_json LONGTEXT,
  video_urls_json TEXT,
  meta_title VARCHAR(255) DEFAULT '',
  meta_description TEXT,
  meta_keywords TEXT,
  is_active TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_prod_sku (sku),
  INDEX idx_prod_l1 (l1_category),
  INDEX idx_prod_brand (brand_name),
  INDEX idx_prod_act (clinical_activity),
  INDEX idx_prod_anchor (is_anchor, is_in_stock, selling_price),
  INDEX idx_prod_oem (is_oem_target),
  INDEX idx_prod_active (is_active, is_in_stock),
  FULLTEXT INDEX ft_prod_search (name, sku, brand_name, l1_category, l2_category, clinical_activity)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS coupons (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(60) NOT NULL UNIQUE,
  description VARCHAR(255) DEFAULT '',
  discount_type ENUM('percent','flat') NOT NULL DEFAULT 'percent',
  discount_value DECIMAL(10,2) NOT NULL DEFAULT 0,
  min_order_amount DECIMAL(12,2) DEFAULT 0,
  max_discount DECIMAL(12,2) DEFAULT 0,
  usage_limit INT DEFAULT 1000,
  used_count INT DEFAULT 0,
  valid_until DATE NULL,
  is_active TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_number VARCHAR(60) NOT NULL UNIQUE,
  customer_id INT NULL,
  customer_name VARCHAR(160) NOT NULL,
  clinic_name VARCHAR(200) DEFAULT '',
  phone VARCHAR(40) NOT NULL,
  email VARCHAR(160) DEFAULT '',
  gstin VARCHAR(30) DEFAULT '',
  shipping_address TEXT NOT NULL,
  city VARCHAR(100) NOT NULL,
  state VARCHAR(100) NOT NULL,
  pincode VARCHAR(20) NOT NULL,
  subtotal_ex_gst DECIMAL(12,2) NOT NULL DEFAULT 0,
  gst_total DECIMAL(12,2) NOT NULL DEFAULT 0,
  shipping_fee DECIMAL(10,2) NOT NULL DEFAULT 0,
  discount_total DECIMAL(10,2) NOT NULL DEFAULT 0,
  coupon_code VARCHAR(60) DEFAULT '',
  grand_total DECIMAL(12,2) NOT NULL DEFAULT 0,
  payment_method ENUM('COD','UPI','NEFT/RTGS','Net-15 Credit') NOT NULL DEFAULT 'COD',
  payment_status ENUM('Pending','Paid','Partially Paid','Refunded') NOT NULL DEFAULT 'Pending',
  order_status ENUM('Placed','Confirmed','Packed','Shipped','Out for Delivery','Delivered','Cancelled') NOT NULL DEFAULT 'Placed',
  assigned_staff_id INT NULL,
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_ord_status (order_status, created_at),
  INDEX idx_ord_phone (phone),
  FOREIGN KEY (assigned_staff_id) REFERENCES staff_users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  product_id BIGINT NULL,
  sku VARCHAR(120) NOT NULL,
  product_name VARCHAR(500) NOT NULL,
  qty INT NOT NULL DEFAULT 1,
  unit_price_incl_gst DECIMAL(12,2) NOT NULL DEFAULT 0,
  unit_price_ex_gst DECIMAL(12,2) NOT NULL DEFAULT 0,
  gst_pct DECIMAL(5,2) NOT NULL DEFAULT 5,
  tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  line_total DECIMAL(12,2) NOT NULL DEFAULT 0,
  batch_no VARCHAR(80) DEFAULT '',
  expiry_date VARCHAR(40) DEFAULT '',
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS invoices (
  id INT AUTO_INCREMENT PRIMARY KEY,
  invoice_number VARCHAR(60) NOT NULL UNIQUE,
  order_id INT NOT NULL UNIQUE,
  invoice_date DATE NOT NULL,
  due_date DATE NOT NULL,
  place_of_supply VARCHAR(120) NOT NULL,
  is_igst TINYINT(1) NOT NULL DEFAULT 0,
  taxable_value DECIMAL(12,2) NOT NULL DEFAULT 0,
  cgst_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  sgst_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  igst_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  total_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  status ENUM('Issued','Paid','Void') NOT NULL DEFAULT 'Issued',
  created_by_staff_id INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by_staff_id) REFERENCES staff_users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS deliveries (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL UNIQUE,
  courier_partner VARCHAR(120) DEFAULT 'Mediverse Express NCR',
  awb_number VARCHAR(120) DEFAULT '',
  dispatch_warehouse VARCHAR(120) DEFAULT 'Okhla Central Hub, New Delhi',
  dispatched_at DATETIME NULL,
  expected_delivery DATE NULL,
  delivered_at DATETIME NULL,
  delivery_status ENUM('Pending Dispatch','Dispatched','In Transit','Out for Delivery','Delivered','RTO') NOT NULL DEFAULT 'Pending Dispatch',
  tracking_notes TEXT,
  updated_by_staff_id INT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  FOREIGN KEY (updated_by_staff_id) REFERENCES staff_users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS crm_leads (
  id INT AUTO_INCREMENT PRIMARY KEY,
  source_type ENUM('clinic','hospital','college','inquiry') NOT NULL DEFAULT 'clinic',
  name VARCHAR(255) NOT NULL,
  city VARCHAR(120) DEFAULT '',
  state VARCHAR(120) DEFAULT '',
  phone VARCHAR(80) DEFAULT '',
  email VARCHAR(160) DEFAULT '',
  notes TEXT,
  stage ENUM('Prospected','Contacted','Quoted','Active Buyer','Closed') NOT NULL DEFAULT 'Prospected',
  assigned_staff_id INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_leads_type_state (source_type, state, city),
  FOREIGN KEY (assigned_staff_id) REFERENCES staff_users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS activity_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  staff_id INT NULL,
  staff_name VARCHAR(120) DEFAULT 'System',
  action VARCHAR(120) NOT NULL,
  entity_type VARCHAR(80) DEFAULT '',
  entity_id VARCHAR(80) DEFAULT '',
  details TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS kit_bundles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(140) NOT NULL UNIQUE,
  title VARCHAR(220) NOT NULL,
  audience VARCHAR(64) NOT NULL DEFAULT 'bds_1',
  subtitle VARCHAR(300) DEFAULT '',
  badge_text VARCHAR(80) DEFAULT '',
  discount_pct DECIMAL(5,2) DEFAULT 8,
  image_url VARCHAR(500) DEFAULT '',
  sort_order INT DEFAULT 0,
  items_json LONGTEXT NOT NULL,
  is_active TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product_reviews (
  id INT AUTO_INCREMENT PRIMARY KEY,
  product_id BIGINT NOT NULL,
  reviewer_name VARCHAR(140) NOT NULL,
  clinic_or_city VARCHAR(160) DEFAULT '',
  rating TINYINT NOT NULL DEFAULT 5,
  title VARCHAR(200) DEFAULT '',
  comment TEXT,
  is_approved TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quote_requests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  product_id BIGINT NULL,
  product_name VARCHAR(255) DEFAULT '',
  requester_name VARCHAR(160) NOT NULL,
  organization VARCHAR(200) DEFAULT '',
  phone VARCHAR(60) NOT NULL,
  city VARCHAR(120) DEFAULT '',
  qty_requested INT DEFAULT 1,
  notes TEXT,
  quoted_unit_price DECIMAL(12,2) DEFAULT 0,
  status VARCHAR(60) DEFAULT 'Open',
  staff_reply TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_addresses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  customer_id INT NOT NULL,
  label VARCHAR(60) DEFAULT 'Home',
  recipient_name VARCHAR(150) NOT NULL,
  phone VARCHAR(40) NOT NULL,
  address_line TEXT NOT NULL,
  city VARCHAR(120) NOT NULL,
  state VARCHAR(120) DEFAULT 'Delhi',
  pincode VARCHAR(20) NOT NULL,
  is_default TINYINT(1) DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reward_transactions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  customer_id INT NOT NULL,
  order_id INT NULL,
  points INT NOT NULL,
  tx_type VARCHAR(40) DEFAULT 'earned',
  description VARCHAR(255) DEFAULT '',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS return_requests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  order_number VARCHAR(60) NOT NULL,
  customer_id INT NOT NULL,
  reason VARCHAR(200) NOT NULL,
  resolution_type VARCHAR(60) DEFAULT 'Replacement',
  comments TEXT,
  status VARCHAR(60) DEFAULT 'Requested',
  admin_note TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS support_tickets (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ticket_no VARCHAR(60) NOT NULL UNIQUE,
  customer_id INT NOT NULL,
  order_number VARCHAR(60) DEFAULT '',
  subject VARCHAR(200) NOT NULL,
  message TEXT NOT NULL,
  status VARCHAR(60) DEFAULT 'Open',
  admin_reply TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


CREATE TABLE IF NOT EXISTS dealers (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS purchase_orders (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  contact VARCHAR(160) NOT NULL UNIQUE,
  channel VARCHAR(40) DEFAULT 'email',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
