import express from 'express';
import bcrypt from 'bcryptjs';
import { pool } from '../db.js';
import { requireStaff, logActivity } from '../middleware/auth.js';

const router = express.Router();

function slugifyText(v, fallback = 'item') {
  return String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 130) || fallback;
}

function parseJsonArray(v) {
  try {
    const arr = typeof v === 'string' ? JSON.parse(v) : v;
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

// Dashboard Analytics + Charts Data
router.get('/dashboard', requireStaff('dashboard'), async (req, res) => {
  try {
    const [[prodStats]] = await pool.query(
      'SELECT COUNT(*) AS total, SUM(is_in_stock=1) AS in_stock, SUM(stock_qty<=10 AND is_active=1) AS low_stock, SUM(is_anchor=1) AS anchor_cnt, SUM(is_oem_target=1) AS oem_cnt FROM products WHERE is_active=1'
    );
    const [[ordStats]] = await pool.query(
      "SELECT COUNT(*) AS total_orders, COALESCE(SUM(CASE WHEN order_status!='Cancelled' THEN grand_total ELSE 0 END), 0) AS revenue, COALESCE(SUM(CASE WHEN order_status!='Cancelled' THEN gst_total ELSE 0 END), 0) AS gst_collected, SUM(order_status IN ('Placed','Confirmed','Packed')) AS pending_dispatch FROM orders"
    );
    const [[invStats]] = await pool.query("SELECT COUNT(*) AS total_invoices, SUM(status='Paid') AS paid_invoices, COALESCE(SUM(CASE WHEN status='Issued' THEN total_amount ELSE 0 END),0) AS receivables FROM invoices");
    const [[leadStats]] = await pool.query('SELECT COUNT(*) AS total_leads, SUM(stage="Active Buyer") AS active_buyers FROM crm_leads');
    const [[staffStats]] = await pool.query('SELECT COUNT(*) AS active_staff FROM staff_users WHERE is_active=1');
    const [[quoteStats]] = await pool.query("SELECT COUNT(*) AS open_quotes FROM quote_requests WHERE status='Open'");
    const [[custStats]] = await pool.query('SELECT COUNT(*) AS registered_customers FROM customers');

    const [dailySeries] = await pool.query(
      `SELECT DATE_FORMAT(created_at, '%d %b') AS day_label, COUNT(*) AS orders_cnt, COALESCE(SUM(grand_total),0) AS gmv
       FROM orders WHERE order_status!='Cancelled' GROUP BY DATE(created_at), day_label ORDER BY DATE(created_at) DESC LIMIT 7`
    );
    const [topCategories] = await pool.query(
      "SELECT l1_category AS name, COUNT(*) AS sku_cnt, ROUND(AVG(selling_price),0) AS avg_price FROM products WHERE is_active=1 AND l1_category!='' GROUP BY l1_category ORDER BY sku_cnt DESC LIMIT 6"
    );
    const [recentOrders] = await pool.query(
      `SELECT o.*, d.delivery_status, d.awb_number, i.invoice_number
       FROM orders o LEFT JOIN deliveries d ON d.order_id=o.id LEFT JOIN invoices i ON i.order_id=o.id
       ORDER BY o.id DESC LIMIT 8`
    );
    const [logs] = await pool.query('SELECT * FROM activity_logs ORDER BY id DESC LIMIT 12');

    res.json({
      prodStats, ordStats, invStats, leadStats, staffStats, quoteStats, custStats,
      dailySeries: dailySeries.reverse(), topCategories, recentOrders, logs,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Products CRUD
router.get('/products', requireStaff('products'), async (req, res) => {
  try {
    const { q = '', filter = '', page = '1', limit = '30' } = req.query;
    const where = ['1=1'];
    const params = [];
    if (String(q).trim()) {
      const like = `%${String(q).trim()}%`;
      where.push('(name LIKE ? OR sku LIKE ? OR brand_name LIKE ? OR l1_category LIKE ?)');
      params.push(like, like, like, like);
    }
    const splitCsv = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
    const activeFlags = splitCsv(filter);
    const flagClauses = [];
    if (activeFlags.includes('anchor')) flagClauses.push('is_anchor=1');
    if (activeFlags.includes('oem')) flagClauses.push('is_oem_target=1');
    if (activeFlags.includes('low_stock')) flagClauses.push('stock_qty <= 10');
    if (activeFlags.includes('inactive')) flagClauses.push('is_active=0');
    if (flagClauses.length) where.push(`(${flagClauses.join(' OR ')})`);

    const pg = Math.max(1, parseInt(String(page), 10) || 1);
    const lim = Math.min(100, Math.max(1, parseInt(String(limit), 10) || 30));
    const wSql = where.join(' AND ');
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM products WHERE ${wSql}`, params);
    const [items] = await pool.query(
      `SELECT product_id, sku, slug, name, brand_name, l1_category, clinical_activity, short_description, mrp, selling_price, discount_pct, gst_pct, tier_prices_json, is_in_stock, stock_qty, is_anchor, is_oem_target, is_active, image_url, meta_title, meta_description
       FROM products WHERE ${wSql} ORDER BY updated_at DESC, product_id DESC LIMIT ? OFFSET ?`,
      [...params, lim, (pg - 1) * lim]
    );
    res.json({ items, pagination: { total, page: pg, limit: lim, totalPages: Math.max(1, Math.ceil(total / lim)) } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/products', requireStaff('products'), async (req, res) => {
  try {
    const { sku, name, brand_name = '', l1_category = 'General Dentistry', clinical_activity = 'General / Multi-Specialty', mrp, selling_price, gst_pct = 5, stock_qty = 100, is_in_stock = 1, is_anchor = 0, is_oem_target = 0, short_description = '', tier_prices_json = '[]', image_url = '', meta_title = '', meta_description = '' } = req.body || {};
    if (!sku || !name) return res.status(400).json({ error: 'SKU and Product Name are required' });

    const [[{ maxId }]] = await pool.query('SELECT COALESCE(MAX(product_id), 100000) AS maxId FROM products');
    const newId = Number(maxId) + 1;
    const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 150)}-${newId}`;
    const m = Number(mrp || selling_price || 0);
    const sp = Number(selling_price || m);
    const gst = Number(gst_pct || 5);
    const disc = m > sp ? +(((m - sp) / m) * 100).toFixed(2) : 0;
    const spEx = +(sp / (1 + gst / 100)).toFixed(2);
    const tierStr = typeof tier_prices_json === 'string' ? tier_prices_json : JSON.stringify(Array.isArray(tier_prices_json) ? tier_prices_json : []);

    await pool.query(
      `INSERT INTO products (product_id, sku, slug, name, brand_name, l1_category, clinical_activity, mrp, selling_price, discount_pct, price_excl_tax, gst_pct, tier_prices_json, stock_qty, is_in_stock, is_anchor, is_oem_target, short_description, image_url, meta_title, meta_description, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [newId, sku.trim(), slug, name.trim(), brand_name.trim(), l1_category, clinical_activity, m, sp, disc, spEx, gst, tierStr, Number(stock_qty), is_in_stock ? 1 : 0, is_anchor ? 1 : 0, is_oem_target ? 1 : 0, short_description, image_url, meta_title || name, meta_description || short_description]
    );
    await logActivity(req.staff, 'CREATE_PRODUCT', 'products', newId, `${sku} - ${name}`);
    res.status(201).json({ product_id: newId, slug });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/products/:id', requireStaff('products'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { name, sku, brand_name, l1_category, clinical_activity = '', short_description = '', image_url = '', tier_prices_json = '[]', mrp, selling_price, gst_pct, stock_qty, is_in_stock, is_anchor, is_oem_target, is_active, meta_title, meta_description } = req.body || {};
    const m = Number(mrp || 0);
    const sp = Number(selling_price || 0);
    const gst = Number(gst_pct || 5);
    const disc = m > sp && m > 0 ? +(((m - sp) / m) * 100).toFixed(2) : 0;
    const spEx = +(sp / (1 + gst / 100)).toFixed(2);
    const tierStr = typeof tier_prices_json === 'string' ? tier_prices_json : JSON.stringify(Array.isArray(tier_prices_json) ? tier_prices_json : []);

    await pool.query(
      `UPDATE products SET name=?, sku=?, brand_name=?, l1_category=?, clinical_activity=?, short_description=?, image_url=?, tier_prices_json=?, mrp=?, selling_price=?, discount_pct=?, price_excl_tax=?, gst_pct=?, stock_qty=?, is_in_stock=?, is_anchor=?, is_oem_target=?, is_active=?, meta_title=?, meta_description=? WHERE product_id=?`,
      [name, sku, brand_name, l1_category, clinical_activity, short_description, image_url, tierStr, m, sp, disc, spEx, gst, Number(stock_qty), is_in_stock ? 1 : 0, is_anchor ? 1 : 0, is_oem_target ? 1 : 0, is_active ? 1 : 0, meta_title || name, meta_description || '', id]
    );
    await logActivity(req.staff, 'UPDATE_PRODUCT', 'products', id, `${sku} updated (₹${sp}, qty=${stock_qty})`);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/products/bulk-update', requireStaff('products'), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows.slice(0, 500) : [];
    if (!rows.length) return res.status(400).json({ error: 'No SKU update rows provided' });
    await conn.beginTransaction();
    let updated = 0;
    const notFound = [];
    for (const r of rows) {
      const sku = String(r.sku || '').trim();
      if (!sku) continue;
      const [found] = await conn.query('SELECT product_id, mrp, selling_price, gst_pct, stock_qty FROM products WHERE UPPER(sku)=UPPER(?) LIMIT 1', [sku]);
      if (!found.length) {
        notFound.push(sku);
        continue;
      }
      const p = found[0];
      const sp = Number(r.selling_price) > 0 ? Number(r.selling_price) : Number(p.selling_price);
      const qty = r.stock_qty !== undefined && r.stock_qty !== '' && Number.isFinite(Number(r.stock_qty)) ? Math.max(0, Number(r.stock_qty)) : Number(p.stock_qty);
      const m = Number(p.mrp || sp);
      const gst = Number(p.gst_pct || 5);
      const disc = m > sp && m > 0 ? +(((m - sp) / m) * 100).toFixed(2) : 0;
      const spEx = +(sp / (1 + gst / 100)).toFixed(2);
      await conn.query(
        'UPDATE products SET selling_price=?, price_excl_tax=?, discount_pct=?, stock_qty=?, is_in_stock=? WHERE product_id=?',
        [sp, spEx, disc, qty, qty > 0 ? 1 : 0, p.product_id]
      );
      updated += 1;
    }
    await conn.commit();
    await logActivity(req.staff, 'BULK_STOCK_UPDATE', 'products', `${updated} SKUs`, `Updated ${updated} SKUs, missing ${notFound.length}`);
    res.json({ updated, notFound });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: err.message });
  } finally {
    conn.release();
  }
});

// Orders + Manual POS Order Creation
router.get('/orders', requireStaff('orders'), async (req, res) => {
  try {
    const { status = '', q = '' } = req.query;
    const where = ['1=1'];
    const params = [];
    const statuses = String(status || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (statuses.length) {
      where.push('o.order_status IN (?)');
      params.push(statuses);
    }
    if (String(q).trim()) {
      const like = `%${String(q).trim()}%`;
      where.push('(o.order_number LIKE ? OR o.customer_name LIKE ? OR o.clinic_name LIKE ? OR o.phone LIKE ?)');
      params.push(like, like, like, like);
    }
    const [orders] = await pool.query(
      `SELECT o.*, d.delivery_status, d.courier_partner, d.awb_number, d.expected_delivery, d.tracking_notes,
              i.id AS invoice_id, i.invoice_number, i.status AS invoice_status, s.name AS staff_name
       FROM orders o
       LEFT JOIN deliveries d ON d.order_id = o.id
       LEFT JOIN invoices i ON i.order_id = o.id
       LEFT JOIN staff_users s ON s.id = o.assigned_staff_id
       WHERE ${where.join(' AND ')}
       ORDER BY o.id DESC LIMIT 200`,
      params
    );
    res.json({ orders });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/orders', requireStaff('orders'), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { customer_name, clinic_name = '', phone, email = '', gstin = '', shipping_address = 'Clinic Counter Pickup / NCR Dispatch', city = 'New Delhi', state = 'Delhi', pincode = '110001', payment_method = 'NEFT/RTGS', sku_or_id, qty = 1, custom_unit_price = 0, notes = 'Created via Staff Phone/WhatsApp POS' } = req.body || {};
    if (!customer_name || !phone || !sku_or_id) return res.status(400).json({ error: 'Buyer name, phone, and SKU are required' });

    const [pRows] = await conn.query('SELECT * FROM products WHERE sku = ? OR product_id = ? LIMIT 1', [String(sku_or_id).trim(), Number(sku_or_id) || 0]);
    if (!pRows.length) return res.status(404).json({ error: `SKU "${sku_or_id}" not found in MySQL products` });
    const p = pRows[0];
    const unitIncl = Number(custom_unit_price) > 0 ? Number(custom_unit_price) : Number(p.selling_price);
    const qNum = Math.max(1, Number(qty) || 1);
    const gst = Number(p.gst_pct || 5);
    const unitEx = +(unitIncl / (1 + gst / 100)).toFixed(2);
    const lineTot = +(unitIncl * qNum).toFixed(2);
    const subEx = +(unitEx * qNum).toFixed(2);
    const gstTot = +(lineTot - subEx).toFixed(2);

    await conn.beginTransaction();
    const ordNo = `MV-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 899999)}`;
    const [ordRes] = await conn.query(
      `INSERT INTO orders (order_number, customer_name, clinic_name, phone, email, gstin, shipping_address, city, state, pincode,
        subtotal_ex_gst, gst_total, shipping_fee, discount_total, grand_total, payment_method, payment_status, order_status, assigned_staff_id, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, 'Pending', 'Confirmed', ?, ?)`,
      [ordNo, customer_name, clinic_name, phone, email, gstin.toUpperCase(), shipping_address, city, state, pincode, subEx, gstTot, lineTot, payment_method, req.staff.id, notes]
    );
    const oid = ordRes.insertId;
    await conn.query(
      `INSERT INTO order_items (order_id, product_id, sku, product_name, qty, unit_price_incl_gst, unit_price_ex_gst, gst_pct, tax_amount, line_total, batch_no, expiry_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'MV26-POS', '2028-12')`,
      [oid, p.product_id, p.sku, p.name, qNum, unitIncl, unitEx, gst, gstTot, lineTot]
    );
    const isIgst = state.trim().toLowerCase() !== 'delhi' ? 1 : 0;
    const halfGst = +(gstTot / 2).toFixed(2);
    const invNo = `INV-MV-${oid.toString().padStart(5, '0')}`;
    await conn.query(
      `INSERT INTO invoices (invoice_number, order_id, invoice_date, due_date, place_of_supply, is_igst, taxable_value, cgst_amount, sgst_amount, igst_amount, total_amount, status, created_by_staff_id)
       VALUES (?, ?, CURDATE(), DATE_ADD(CURDATE(), INTERVAL 15 DAY), ?, ?, ?, ?, ?, ?, ?, 'Issued', ?)`,
      [invNo, oid, state, isIgst, subEx, isIgst ? 0 : halfGst, isIgst ? 0 : +(gstTot - halfGst).toFixed(2), isIgst ? gstTot : 0, lineTot, req.staff.id]
    );
    await conn.query(
      `INSERT INTO deliveries (order_id, courier_partner, dispatch_warehouse, expected_delivery, delivery_status, tracking_notes, updated_by_staff_id)
       VALUES (?, 'Mediverse Express NCR', 'Okhla Central Hub, New Delhi', DATE_ADD(CURDATE(), INTERVAL 1 DAY), 'Pending Dispatch', ?, ?)`,
      [oid, notes, req.staff.id]
    );
    await conn.commit();
    await logActivity(req.staff, 'POS_ORDER', 'orders', oid, `${ordNo} created for ${clinic_name || customer_name} (₹${lineTot})`);
    res.status(201).json({ order_number: ordNo, invoice_number: invNo, order_id: oid });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: err.message });
  } finally {
    conn.release();
  }
});

router.put('/orders/:id/status', requireStaff('orders'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { order_status, payment_status, assigned_staff_id = null } = req.body || {};
    await pool.query(
      'UPDATE orders SET order_status = COALESCE(?, order_status), payment_status = COALESCE(?, payment_status), assigned_staff_id = COALESCE(?, assigned_staff_id) WHERE id = ?',
      [order_status || null, payment_status || null, assigned_staff_id || null, id]
    );
    if (payment_status === 'Paid') {
      await pool.query("UPDATE invoices SET status = 'Paid' WHERE order_id = ?", [id]);
    }
    await logActivity(req.staff, 'UPDATE_ORDER', 'orders', id, `Status=${order_status}, Payment=${payment_status}`);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Deliveries
router.get('/deliveries', requireStaff('deliveries'), async (req, res) => {
  try {
    const { status = '', q = '' } = req.query;
    const where = ['1=1'];
    const params = [];
    const statuses = String(status || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (statuses.length) {
      where.push('d.delivery_status IN (?)');
      params.push(statuses);
    }
    if (String(q).trim()) {
      const like = `%${String(q).trim()}%`;
      where.push('(o.order_number LIKE ? OR o.customer_name LIKE ? OR o.clinic_name LIKE ? OR d.awb_number LIKE ? OR d.courier_partner LIKE ? OR o.city LIKE ?)');
      params.push(like, like, like, like, like, like);
    }
    const [rows] = await pool.query(
      `SELECT d.*, o.order_number, o.customer_name, o.clinic_name, o.phone, o.city, o.state, o.pincode, o.grand_total
       FROM deliveries d JOIN orders o ON o.id = d.order_id WHERE ${where.join(' AND ')} ORDER BY d.id DESC LIMIT 200`,
      params
    );
    res.json({ deliveries: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/deliveries/:orderId', requireStaff('deliveries'), async (req, res) => {
  try {
    const orderId = Number(req.params.orderId);
    const { courier_partner, awb_number, delivery_status, expected_delivery, tracking_notes } = req.body || {};
    await pool.query(
      `UPDATE deliveries SET courier_partner=?, awb_number=?, delivery_status=?, expected_delivery=?, tracking_notes=?,
        dispatched_at = CASE WHEN ? IN ('Dispatched','In Transit') AND dispatched_at IS NULL THEN NOW() ELSE dispatched_at END,
        delivered_at = CASE WHEN ? = 'Delivered' THEN NOW() ELSE delivered_at END,
        updated_by_staff_id = ?
       WHERE order_id = ?`,
      [courier_partner, awb_number, delivery_status, expected_delivery || null, tracking_notes || '', delivery_status, delivery_status, req.staff.id, orderId]
    );
    if (delivery_status === 'Delivered') await pool.query("UPDATE orders SET order_status='Delivered' WHERE id=?", [orderId]);
    else if (delivery_status === 'Out for Delivery') await pool.query("UPDATE orders SET order_status='Out for Delivery' WHERE id=?", [orderId]);
    else if (delivery_status === 'Dispatched' || delivery_status === 'In Transit') await pool.query("UPDATE orders SET order_status='Shipped' WHERE id=?", [orderId]);
    await logActivity(req.staff, 'UPDATE_DELIVERY', 'deliveries', orderId, `${courier_partner} | AWB=${awb_number} -> ${delivery_status}`);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Billing, GST Invoices & GSTR-1 Export
router.get('/invoices', requireStaff('billing'), async (req, res) => {
  try {
    const { status = '', q = '' } = req.query;
    const where = ['1=1'];
    const params = [];
    const statuses = String(status || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (statuses.length) {
      where.push('i.status IN (?)');
      params.push(statuses);
    }
    if (String(q).trim()) {
      const like = `%${String(q).trim()}%`;
      where.push('(i.invoice_number LIKE ? OR o.order_number LIKE ? OR o.customer_name LIKE ? OR o.clinic_name LIKE ? OR o.gstin LIKE ?)');
      params.push(like, like, like, like, like);
    }
    const [rows] = await pool.query(
      `SELECT i.*, o.order_number, o.customer_name, o.clinic_name, o.gstin, o.phone, o.city, o.state
       FROM invoices i JOIN orders o ON o.id = i.order_id WHERE ${where.join(' AND ')} ORDER BY i.id DESC LIMIT 200`,
      params
    );
    res.json({ invoices: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/invoices/:id', requireStaff('billing'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [invRows] = await pool.query('SELECT * FROM invoices WHERE id = ? OR order_id = ? LIMIT 1', [id, id]);
    if (!invRows.length) return res.status(404).json({ error: 'Invoice not found' });
    const inv = invRows[0];
    const [ords] = await pool.query('SELECT * FROM orders WHERE id = ?', [inv.order_id]);
    const [items] = await pool.query('SELECT * FROM order_items WHERE order_id = ?', [inv.order_id]);
    const [settingsRows] = await pool.query("SELECT value_json FROM site_settings WHERE key_name='site_config' LIMIT 1");
    const site = settingsRows.length ? JSON.parse(settingsRows[0].value_json) : {};
    res.json({ invoice: inv, order: ords[0], items, site });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/invoices/:id/status', requireStaff('billing'), async (req, res) => {
  const id = Number(req.params.id);
  const { status } = req.body || {};
  await pool.query('UPDATE invoices SET status = ? WHERE id = ?', [status, id]);
  if (status === 'Paid') await pool.query("UPDATE orders o JOIN invoices i ON i.order_id=o.id SET o.payment_status='Paid' WHERE i.id=?", [id]);
  await logActivity(req.staff, 'UPDATE_INVOICE', 'invoices', id, `Status=${status}`);
  res.json({ ok: true });
});

router.get('/export/gstr1', requireStaff('billing'), async (req, res) => {
  const [rows] = await pool.query(
    `SELECT i.invoice_number, i.invoice_date, o.order_number, o.clinic_name, o.customer_name, o.gstin, i.place_of_supply, i.is_igst, i.taxable_value, i.cgst_amount, i.sgst_amount, i.igst_amount, i.total_amount, i.status
     FROM invoices i JOIN orders o ON o.id=i.order_id ORDER BY i.id DESC`
  );
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [
    ['Invoice_Number', 'Invoice_Date', 'Order_Number', 'Buyer_Name', 'Buyer_GSTIN', 'Place_Of_Supply', 'Tax_Type', 'Taxable_Value', 'CGST', 'SGST', 'IGST', 'Invoice_Total', 'Status'].join(','),
    ...rows.map((r) => [
      esc(r.invoice_number), esc(String(r.invoice_date).slice(0, 10)), esc(r.order_number), esc(r.clinic_name || r.customer_name),
      esc(r.gstin || 'UNREGISTERED'), esc(r.place_of_supply), esc(r.is_igst ? 'IGST' : 'CGST+SGST'),
      r.taxable_value, r.cgst_amount, r.sgst_amount, r.igst_amount, r.total_amount, esc(r.status),
    ].join(',')),
  ];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="mediverse_gstr1_sales_register.csv"');
  res.send('\uFEFF' + lines.join('\n'));
});

router.get('/export/orders', requireStaff('orders'), async (req, res) => {
  const [rows] = await pool.query(
    `SELECT o.order_number, o.created_at, o.customer_name, o.clinic_name, o.phone, o.city, o.state, o.gstin,
            o.subtotal_ex_gst, o.gst_total, o.discount_total, o.grand_total, o.payment_method, o.payment_status, o.order_status,
            d.courier_partner, d.awb_number, i.invoice_number
     FROM orders o LEFT JOIN deliveries d ON d.order_id=o.id LEFT JOIN invoices i ON i.order_id=o.id ORDER BY o.id DESC`
  );
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [
    ['Order_No', 'Date', 'Buyer', 'Clinic', 'Phone', 'City', 'State', 'GSTIN', 'SubTotal_ExGST', 'GST_Total', 'Discount', 'Grand_Total', 'Payment', 'Pay_Status', 'Order_Status', 'Courier', 'AWB', 'Invoice_No'].join(','),
    ...rows.map((r) => [
      esc(r.order_number), esc(String(r.created_at).slice(0, 10)), esc(r.customer_name), esc(r.clinic_name), esc(r.phone),
      esc(r.city), esc(r.state), esc(r.gstin), r.subtotal_ex_gst, r.gst_total, r.discount_total, r.grand_total,
      esc(r.payment_method), esc(r.payment_status), esc(r.order_status), esc(r.courier_partner), esc(r.awb_number), esc(r.invoice_number),
    ].join(',')),
  ];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="mediverse_orders_export.csv"');
  res.send('\uFEFF' + lines.join('\n'));
});

router.get('/export/low-stock', requireStaff('products'), async (req, res) => {
  const [rows] = await pool.query(
    `SELECT sku, name, brand_name, l1_category, stock_qty, is_anchor, is_oem_target, mrp, selling_price, gst_pct
     FROM products WHERE is_active=1 AND (stock_qty <= 15 OR is_in_stock = 0)
     ORDER BY is_anchor DESC, stock_qty ASC, product_id ASC LIMIT 2000`
  );
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [
    ['SKU', 'Product_Name', 'Brand', 'Category', 'Current_Stock', 'Anchor_1500', 'OEM_100', 'MRP', 'Selling_Price', 'GST_Pct'].join(','),
    ...rows.map((r) => [
      esc(r.sku), esc(r.name), esc(r.brand_name), esc(r.l1_category), r.stock_qty,
      r.is_anchor ? 'Yes' : 'No', r.is_oem_target ? 'Yes' : 'No', r.mrp, r.selling_price, r.gst_pct,
    ].join(',')),
  ];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="mediverse_low_stock_reorder.csv"');
  res.send('\uFEFF' + lines.join('\n'));
});

router.get('/merchandising', requireStaff('products'), async (req, res) => {
  const q = String(req.query.q || '').trim();
  const like = `%${q}%`;
  const [categories] = await pool.query(
    q ? 'SELECT * FROM categories WHERE name LIKE ? ORDER BY is_featured DESC, sort_order ASC, sku_count DESC LIMIT 80'
      : 'SELECT * FROM categories ORDER BY is_featured DESC, sort_order ASC, sku_count DESC LIMIT 80',
    q ? [like] : []
  );
  const [brands] = await pool.query(
    q ? 'SELECT * FROM brands WHERE name LIKE ? ORDER BY is_featured DESC, sku_count DESC LIMIT 80'
      : 'SELECT * FROM brands ORDER BY is_featured DESC, sku_count DESC LIMIT 80',
    q ? [like] : []
  );
  res.json({ categories, brands });
});

router.post('/categories', requireStaff('products'), async (req, res) => {
  try {
    const { name, image_url = '', sort_order = 10, is_featured = 1 } = req.body || {};
    if (!String(name || '').trim()) return res.status(400).json({ error: 'Category name is required' });
    const slug = `${slugifyText(name, 'cat')}-${Math.floor(10 + Math.random() * 89)}`;
    const [r] = await pool.query(
      'INSERT INTO categories (slug, name, image_url, sort_order, is_featured, is_active) VALUES (?, ?, ?, ?, ?, 1)',
      [slug, name.trim(), image_url.trim(), Number(sort_order) || 10, is_featured ? 1 : 0]
    );
    await logActivity(req.staff, 'CREATE_CATEGORY', 'categories', r.insertId, name.trim());
    res.status(201).json({ id: r.insertId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/categories/:id', requireStaff('products'), async (req, res) => {
  const { name, image_url = '', sort_order = 0, is_featured = 0, is_active = 1 } = req.body || {};
  await pool.query(
    'UPDATE categories SET name=?, image_url=?, sort_order=?, is_featured=?, is_active=? WHERE id=?',
    [String(name || '').trim(), String(image_url || '').trim(), Number(sort_order) || 0, is_featured ? 1 : 0, is_active ? 1 : 0, Number(req.params.id)]
  );
  res.json({ ok: true });
});

router.put('/categories/:id/toggle', requireStaff('products'), async (req, res) => {
  await pool.query('UPDATE categories SET is_featured = NOT is_featured WHERE id = ?', [Number(req.params.id)]);
  res.json({ ok: true });
});

router.post('/brands', requireStaff('products'), async (req, res) => {
  try {
    const { name, logo_url = '', is_featured = 1 } = req.body || {};
    if (!String(name || '').trim()) return res.status(400).json({ error: 'Brand name is required' });
    const slug = `${slugifyText(name, 'brand')}-${Math.floor(10 + Math.random() * 89)}`;
    const [r] = await pool.query(
      'INSERT INTO brands (slug, name, logo_url, is_featured, is_active) VALUES (?, ?, ?, ?, 1)',
      [slug, name.trim(), logo_url.trim(), is_featured ? 1 : 0]
    );
    await logActivity(req.staff, 'CREATE_BRAND', 'brands', r.insertId, name.trim());
    res.status(201).json({ id: r.insertId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/brands/:id', requireStaff('products'), async (req, res) => {
  const { name, logo_url = '', is_featured = 0, is_active = 1 } = req.body || {};
  await pool.query(
    'UPDATE brands SET name=?, logo_url=?, is_featured=?, is_active=? WHERE id=?',
    [String(name || '').trim(), String(logo_url || '').trim(), is_featured ? 1 : 0, is_active ? 1 : 0, Number(req.params.id)]
  );
  res.json({ ok: true });
});

router.put('/brands/:id/toggle', requireStaff('products'), async (req, res) => {
  await pool.query('UPDATE brands SET is_featured = NOT is_featured WHERE id = ?', [Number(req.params.id)]);
  res.json({ ok: true });
});

// Registered Buyers, Clinics, Net-15 Credit & Plus Membership
router.get('/customers', requireStaff('orders'), async (req, res) => {
  const { q = '', type = '', tier = '' } = req.query;
  const where = ['1=1'];
  const params = [];
  if (String(q).trim()) {
    const like = `%${String(q).trim()}%`;
    where.push('(c.name LIKE ? OR c.clinic_or_org LIKE ? OR c.phone LIKE ? OR c.email LIKE ? OR c.city LIKE ? OR c.gstin LIKE ?)');
    params.push(like, like, like, like, like, like);
  }
  const types = String(type || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (types.length) {
    where.push('c.customer_type IN (?)');
    params.push(types);
  }
  const tiers = String(tier || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (tiers.length) {
    where.push('COALESCE(c.membership_tier,"Standard") IN (?)');
    params.push(tiers);
  }
  const [rows] = await pool.query(
    `SELECT c.id, c.name, c.clinic_or_org, c.customer_type, c.phone, c.email, c.gstin, c.city, c.state, c.credit_limit,
            COALESCE(c.reward_points, 0) AS reward_points, COALESCE(c.membership_tier, 'Standard') AS membership_tier, c.is_active, c.created_at,
            (SELECT COUNT(*) FROM orders o WHERE o.customer_id=c.id OR o.phone=c.phone) AS order_cnt,
            (SELECT COALESCE(SUM(grand_total),0) FROM orders o WHERE o.customer_id=c.id OR o.phone=c.phone) AS lifetime_spend
     FROM customers c WHERE ${where.join(' AND ')} ORDER BY c.id DESC LIMIT 250`,
    params
  );
  res.json({ customers: rows });
});

router.put('/customers/:id', requireStaff('orders'), async (req, res) => {
  const { credit_limit = 0, customer_type = 'clinic', membership_tier = 'Standard', is_active = 1 } = req.body || {};
  await pool.query(
    'UPDATE customers SET credit_limit=?, customer_type=?, membership_tier=?, is_active=? WHERE id=?',
    [Number(credit_limit), customer_type, membership_tier || 'Standard', is_active ? 1 : 0, Number(req.params.id)]
  );
  await logActivity(req.staff, 'UPDATE_CUSTOMER', 'customers', req.params.id, `Credit=₹${credit_limit}, Type=${customer_type}, Tier=${membership_tier}`);
  res.json({ ok: true });
});

// Procurement: 154+ Verified Dealers & Purchase Orders
router.get('/dealers', requireStaff('products'), async (req, res) => {
  const { q = '', state = '', credit = '' } = req.query;
  const where = ['1=1'];
  const params = [];
  if (String(q).trim()) {
    const like = `%${String(q).trim()}%`;
    where.push('(name LIKE ? OR city LIKE ? OR state LIKE ? OR brands_handled LIKE ?)');
    params.push(like, like, like, like);
  }
  const statesList = String(state || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (statesList.length) {
    where.push('state IN (?)');
    params.push(statesList);
  }
  const creditList = String(credit || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (creditList.length) {
    const cClauses = [];
    if (creditList.includes('advance')) cClauses.push('credit_days = 0');
    if (creditList.includes('net15')) cClauses.push('(credit_days > 0 AND credit_days <= 15)');
    if (creditList.includes('net30')) cClauses.push('credit_days > 15');
    if (cClauses.length) where.push(`(${cClauses.join(' OR ')})`);
  }
  const [dealers] = await pool.query(`SELECT * FROM dealers WHERE ${where.join(' AND ')} ORDER BY reliability_rating DESC, id ASC LIMIT 250`, params);
  const [stateRows] = await pool.query("SELECT state, COUNT(*) AS cnt FROM dealers WHERE trim(coalesce(state,''))!='' GROUP BY state ORDER BY cnt DESC");
  res.json({ dealers, states: stateRows });
});

router.post('/dealers', requireStaff('products'), async (req, res) => {
  try {
    const { name, city = '', state = '', phone = '', brands_handled = '', credit_days = 15 } = req.body || {};
    if (!String(name || '').trim()) return res.status(400).json({ error: 'Dealer name required' });
    const [r] = await pool.query(
      'INSERT INTO dealers (name, city, state, phone, brands_handled, credit_days, reliability_rating) VALUES (?, ?, ?, ?, ?, ?, 4.8)',
      [name.trim(), city.trim(), state.trim(), phone.trim(), brands_handled.trim(), Number(credit_days) || 0]
    );
    await logActivity(req.staff, 'CREATE_DEALER', 'dealers', r.insertId, `${name.trim()} (${city})`);
    res.status(201).json({ id: r.insertId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/purchase-orders', requireStaff('products'), async (req, res) => {
  const [pos] = await pool.query(
    'SELECT po.*, d.name AS dealer_name, d.city AS dealer_city, d.phone AS dealer_phone FROM purchase_orders po JOIN dealers d ON d.id=po.dealer_id ORDER BY po.id DESC'
  );
  res.json({ purchase_orders: pos });
});

router.post('/purchase-orders', requireStaff('products'), async (req, res) => {
  const { dealer_id, expected_date = null, total_amount = 0, items_summary, notes = '' } = req.body || {};
  if (!dealer_id || !items_summary) return res.status(400).json({ error: 'Dealer and items summary required' });
  const poNo = `PO-MV-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`;
  await pool.query(
    'INSERT INTO purchase_orders (po_number, dealer_id, status, expected_date, total_amount, items_summary, notes, created_by_staff_id) VALUES (?, ?, "Sent", ?, ?, ?, ?, ?)',
    [poNo, Number(dealer_id), expected_date || null, Number(total_amount), items_summary, notes, req.staff.id]
  );
  await logActivity(req.staff, 'CREATE_PO', 'purchase_orders', poNo, `Dealer #${dealer_id} | ₹${total_amount}`);
  res.status(201).json({ po_number: poNo });
});

router.put('/purchase-orders/:id', requireStaff('products'), async (req, res) => {
  await pool.query('UPDATE purchase_orders SET status=? WHERE id=?', [req.body.status, Number(req.params.id)]);
  res.json({ ok: true });
});

// RFQ Quotes & Product Reviews
router.get('/quotes', requireStaff('leads'), async (req, res) => {
  const [quotes] = await pool.query('SELECT * FROM quote_requests ORDER BY id DESC LIMIT 100');
  res.json({ quotes });
});

router.put('/quotes/:id', requireStaff('leads'), async (req, res) => {
  const { status, quoted_unit_price = 0, staff_reply = '' } = req.body || {};
  await pool.query('UPDATE quote_requests SET status=?, quoted_unit_price=?, staff_reply=? WHERE id=?', [status, Number(quoted_unit_price), staff_reply, Number(req.params.id)]);
  res.json({ ok: true });
});

router.get('/reviews', requireStaff('products'), async (req, res) => {
  const [reviews] = await pool.query(
    'SELECT r.*, p.name AS product_name, p.sku FROM product_reviews r LEFT JOIN products p ON p.product_id=r.product_id ORDER BY r.id DESC LIMIT 100'
  );
  res.json({ reviews });
});

router.put('/reviews/:id/toggle', requireStaff('products'), async (req, res) => {
  await pool.query('UPDATE product_reviews SET is_approved = NOT is_approved WHERE id = ?', [Number(req.params.id)]);
  res.json({ ok: true });
});

// Kit Bundles (Full CRUD + Resolved SKUs)
router.get('/kits', requireStaff('products'), async (req, res) => {
  const [kits] = await pool.query('SELECT * FROM kit_bundles ORDER BY sort_order ASC, id ASC');
  const allIds = new Set();
  for (const k of kits) {
    for (const it of parseJsonArray(k.items_json)) {
      if (it.product_id) allIds.add(Number(it.product_id));
    }
  }
  let prodMap = new Map();
  if (allIds.size > 0) {
    const [prods] = await pool.query(
      'SELECT product_id, sku, name, brand_name, selling_price, mrp, image_url FROM products WHERE product_id IN (?)',
      [[...allIds]]
    );
    prodMap = new Map(prods.map((p) => [Number(p.product_id), p]));
  }
  const enriched = kits.map((k) => {
    const resolved = [];
    let regularTotal = 0;
    for (const it of parseJsonArray(k.items_json)) {
      const p = prodMap.get(Number(it.product_id));
      const qty = Math.max(1, Number(it.qty || 1));
      if (p) {
        regularTotal += Number(p.selling_price || 0) * qty;
        resolved.push({ ...p, kit_qty: qty });
      }
    }
    const discPct = Number(k.discount_pct || 0);
    return {
      ...k,
      items: resolved,
      regular_total: +regularTotal.toFixed(2),
      bundle_price: +(regularTotal * (1 - discPct / 100)).toFixed(2),
    };
  });
  res.json({ kits: enriched });
});

router.post('/kits', requireStaff('products'), async (req, res) => {
  try {
    const { title, slug = '', audience = 'bds_1', subtitle = '', badge_text = 'Popular Kit', discount_pct = 8, image_url = '', sort_order = 0, is_active = 1, items = [] } = req.body || {};
    if (!String(title || '').trim()) return res.status(400).json({ error: 'Kit title is required' });
    const cleanItems = parseJsonArray(items).map((x) => ({ product_id: Number(x.product_id), qty: Math.max(1, Number(x.qty || 1)) })).filter((x) => x.product_id > 0);
    const cleanSlug = slug.trim() ? slugifyText(slug, 'kit') : `${slugifyText(title, 'kit')}-${Math.floor(100 + Math.random() * 899)}`;
    const [r] = await pool.query(
      `INSERT INTO kit_bundles (slug, title, audience, subtitle, badge_text, discount_pct, image_url, sort_order, items_json, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [cleanSlug, title.trim(), String(audience || 'bds_1').trim(), String(subtitle || '').trim(), String(badge_text || '').trim(), Number(discount_pct || 0), String(image_url || '').trim(), Number(sort_order || 0), JSON.stringify(cleanItems), is_active ? 1 : 0]
    );
    await logActivity(req.staff, 'CREATE_KIT', 'kit_bundles', r.insertId, title.trim());
    res.status(201).json({ id: r.insertId, slug: cleanSlug });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/kits/:id', requireStaff('products'), async (req, res) => {
  try {
    const { title, slug, audience = 'bds_1', subtitle = '', badge_text = '', discount_pct = 8, image_url = '', sort_order = 0, is_active = 1, items } = req.body || {};
    const id = Number(req.params.id);
    const [[existing]] = await pool.query('SELECT items_json, slug FROM kit_bundles WHERE id=? LIMIT 1', [id]);
    if (!existing) return res.status(404).json({ error: 'Kit bundle not found' });
    const finalItemsJson = items !== undefined
      ? JSON.stringify(parseJsonArray(items).map((x) => ({ product_id: Number(x.product_id), qty: Math.max(1, Number(x.qty || 1)) })).filter((x) => x.product_id > 0))
      : existing.items_json;
    const finalSlug = slug ? slugifyText(slug, existing.slug) : existing.slug;
    await pool.query(
      'UPDATE kit_bundles SET slug=?, title=?, audience=?, subtitle=?, badge_text=?, discount_pct=?, image_url=?, sort_order=?, items_json=?, is_active=? WHERE id=?',
      [finalSlug, String(title || '').trim(), String(audience || 'bds_1').trim(), String(subtitle || '').trim(), String(badge_text || '').trim(), Number(discount_pct || 0), String(image_url || '').trim(), Number(sort_order || 0), finalItemsJson, is_active ? 1 : 0, id]
    );
    await logActivity(req.staff, 'UPDATE_KIT', 'kit_bundles', id, `${title} (${discount_pct}% off)`);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/kits/:id', requireStaff('products'), async (req, res) => {
  const id = Number(req.params.id);
  await pool.query('DELETE FROM kit_bundles WHERE id=?', [id]);
  await logActivity(req.staff, 'DELETE_KIT', 'kit_bundles', id, 'Deleted kit bundle');
  res.json({ ok: true });
});

// Staff RBAC CRUD (incl. Edit & Password Reset)
router.get('/staff', requireStaff('staff'), async (req, res) => {
  const [staff] = await pool.query('SELECT id, name, email, phone, role, permissions_json, is_active, last_login_at, created_at FROM staff_users ORDER BY id ASC');
  res.json({ staff: staff.map((s) => ({ ...s, permissions: JSON.parse(s.permissions_json || '[]') })) });
});

router.post('/staff', requireStaff('staff'), async (req, res) => {
  try {
    const { name, email, phone = '', password, role = 'sales_ops', permissions = ['dashboard'] } = req.body || {};
    if (!name || !email || !password) return res.status(400).json({ error: 'Name, email & password required' });
    const hash = await bcrypt.hash(String(password), 10);
    const [resIns] = await pool.query(
      'INSERT INTO staff_users (name, email, phone, password_hash, role, permissions_json, is_active) VALUES (?, ?, ?, ?, ?, ?, 1)',
      [name.trim(), email.trim().toLowerCase(), phone.trim(), hash, role, JSON.stringify(permissions)]
    );
    await logActivity(req.staff, 'CREATE_STAFF', 'staff_users', resIns.insertId, `${email} (${role})`);
    res.status(201).json({ id: resIns.insertId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/staff/:id', requireStaff('staff'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { name, phone = '', role, permissions, is_active, password = '' } = req.body || {};
    if (password && String(password).trim().length >= 6) {
      const hash = await bcrypt.hash(String(password), 10);
      await pool.query('UPDATE staff_users SET name=?, phone=?, role=?, permissions_json=?, is_active=?, password_hash=? WHERE id=?', [name, phone, role, JSON.stringify(permissions || []), is_active ? 1 : 0, hash, id]);
    } else {
      await pool.query('UPDATE staff_users SET name=?, phone=?, role=?, permissions_json=?, is_active=? WHERE id=?', [name, phone, role, JSON.stringify(permissions || []), is_active ? 1 : 0, id]);
    }
    await logActivity(req.staff, 'UPDATE_STAFF', 'staff_users', id, `Updated role=${role}, active=${is_active}`);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Coupons & Subscribers
router.get('/coupons', requireStaff('marketing'), async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM coupons ORDER BY id DESC');
  const [subs] = await pool.query('SELECT * FROM newsletter_subscribers ORDER BY id DESC LIMIT 100');
  res.json({ coupons: rows, subscribers: subs });
});

router.post('/coupons', requireStaff('marketing'), async (req, res) => {
  try {
    const { code, description = '', discount_type = 'percent', discount_value, min_order_amount = 0, max_discount = 0, valid_until = '2027-12-31' } = req.body || {};
    if (!code || !discount_value) return res.status(400).json({ error: 'Code and discount value required' });
    await pool.query(
      'INSERT INTO coupons (code, description, discount_type, discount_value, min_order_amount, max_discount, valid_until, is_active) VALUES (UPPER(?), ?, ?, ?, ?, ?, ?, 1)',
      [code.trim(), description, discount_type, Number(discount_value), Number(min_order_amount), Number(max_discount), valid_until]
    );
    await logActivity(req.staff, 'CREATE_COUPON', 'coupons', code, `${discount_value} ${discount_type}`);
    res.status(201).json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/coupons/:id/toggle', requireStaff('marketing'), async (req, res) => {
  await pool.query('UPDATE coupons SET is_active = NOT is_active WHERE id = ?', [Number(req.params.id)]);
  res.json({ ok: true });
});

router.delete('/coupons/:id', requireStaff('marketing'), async (req, res) => {
  await pool.query('DELETE FROM coupons WHERE id = ?', [Number(req.params.id)]);
  res.json({ ok: true });
});

router.get('/export/subscribers', requireStaff('marketing'), async (req, res) => {
  const [rows] = await pool.query('SELECT contact, channel, created_at FROM newsletter_subscribers ORDER BY id DESC');
  const lines = [
    ['Contact', 'Channel', 'Subscribed_At'].join(','),
    ...rows.map((r) => `"${String(r.contact || '').replace(/"/g, '""')}","${r.channel}","${String(r.created_at).slice(0, 19)}"`),
  ];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="mediverse_subscribers.csv"');
  res.send('\uFEFF' + lines.join('\n'));
});

// Dynamic Settings
router.get('/settings', requireStaff('settings'), async (req, res) => {
  const [rows] = await pool.query('SELECT key_name, value_json FROM site_settings');
  const map = {};
  for (const r of rows) map[r.key_name] = JSON.parse(r.value_json || '{}');
  res.json({ settings: map });
});

router.put('/settings/:key', requireStaff('settings'), async (req, res) => {
  const key = req.params.key;
  await pool.query(
    'INSERT INTO site_settings (key_name, value_json) VALUES (?, ?) ON DUPLICATE KEY UPDATE value_json = VALUES(value_json)',
    [key, JSON.stringify(req.body || {})]
  );
  await logActivity(req.staff, 'UPDATE_SETTINGS', 'site_settings', key, 'Updated dynamic CMS / SEO / GEO / Billing config');
  res.json({ ok: true });
});

// CRM Leads (All 9,386+ pan-India Clinics, Hospitals, Colleges + Inquiries + Social Links)
router.get('/leads', requireStaff('leads'), async (req, res) => {
  const { type = '', stage = '', q = '', hasPhone = '', hasSocial = '' } = req.query;
  const where = ['1=1'];
  const params = [];
  const types = String(type || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (types.length) {
    where.push('source_type IN (?)');
    params.push(types);
  }
  const stages = String(stage || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (stages.length) {
    where.push('stage IN (?)');
    params.push(stages);
  }
  if (hasPhone === '1') where.push("trim(coalesce(phone,'')) != ''");
  if (hasSocial === '1') where.push("(trim(coalesce(website_url,''))!='' OR trim(coalesce(instagram_url,''))!='' OR trim(coalesce(facebook_url,''))!='' OR trim(coalesce(linkedin_url,''))!='' OR trim(coalesce(youtube_url,''))!='')");
  if (String(q).trim()) {
    const like = `%${String(q).trim()}%`;
    where.push('(name LIKE ? OR city LIKE ? OR state LIKE ? OR phone LIKE ? OR email LIKE ?)');
    params.push(like, like, like, like, like);
  }
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM crm_leads WHERE ${where.join(' AND ')}`, params);
  const [leads] = await pool.query(
    `SELECT * FROM crm_leads WHERE ${where.join(' AND ')}
     ORDER BY CASE WHEN trim(coalesce(instagram_url,''))!='' OR trim(coalesce(linkedin_url,''))!='' OR trim(coalesce(website_url,''))!='' THEN 0 ELSE 1 END,
              CASE WHEN trim(coalesce(phone,''))!='' THEN 0 ELSE 1 END, id DESC LIMIT 120`,
    params
  );
  res.json({ leads, total });
});

router.put('/leads/:id/stage', requireStaff('leads'), async (req, res) => {
  await pool.query('UPDATE crm_leads SET stage = ?, assigned_staff_id = ? WHERE id = ?', [req.body.stage, req.staff.id, Number(req.params.id)]);
  res.json({ ok: true });
});

router.put('/leads/:id', requireStaff('leads'), async (req, res) => {
  const { phone = '', email = '', website_url = '', instagram_url = '', facebook_url = '', linkedin_url = '', youtube_url = '', notes = '', stage = 'Prospected' } = req.body || {};
  await pool.query(
    `UPDATE crm_leads SET phone=?, email=?, website_url=?, instagram_url=?, facebook_url=?, linkedin_url=?, youtube_url=?, notes=?, stage=?, assigned_staff_id=? WHERE id=?`,
    [phone.trim(), email.trim(), website_url.trim(), instagram_url.trim(), facebook_url.trim(), linkedin_url.trim(), youtube_url.trim(), notes.trim(), stage, req.staff.id, Number(req.params.id)]
  );
  await logActivity(req.staff, 'UPDATE_LEAD_SOCIALS', 'crm_leads', req.params.id, `Updated contact & social links`);
  res.json({ ok: true });
});

// Pan-India Dental & Medical Manufacturers Directory
router.get('/manufacturers', requireStaff('products'), async (req, res) => {
  const { q = '', state = '', type = '', oem = '' } = req.query;
  const where = ['1=1'];
  const params = [];
  if (String(q).trim()) {
    const like = `%${String(q).trim()}%`;
    where.push('(name LIKE ? OR city LIKE ? OR state LIKE ? OR product_lines LIKE ? OR certifications LIKE ?)');
    params.push(like, like, like, like, like);
  }
  const statesList = String(state || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (statesList.length) { where.push('state IN (?)'); params.push(statesList); }
  const typesList = String(type || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (typesList.length) { where.push('manufacturer_type IN (?)'); params.push(typesList); }
  if (oem === '1') where.push('oem_available = 1');

  const [manufacturers] = await pool.query(`SELECT * FROM manufacturers WHERE ${where.join(' AND ')} ORDER BY oem_available DESC, id ASC`, params);
  const [stateRows] = await pool.query("SELECT state, COUNT(*) AS cnt FROM manufacturers WHERE trim(coalesce(state,''))!='' GROUP BY state ORDER BY cnt DESC");
  res.json({ manufacturers, states: stateRows });
});

router.post('/manufacturers', requireStaff('products'), async (req, res) => {
  try {
    const { name, city = '', state = '', manufacturer_type = 'Indian Manufacturer', product_lines = '', certifications = 'ISO 13485', oem_available = 1, moq_note = '', contact_person = '', phone = '', email = '', website_url = '', instagram_url = '', linkedin_url = '', youtube_url = '', notes = '' } = req.body || {};
    if (!String(name || '').trim()) return res.status(400).json({ error: 'Manufacturer name required' });
    const [r] = await pool.query(
      `INSERT INTO manufacturers (name, city, state, manufacturer_type, product_lines, certifications, oem_available, moq_note, contact_person, phone, email, website_url, instagram_url, linkedin_url, youtube_url, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [name.trim(), city.trim(), state.trim(), manufacturer_type, product_lines, certifications, oem_available ? 1 : 0, moq_note, contact_person, phone, email, website_url, instagram_url, linkedin_url, youtube_url, notes]
    );
    await logActivity(req.staff, 'CREATE_MANUFACTURER', 'manufacturers', r.insertId, name.trim());
    res.status(201).json({ id: r.insertId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/manufacturers/:id', requireStaff('products'), async (req, res) => {
  await pool.query('DELETE FROM manufacturers WHERE id=?', [Number(req.params.id)]);
  res.json({ ok: true });
});

// Dental & Medical E-Commerce Competitors Intelligence
router.get('/competitors', requireStaff('leads'), async (req, res) => {
  const { q = '', segment = '' } = req.query;
  const where = ['1=1'];
  const params = [];
  if (String(q).trim()) {
    const like = `%${String(q).trim()}%`;
    where.push('(name LIKE ? OR key_categories LIKE ? OR private_labels LIKE ? OR headquarters LIKE ?)');
    params.push(like, like, like, like);
  }
  const segs = String(segment || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (segs.length) { where.push('segment IN (?)'); params.push(segs); }
  const [competitors] = await pool.query(`SELECT * FROM competitors WHERE ${where.join(' AND ')} ORDER BY id ASC`, params);
  res.json({ competitors });
});

router.post('/competitors', requireStaff('leads'), async (req, res) => {
  try {
    const { name, segment = 'Full-Line Marketplace', website_url = '', headquarters = '', key_categories = '', private_labels = '', pricing_notes = '', strengths = '', gaps_opportunity = '', instagram_url = '', facebook_url = '', linkedin_url = '', youtube_url = '' } = req.body || {};
    if (!String(name || '').trim()) return res.status(400).json({ error: 'Competitor name required' });
    const [r] = await pool.query(
      `INSERT INTO competitors (name, segment, website_url, headquarters, key_categories, private_labels, pricing_notes, strengths, gaps_opportunity, instagram_url, facebook_url, linkedin_url, youtube_url, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [name.trim(), segment, website_url, headquarters, key_categories, private_labels, pricing_notes, strengths, gaps_opportunity, instagram_url, facebook_url, linkedin_url, youtube_url]
    );
    await logActivity(req.staff, 'CREATE_COMPETITOR', 'competitors', r.insertId, name.trim());
    res.status(201).json({ id: r.insertId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/competitors/:id', requireStaff('leads'), async (req, res) => {
  await pool.query('DELETE FROM competitors WHERE id=?', [Number(req.params.id)]);
  res.json({ ok: true });
});

// Partner Ads Manager (Global Kill Switch, Per-Spot Toggles & Ad Carousel CRUD)
router.get('/ads', requireStaff('marketing'), async (req, res) => {
  const [ads] = await pool.query('SELECT * FROM partner_ads ORDER BY spot ASC, sort_order ASC, id DESC');
  const [[cfgRow]] = await pool.query("SELECT value_json FROM site_settings WHERE key_name='ads_config' LIMIT 1");
  const adsConfig = cfgRow ? JSON.parse(cfgRow.value_json || '{}') : { enabled: true, spots: {} };
  res.json({ ads, adsConfig });
});

router.put('/ads-config', requireStaff('marketing'), async (req, res) => {
  const cfg = req.body || { enabled: true, spots: {} };
  await pool.query(
    'INSERT INTO site_settings (key_name, value_json) VALUES ("ads_config", ?) ON DUPLICATE KEY UPDATE value_json = VALUES(value_json)',
    [JSON.stringify(cfg)]
  );
  await logActivity(req.staff, 'UPDATE_ADS_CONFIG', 'site_settings', 'ads_config', `Global enabled=${cfg.enabled}`);
  res.json({ ok: true, adsConfig: cfg });
});

router.post('/ads', requireStaff('marketing'), async (req, res) => {
  try {
    const { partner_name, spot = 'home_above_specialty', title, subtitle = '', badge_text = 'Partner Spotlight', image_url = '', cta_label = 'Explore Offer', target_url = '/shop', sort_order = 1, is_active = 1, starts_at = null, ends_at = null } = req.body || {};
    if (!partner_name || !title) return res.status(400).json({ error: 'Partner name and ad title are required' });
    const [r] = await pool.query(
      `INSERT INTO partner_ads (partner_name, spot, title, subtitle, badge_text, image_url, cta_label, target_url, sort_order, is_active, starts_at, ends_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [partner_name.trim(), spot, title.trim(), subtitle, badge_text, image_url, cta_label, target_url, Number(sort_order || 0), is_active ? 1 : 0, starts_at || null, ends_at || null]
    );
    await logActivity(req.staff, 'CREATE_AD', 'partner_ads', r.insertId, `${partner_name} (${spot})`);
    res.status(201).json({ id: r.insertId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/ads/:id', requireStaff('marketing'), async (req, res) => {
  const { partner_name, spot, title, subtitle = '', badge_text = 'Partner Spotlight', image_url = '', cta_label = 'Explore Offer', target_url = '/shop', sort_order = 0, is_active = 1, starts_at = null, ends_at = null } = req.body || {};
  await pool.query(
    `UPDATE partner_ads SET partner_name=?, spot=?, title=?, subtitle=?, badge_text=?, image_url=?, cta_label=?, target_url=?, sort_order=?, is_active=?, starts_at=?, ends_at=? WHERE id=?`,
    [partner_name, spot, title, subtitle, badge_text, image_url, cta_label, target_url, Number(sort_order || 0), is_active ? 1 : 0, starts_at || null, ends_at || null, Number(req.params.id)]
  );
  res.json({ ok: true });
});

router.put('/ads/:id/toggle', requireStaff('marketing'), async (req, res) => {
  await pool.query('UPDATE partner_ads SET is_active = NOT is_active WHERE id = ?', [Number(req.params.id)]);
  res.json({ ok: true });
});

router.delete('/ads/:id', requireStaff('marketing'), async (req, res) => {
  await pool.query('DELETE FROM partner_ads WHERE id = ?', [Number(req.params.id)]);
  res.json({ ok: true });
});

// Returns & Customer Support Desk
router.get('/support', requireStaff('orders'), async (req, res) => {
  const [returns] = await pool.query('SELECT * FROM return_requests ORDER BY id DESC LIMIT 100');
  const [tickets] = await pool.query('SELECT * FROM support_tickets ORDER BY id DESC LIMIT 100');
  res.json({ returns, tickets });
});

router.put('/returns/:id', requireStaff('orders'), async (req, res) => {
  const { status, admin_note = '' } = req.body || {};
  await pool.query('UPDATE return_requests SET status=?, admin_note=? WHERE id=?', [status, admin_note, Number(req.params.id)]);
  await logActivity(req.staff, 'UPDATE_RETURN', 'return_requests', req.params.id, `Status=${status}`);
  res.json({ ok: true });
});

router.put('/tickets/:id', requireStaff('orders'), async (req, res) => {
  const { status, admin_reply = '' } = req.body || {};
  await pool.query('UPDATE support_tickets SET status=?, admin_reply=? WHERE id=?', [status, admin_reply, Number(req.params.id)]);
  await logActivity(req.staff, 'REPLY_TICKET', 'support_tickets', req.params.id, `Status=${status}`);
  res.json({ ok: true });
});

export default router;
