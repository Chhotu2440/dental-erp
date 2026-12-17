import jwt from 'jsonwebtoken';
import { pool } from '../db.js';

const JWT_SECRET = process.env.JWT_SECRET || 'mediverse_dental_jwt_2026_prod_key_9f8e7d6c';

export function signToken(payload, expiresIn = '7d') {
  return jwt.sign(payload, JWT_SECRET, { expiresIn });
}

export function optionalCustomerId(req) {
  try {
    const hdr = req.headers.authorization || '';
    const token = hdr.startsWith('Bearer ') ? hdr.slice(7) : '';
    if (!token) return null;
    const decoded = jwt.verify(token, JWT_SECRET);
    return decoded?.type === 'customer' ? Number(decoded.id) : null;
  } catch {
    return null;
  }
}

export function requireStaff(requiredPerm = null) {
  return async (req, res, next) => {
    try {
      const hdr = req.headers.authorization || '';
      const token = hdr.startsWith('Bearer ') ? hdr.slice(7) : '';
      if (!token) return res.status(401).json({ error: 'Authentication required' });

      const decoded = jwt.verify(token, JWT_SECRET);
      if (decoded.type !== 'staff') return res.status(403).json({ error: 'Staff access required' });

      const [rows] = await pool.query(
        'SELECT id, name, email, role, permissions_json, is_active FROM staff_users WHERE id = ? LIMIT 1',
        [decoded.id]
      );
      if (!rows.length || !rows[0].is_active) {
        return res.status(401).json({ error: 'Account inactive or not found' });
      }
      const staff = {
        ...rows[0],
        permissions: JSON.parse(rows[0].permissions_json || '[]'),
      };
      if (requiredPerm && staff.role !== 'super_admin' && !staff.permissions.includes(requiredPerm)) {
        return res.status(403).json({ error: `Permission denied (${requiredPerm})` });
      }
      req.staff = staff;
      next();
    } catch {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
  };
}

export function requireCustomer() {
  return async (req, res, next) => {
    try {
      const hdr = req.headers.authorization || '';
      const token = hdr.startsWith('Bearer ') ? hdr.slice(7) : '';
      if (!token) return res.status(401).json({ error: 'Clinic login required' });

      const decoded = jwt.verify(token, JWT_SECRET);
      if (decoded.type !== 'customer') return res.status(403).json({ error: 'Customer account required' });

      const [rows] = await pool.query(
        'SELECT id, name, clinic_or_org, customer_type, phone, email, gstin, city, state, pincode, address, credit_limit, reward_points, membership_tier, referral_code, is_active FROM customers WHERE id = ? LIMIT 1',
        [decoded.id]
      );
      if (!rows.length || !rows[0].is_active) {
        return res.status(401).json({ error: 'Customer account inactive' });
      }
      req.customer = rows[0];
      next();
    } catch {
      return res.status(401).json({ error: 'Invalid or expired session' });
    }
  };
}

export async function logActivity(staff, action, entityType = '', entityId = '', details = '') {
  try {
    await pool.query(
      'INSERT INTO activity_logs (staff_id, staff_name, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?, ?)',
      [staff?.id || null, staff?.name || 'System', action, String(entityType), String(entityId), String(details).slice(0, 1000)]
    );
  } catch {
    // Non-blocking audit log
  }
}
