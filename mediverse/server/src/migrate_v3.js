import { pool } from './db.js';

const V3_DDL = [
  `CREATE TABLE IF NOT EXISTS customer_addresses (
    id INT AUTO_INCREMENT PRIMARY KEY,
    customer_id INT NOT NULL,
    label VARCHAR(60) DEFAULT 'Home',
    recipient_name VARCHAR(150) NOT NULL,
    phone VARCHAR(40) NOT NULL,
    address_line TEXT NOT NULL,
    city VARCHAR(100) NOT NULL,
    state VARCHAR(100) NOT NULL,
    pincode VARCHAR(20) NOT NULL,
    is_default TINYINT(1) DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS reward_transactions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    customer_id INT NOT NULL,
    order_id INT NULL,
    points INT NOT NULL DEFAULT 0,
    tx_type ENUM('earned','redeemed','bonus') DEFAULT 'earned',
    description VARCHAR(255) DEFAULT '',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS return_requests (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_id INT NOT NULL,
    order_number VARCHAR(60) NOT NULL,
    customer_id INT NULL,
    reason VARCHAR(200) NOT NULL,
    resolution_type ENUM('Refund','Replacement') DEFAULT 'Replacement',
    comments TEXT,
    status ENUM('Requested','Approved','Picked Up','Refunded','Rejected') DEFAULT 'Requested',
    admin_note TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS support_tickets (
    id INT AUTO_INCREMENT PRIMARY KEY,
    ticket_no VARCHAR(40) NOT NULL UNIQUE,
    customer_id INT NULL,
    order_number VARCHAR(60) DEFAULT '',
    subject VARCHAR(220) NOT NULL,
    message TEXT NOT NULL,
    status ENUM('Open','In Progress','Resolved') DEFAULT 'Open',
    admin_reply TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

async function run() {
  for (const sql of V3_DDL) {
    await pool.query(sql);
  }

  // Safely add reward_points, membership_tier, referral_code to customers
  const [cols] = await pool.query("SHOW COLUMNS FROM customers");
  const colNames = new Set(cols.map((c) => c.Field));
  if (!colNames.has('reward_points')) {
    await pool.query('ALTER TABLE customers ADD COLUMN reward_points INT DEFAULT 100');
  }
  if (!colNames.has('membership_tier')) {
    await pool.query("ALTER TABLE customers ADD COLUMN membership_tier ENUM('Standard','Mediverse Plus') DEFAULT 'Standard'");
  }
  if (!colNames.has('referral_code')) {
    await pool.query("ALTER TABLE customers ADD COLUMN referral_code VARCHAR(40) DEFAULT ''");
  }

  // Populate referral codes & initial welcome bonus + default addresses for existing customers
  const [custs] = await pool.query('SELECT * FROM customers');
  for (const c of custs) {
    if (!c.referral_code) {
      const ref = `MV-REF-${String(c.id).padStart(3, '0')}${String(c.name || 'U').replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase()}`;
      await pool.query('UPDATE customers SET referral_code = ? WHERE id = ?', [ref, c.id]);
    }
    const [[{ rCnt }]] = await pool.query('SELECT COUNT(*) AS rCnt FROM reward_transactions WHERE customer_id = ?', [c.id]);
    if (rCnt === 0) {
      await pool.query(
        'INSERT INTO reward_transactions (customer_id, points, tx_type, description) VALUES (?, 100, "bonus", "Mediverse Welcome Reward Bonus")',
        [c.id]
      );
    }
    const [[{ aCnt }]] = await pool.query('SELECT COUNT(*) AS aCnt FROM customer_addresses WHERE customer_id = ?', [c.id]);
    if (aCnt === 0 && (c.address || c.city)) {
      await pool.query(
        'INSERT INTO customer_addresses (customer_id, label, recipient_name, phone, address_line, city, state, pincode, is_default) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)',
        [c.id, c.clinic_or_org ? 'Clinic' : 'Home', c.name, c.phone, c.address || c.city || 'Primary Address', c.city || 'New Delhi', c.state || 'Delhi', c.pincode || '110001']
      );
    }
  }

  console.log(`Migration v3 complete! Customers synced: ${custs.length}`);
  process.exit(0);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
