import express from 'express';
import bcrypt from 'bcryptjs';
import { pool } from '../db.js';
import { signToken, requireStaff, logActivity } from '../middleware/auth.js';

const router = express.Router();

router.post('/staff-login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });

    const [rows] = await pool.query('SELECT * FROM staff_users WHERE email = ? LIMIT 1', [String(email).trim().toLowerCase()]);
    if (!rows.length || !rows[0].is_active) {
      return res.status(401).json({ error: 'Invalid credentials or inactive account' });
    }
    const user = rows[0];
    const ok = await bcrypt.compare(String(password), user.password_hash);
    if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

    await pool.query('UPDATE staff_users SET last_login_at = NOW() WHERE id = ?', [user.id]);
    const token = signToken({ id: user.id, role: user.role, type: 'staff' });
    await logActivity(user, 'STAFF_LOGIN', 'staff_users', user.id, `Logged in (${user.role})`);

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        permissions: JSON.parse(user.permissions_json || '[]'),
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/me', requireStaff(), (req, res) => {
  res.json({ user: req.staff });
});

router.post('/customer-register', async (req, res) => {
  try {
    const { name, clinic_or_org = '', customer_type = 'individual', phone, email = '', password, gstin = '', city = '', state = '', pincode = '', address = '' } = req.body || {};
    if (!name || !phone || !password) return res.status(400).json({ error: 'Name, phone, and password are required' });

    const allowedTypes = new Set(['individual', 'student', 'dentist', 'clinic', 'hospital', 'college', 'distributor']);
    const cleanType = allowedTypes.has(customer_type) ? customer_type : 'individual';

    const [existing] = await pool.query('SELECT id FROM customers WHERE phone = ? OR (email != "" AND email = ?) LIMIT 1', [phone.trim(), email.trim().toLowerCase()]);
    if (existing.length) return res.status(409).json({ error: 'Account already exists with this phone or email' });

    const hash = await bcrypt.hash(String(password), 10);
    const [result] = await pool.query(
      `INSERT INTO customers (name, clinic_or_org, customer_type, phone, email, password_hash, gstin, city, state, pincode, address, reward_points)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 100)`,
      [name.trim(), clinic_or_org.trim(), cleanType, phone.trim(), email.trim().toLowerCase(), hash, gstin.trim().toUpperCase(), city.trim(), state.trim(), pincode.trim(), address.trim()]
    );
    const ref = `MV-REF-${String(result.insertId).padStart(3, '0')}${name.replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase() || 'MV'}`;
    await pool.query('UPDATE customers SET referral_code = ? WHERE id = ?', [ref, result.insertId]);
    await pool.query('INSERT INTO reward_transactions (customer_id, points, tx_type, description) VALUES (?, 100, "bonus", "Mediverse Welcome Reward Bonus")', [result.insertId]);
    if (address.trim() || city.trim()) {
      await pool.query(
        'INSERT INTO customer_addresses (customer_id, label, recipient_name, phone, address_line, city, state, pincode, is_default) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)',
        [result.insertId, clinic_or_org ? 'Clinic' : 'Home', name.trim(), phone.trim(), address.trim() || city.trim(), city.trim() || 'Delhi', state.trim() || 'Delhi', pincode.trim() || '110001']
      );
    }
    const token = signToken({ id: result.insertId, type: 'customer' });
    res.status(201).json({
      token,
      customer: { id: result.insertId, name, clinic_or_org, customer_type: cleanType, phone, email, gstin, city, state, pincode, address, credit_limit: 0, reward_points: 100, membership_tier: 'Standard', referral_code: ref },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/customer-login', async (req, res) => {
  try {
    const { identifier, password } = req.body || {};
    if (!identifier || !password) return res.status(400).json({ error: 'Phone/email and password are required' });

    const idClean = String(identifier).trim().toLowerCase();
    const [rows] = await pool.query('SELECT * FROM customers WHERE (phone = ? OR LOWER(email) = ?) AND is_active = 1 LIMIT 1', [idClean, idClean]);
    if (!rows.length || !rows[0].password_hash) return res.status(401).json({ error: 'Invalid login credentials' });

    const ok = await bcrypt.compare(String(password), rows[0].password_hash);
    if (!ok) return res.status(401).json({ error: 'Invalid login credentials' });

    const c = rows[0];
    const token = signToken({ id: c.id, type: 'customer' });
    res.json({
      token,
      customer: {
        id: c.id, name: c.name, clinic_or_org: c.clinic_or_org, customer_type: c.customer_type,
        phone: c.phone, email: c.email, gstin: c.gstin, city: c.city, state: c.state,
        pincode: c.pincode, address: c.address, credit_limit: c.credit_limit,
        reward_points: c.reward_points ?? 100, membership_tier: c.membership_tier || 'Standard', referral_code: c.referral_code || '',
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
