import express from 'express';
import bcrypt from 'bcryptjs';
import { pool } from '../db.js';
import { requireCustomer, optionalCustomerId } from '../middleware/auth.js';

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

function parseTierPrices(raw) {
  try {
    let val = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (typeof val === 'string') {
      if (val.trim().startsWith('[')) val = JSON.parse(val);
      else {
        const slabs = [];
        const re = /qty\s*(\d+)\+?\s*[:@-]?\s*₹?\s*([\d,.]+)/gi;
        let m;
        while ((m = re.exec(val)) !== null) {
          slabs.push({ qty: Number(m[1]), price: Number(String(m[2]).replace(/,/g, '')) });
        }
        return slabs;
      }
    }
    return Array.isArray(val) ? val : [];
  } catch {
    return [];
  }
}

export function effectiveUnitPrice(baseSelling, tierRaw, qty) {
  const tiers = parseTierPrices(tierRaw);
  let best = Number(baseSelling);
  for (const t of tiers) {
    const minQ = Number(t.qty || t.min_qty || 0);
    const tPrice = Number(t.price || t.tier_price || 0);
    if (minQ > 0 && qty >= minQ && tPrice > 0 && tPrice < best) {
      best = tPrice;
    }
  }
  return best;
}

async function resolveKits(limit = 20) {
  const [bundles] = await pool.query('SELECT * FROM kit_bundles WHERE is_active = 1 ORDER BY sort_order ASC, id ASC LIMIT ?', [limit]);
  const allIds = new Set();
  for (const b of bundles) {
    for (const it of parseTierPrices(b.items_json)) {
      if (it.product_id) allIds.add(Number(it.product_id));
    }
  }
  let prodMap = new Map();
  if (allIds.size > 0) {
    const [prods] = await pool.query(
      'SELECT product_id, sku, slug, name, brand_name, selling_price, mrp, gst_pct, image_url FROM products WHERE product_id IN (?)',
      [[...allIds]]
    );
    prodMap = new Map(prods.map((p) => [Number(p.product_id), p]));
  }
  return bundles.map((b) => {
    const resolvedItems = [];
    let regularTotal = 0;
    for (const entry of parseTierPrices(b.items_json)) {
      const p = prodMap.get(Number(entry.product_id));
      if (!p) continue;
      const qty = Math.max(1, Number(entry.qty || 1));
      regularTotal += Number(p.selling_price) * qty;
      resolvedItems.push({ ...p, kit_qty: qty });
    }
    const discPct = Number(b.discount_pct || 0);
    const bundlePrice = +(regularTotal * (1 - discPct / 100)).toFixed(2);
    return {
      ...b,
      items: resolvedItems,
      regular_total: +regularTotal.toFixed(2),
      bundle_price: bundlePrice,
    };
  });
}

router.get('/storefront/home', async (req, res) => {
  try {
    const settings = await getSettingsMap();
    const [categories] = await pool.query('SELECT * FROM categories WHERE is_active=1 ORDER BY is_featured DESC, sort_order ASC LIMIT 18');
    const [brands] = await pool.query('SELECT * FROM brands WHERE is_active=1 ORDER BY is_featured DESC, sku_count DESC LIMIT 24');
    const [activities] = await pool.query('SELECT clinical_activity AS name, COUNT(*) AS sku_count FROM products WHERE is_active=1 AND clinical_activity!="" GROUP BY clinical_activity ORDER BY sku_count DESC LIMIT 12');
    const [bestsellers] = await pool.query(
      `SELECT product_id, sku, slug, name, brand_name, l1_category, clinical_activity, mrp, selling_price, discount_pct, gst_pct, tier_prices_json, is_in_stock, stock_qty, express_delivery, is_anchor, is_oem_target, rating_avg, image_url
       FROM products WHERE is_active=1 AND is_in_stock=1 AND is_anchor=1 AND image_url!='' ORDER BY discount_pct DESC LIMIT 12`
    );
    const [under199] = await pool.query(
      `SELECT product_id, sku, slug, name, brand_name, l1_category, clinical_activity, mrp, selling_price, discount_pct, gst_pct, tier_prices_json, is_in_stock, stock_qty, express_delivery, is_anchor, is_oem_target, rating_avg, image_url
       FROM products WHERE is_active=1 AND is_in_stock=1 AND selling_price BETWEEN 35 AND 199 AND image_url!='' ORDER BY is_anchor DESC, discount_pct DESC LIMIT 8`
    );
    const [oemDeals] = await pool.query(
      `SELECT product_id, sku, slug, name, brand_name, l1_category, clinical_activity, mrp, selling_price, discount_pct, gst_pct, tier_prices_json, is_in_stock, stock_qty, express_delivery, is_anchor, is_oem_target, rating_avg, image_url
       FROM products WHERE is_active=1 AND is_in_stock=1 AND is_oem_target=1 AND image_url!='' ORDER BY discount_pct DESC LIMIT 8`
    );
    const [coupons] = await pool.query('SELECT code, description, discount_type, discount_value, min_order_amount FROM coupons WHERE is_active=1 LIMIT 6');
    const kits = await resolveKits(4);
    const [[counts]] = await pool.query("SELECT COUNT(*) AS products, COUNT(DISTINCT CASE WHEN brand_name != '' THEN brand_name END) AS brands FROM products WHERE is_active=1");
    const [[buyerCounts]] = await pool.query(
      "SELECT SUM(source_type='clinic') AS clinics, SUM(source_type='hospital') AS hospitals, SUM(source_type='college') AS colleges FROM crm_leads"
    );
    const adsConfig = settings.ads_config || { enabled: true, spots: {} };
    let partnerAds = [];
    if (adsConfig.enabled !== false) {
      const [adRows] = await pool.query(
        `SELECT id, partner_name, spot, title, subtitle, badge_text, image_url, cta_label, target_url, sort_order
         FROM partner_ads
         WHERE is_active = 1 AND (starts_at IS NULL OR starts_at <= CURDATE()) AND (ends_at IS NULL OR ends_at >= CURDATE())
         ORDER BY sort_order ASC, id ASC`
      );
      partnerAds = adRows.filter((a) => adsConfig.spots?.[a.spot] !== false);
    }

    res.json({ settings, categories, brands, activities, bestsellers, under199, oemDeals, kits, coupons, counts, buyerCounts, adsConfig, partnerAds });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/ads/:id/view', async (req, res) => {
  await pool.query('UPDATE partner_ads SET impressions = impressions + 1 WHERE id = ?', [Number(req.params.id)]).catch(() => {});
  res.json({ ok: true });
});

router.post('/ads/:id/click', async (req, res) => {
  await pool.query('UPDATE partner_ads SET clicks = clicks + 1 WHERE id = ?', [Number(req.params.id)]).catch(() => {});
  res.json({ ok: true });
});

router.get('/kits', async (req, res) => {
  try {
    const kits = await resolveKits(20);
    res.json({ kits });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/delivery/check', (req, res) => {
  const pin = String(req.query.pincode || '').replace(/\D+/g, '');
  if (pin.length !== 6) return res.status(400).json({ error: 'Enter a valid 6-digit Indian PIN code' });
  const p2 = pin.slice(0, 2);
  let etaDays = 4;
  let hub = 'Pan-India Express Air B2B';
  let dispatchNote = 'GST Invoice + Courier Tracking';
  if (['11', '12', '20'].includes(p2)) {
    etaDays = 1;
    hub = 'Delhi NCR Same/Next-Day Express';
    dispatchNote = 'Okhla Hub Direct Rider Dispatch';
  } else if (['40', '41', '50', '56', '60', '70', '38'].includes(p2)) {
    etaDays = 2;
    hub = 'Tier-1 Metro Priority Air';
  }
  const etaDate = new Date(Date.now() + etaDays * 86400000).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', weekday: 'short' });
  res.json({ pincode: pin, eta_days: etaDays, eta_date: etaDate, hub, dispatch_note: dispatchNote, cod_available: true });
});

router.get('/filters', async (req, res) => {
  try {
    const [categories] = await pool.query('SELECT name, slug, sku_count, image_url FROM categories WHERE is_active=1 ORDER BY sku_count DESC');
    const [brands] = await pool.query('SELECT name, slug, sku_count, logo_url, is_inhouse, is_international FROM brands WHERE is_active=1 ORDER BY sku_count DESC');
    const [activities] = await pool.query('SELECT clinical_activity AS name, COUNT(*) AS sku_count FROM products WHERE is_active=1 AND clinical_activity!="" GROUP BY clinical_activity ORDER BY sku_count DESC');
    res.json({ categories, brands, activities });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Live Autocomplete Suggest (must stay BEFORE /products/:slug)
router.get('/products/suggest', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (q.length < 2) return res.json({ products: [], categories: [], brands: [] });
    const like = `%${q}%`;
    const [products] = await pool.query(
      `SELECT product_id, sku, slug, name, brand_name, selling_price, image_url
       FROM products WHERE is_active=1 AND (name LIKE ? OR sku LIKE ? OR brand_name LIKE ?)
       ORDER BY is_in_stock DESC, is_anchor DESC, product_id ASC LIMIT 6`,
      [like, like, like]
    );
    const [categories] = await pool.query('SELECT name, sku_count FROM categories WHERE is_active=1 AND name LIKE ? ORDER BY sku_count DESC LIMIT 4', [like]);
    const [brands] = await pool.query('SELECT name, sku_count FROM brands WHERE is_active=1 AND name LIKE ? ORDER BY sku_count DESC LIMIT 4', [like]);
    res.json({ products, categories, brands });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Quick-Order Batch Lookup by SKU (must stay BEFORE /products/:slug)
router.post('/products/batch-sku', async (req, res) => {
  try {
    const entries = Array.isArray(req.body?.entries) ? req.body.entries.slice(0, 50) : [];
    const skus = [...new Set(entries.map((e) => String(e.sku || '').trim().toUpperCase()).filter(Boolean))];
    if (!skus.length) return res.status(400).json({ error: 'Enter at least one valid SKU code' });

    const [rows] = await pool.query(
      `SELECT product_id, sku, slug, name, brand_name, selling_price, mrp, gst_pct, tier_prices_json, is_in_stock, stock_qty, image_url
       FROM products WHERE is_active = 1 AND UPPER(sku) IN (?)`,
      [skus]
    );
    const bySku = new Map(rows.map((r) => [String(r.sku).toUpperCase(), r]));
    const matched = [];
    const missing = [];
    for (const entry of entries) {
      const s = String(entry.sku || '').trim().toUpperCase();
      if (!s) continue;
      const p = bySku.get(s);
      if (p && p.is_in_stock) matched.push({ ...p, requested_qty: Math.max(1, parseInt(String(entry.qty || 1), 10) || 1) });
      else missing.push(s);
    }
    res.json({ matched, missing });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/products', async (req, res) => {
  try {
    const {
      q = '', category = '', brand = '', activity = '', minPrice = '', maxPrice = '',
      minDiscount = '', express = '', inStock = '', hasTier = '', anchor = '', oem = '',
      sort = 'popular', page = '1', limit = '24',
    } = req.query;

    const splitMulti = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
    const where = ['is_active = 1'];
    const params = [];

    if (String(q).trim()) {
      const term = String(q).trim();
      where.push('(name LIKE ? OR sku LIKE ? OR brand_name LIKE ? OR l1_category LIKE ? OR l2_category LIKE ?)');
      const like = `%${term}%`;
      params.push(like, like, like, like, like);
    }
    const cats = splitMulti(category);
    if (cats.length) {
      where.push('(l1_category IN (?) OR l2_category IN (?))');
      params.push(cats, cats);
    }
    const brands = splitMulti(brand);
    if (brands.length) {
      where.push('brand_name IN (?)');
      params.push(brands);
    }
    const acts = splitMulti(activity);
    if (acts.length) {
      where.push('clinical_activity IN (?)');
      params.push(acts);
    }
    if (minPrice !== '' && Number.isFinite(Number(minPrice))) {
      where.push('selling_price >= ?');
      params.push(Number(minPrice));
    }
    if (maxPrice !== '' && Number.isFinite(Number(maxPrice))) {
      where.push('selling_price <= ?');
      params.push(Number(maxPrice));
    }
    if (minDiscount !== '' && Number.isFinite(Number(minDiscount))) {
      where.push('discount_pct >= ?');
      params.push(Number(minDiscount));
    }
    if (express === '1') where.push('express_delivery = 1');
    if (inStock === '1') where.push('is_in_stock = 1');
    if (hasTier === '1') where.push("tier_prices_json IS NOT NULL AND tier_prices_json != '[]' AND tier_prices_json != ''");
    if (anchor === '1') where.push('is_anchor = 1');
    if (oem === '1') where.push('is_oem_target = 1');

    let orderBy = 'is_in_stock DESC, is_anchor DESC, rating_count DESC, discount_pct DESC, product_id ASC';
    if (sort === 'price_asc') orderBy = 'is_in_stock DESC, selling_price ASC';
    else if (sort === 'price_desc') orderBy = 'is_in_stock DESC, selling_price DESC';
    else if (sort === 'discount') orderBy = 'is_in_stock DESC, discount_pct DESC';
    else if (sort === 'rating') orderBy = 'is_in_stock DESC, rating_avg DESC, rating_count DESC';
    else if (sort === 'newest') orderBy = 'product_id DESC';

    const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
    const lim = Math.min(60, Math.max(1, parseInt(String(limit), 10) || 24));
    const offset = (pageNum - 1) * lim;
    const wSql = where.join(' AND ');

    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM products WHERE ${wSql}`, params);
    const [items] = await pool.query(
      `SELECT product_id, sku, slug, name, master_category, clinical_activity, l1_category, l2_category, brand_name,
              is_inhouse, is_anchor, is_oem_target, mrp, selling_price, discount_pct, gst_pct, tier_prices_json,
              is_in_stock, stock_qty, dispatch_days, express_delivery, is_cod, rating_avg, rating_count, image_url
       FROM products WHERE ${wSql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
      [...params, lim, offset]
    );

    res.json({
      items,
      pagination: { total, page: pageNum, limit: lim, totalPages: Math.max(1, Math.ceil(total / lim)) },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/products/:slug', async (req, res) => {
  try {
    const slugOrId = req.params.slug;
    const isNum = /^\d+$/.test(slugOrId);
    const [rows] = await pool.query(
      `SELECT * FROM products WHERE is_active = 1 AND ${isNum ? 'product_id = ?' : 'slug = ?'} LIMIT 1`,
      [isNum ? Number(slugOrId) : slugOrId]
    );
    if (!rows.length) return res.status(404).json({ error: 'Product not found' });

    const product = rows[0];
    const [related] = await pool.query(
      `SELECT product_id, sku, slug, name, brand_name, l1_category, mrp, selling_price, discount_pct, gst_pct, tier_prices_json, is_in_stock, is_anchor, rating_avg, image_url
       FROM products WHERE is_active = 1 AND is_in_stock = 1 AND product_id != ? AND (l1_category = ? OR brand_name = ?)
       ORDER BY (l1_category = ?) DESC, is_anchor DESC LIMIT 8`,
      [product.product_id, product.l1_category, product.brand_name, product.l1_category]
    );
    const [reviews] = await pool.query(
      'SELECT * FROM product_reviews WHERE product_id = ? AND is_approved = 1 ORDER BY id DESC LIMIT 20',
      [product.product_id]
    );

    res.json({ product, related, reviews });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/products/:id/reviews', async (req, res) => {
  try {
    const productId = Number(req.params.id);
    const { reviewer_name, clinic_or_city = '', rating = 5, title = '', comment } = req.body || {};
    if (!reviewer_name || !comment) return res.status(400).json({ error: 'Name and review comment are required' });
    const cleanRating = Math.min(5, Math.max(1, Number(rating) || 5));
    await pool.query(
      'INSERT INTO product_reviews (product_id, reviewer_name, clinic_or_city, rating, title, comment, is_verified, is_approved) VALUES (?, ?, ?, ?, ?, ?, 1, 1)',
      [productId, reviewer_name.trim(), clinic_or_city.trim(), cleanRating, title.trim(), comment.trim()]
    );
    await pool.query(
      'UPDATE products SET rating_count = rating_count + 1, rating_avg = COALESCE((SELECT ROUND(AVG(rating), 2) FROM product_reviews WHERE product_id=? AND is_approved=1), rating_avg) WHERE product_id=?',
      [productId, productId]
    );
    res.status(201).json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/quotes', async (req, res) => {
  try {
    const { product_id = null, product_name = '', requester_name, organization = '', phone, email = '', city = '', qty_requested = 1, target_price = 0, notes = '' } = req.body || {};
    if (!requester_name || !phone) return res.status(400).json({ error: 'Contact name and phone are required' });
    const [resIns] = await pool.query(
      `INSERT INTO quote_requests (product_id, product_name, requester_name, organization, phone, email, city, qty_requested, target_price, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [product_id || null, product_name, requester_name.trim(), organization.trim(), phone.trim(), email.trim(), city.trim(), Math.max(1, Number(qty_requested) || 1), Number(target_price || 0), notes.trim()]
    );
    res.status(201).json({ id: resIns.insertId, message: 'Quote request logged! Sales team will respond within 2 hours.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/newsletter', async (req, res) => {
  try {
    const { contact, channel = 'email', city = '' } = req.body || {};
    if (!contact) return res.status(400).json({ error: 'Enter email or WhatsApp mobile' });
    await pool.query(
      'INSERT INTO newsletter_subscribers (contact, channel, city) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE city=VALUES(city)',
      [String(contact).trim(), channel, city.trim()]
    );
    res.status(201).json({ message: 'Subscribed to Mediverse weekly dental price-drop & flash deal alerts!' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/coupons/validate', async (req, res) => {
  try {
    const { code, subtotal = 0 } = req.body || {};
    if (!code) return res.status(400).json({ error: 'Enter a promo code' });

    const [rows] = await pool.query(
      'SELECT * FROM coupons WHERE UPPER(code) = UPPER(?) AND is_active = 1 AND (valid_until IS NULL OR valid_until >= CURDATE()) AND used_count < usage_limit LIMIT 1',
      [String(code).trim()]
    );
    if (!rows.length) return res.status(404).json({ error: 'Invalid or expired promo code' });

    const c = rows[0];
    const amt = Number(subtotal);
    if (amt < Number(c.min_order_amount)) {
      return res.status(400).json({ error: `Minimum order ₹${Number(c.min_order_amount).toLocaleString()} required for ${c.code}` });
    }
    let discount = c.discount_type === 'percent' ? (amt * Number(c.discount_value)) / 100 : Number(c.discount_value);
    if (Number(c.max_discount) > 0) discount = Math.min(discount, Number(c.max_discount));
    discount = +discount.toFixed(2);

    res.json({ valid: true, coupon: { code: c.code, description: c.description, discount } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/orders', async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { customer_id: bodyCustId = null, customer_name, clinic_name = '', phone, email = '', gstin = '', shipping_address, city, state, pincode, payment_method = 'COD', coupon_code = '', redeem_coins = false, notes = '', items = [] } = req.body || {};
    const customer_id = optionalCustomerId(req) || bodyCustId;
    if (!customer_name || !phone || !shipping_address || !city || !state || !pincode || !Array.isArray(items) || !items.length) {
      return res.status(400).json({ error: 'Customer contact, complete shipping address, and cart items are required' });
    }

    await conn.beginTransaction();
    const settings = await getSettingsMap();
    const siteCfg = settings.site_config || {};
    const homeState = String(siteCfg.home_state || 'Delhi').toLowerCase();
    const freeShipAt = Number(siteCfg.free_shipping_threshold ?? 2500);
    const stdShipFee = Number(siteCfg.standard_shipping_fee ?? 149);

    const pids = items.map((i) => Number(i.product_id)).filter(Boolean);
    if (!pids.length) throw new Error('Invalid cart items');
    const [dbProducts] = await conn.query('SELECT * FROM products WHERE product_id IN (?) AND is_active = 1', [pids]);
    const prodMap = new Map(dbProducts.map((p) => [Number(p.product_id), p]));

    const kitIds = [...new Set(items.map((i) => Number(i.kit_id)).filter(Boolean))];
    let kitMap = new Map();
    if (kitIds.length) {
      const [dbKits] = await conn.query('SELECT id, discount_pct, items_json FROM kit_bundles WHERE id IN (?) AND is_active=1', [kitIds]);
      for (const k of dbKits) {
        const allowed = new Set(parseTierPrices(k.items_json).map((x) => Number(x.product_id)));
        kitMap.set(Number(k.id), { discount_pct: Number(k.discount_pct || 0), allowed });
      }
    }

    let subtotalExGst = 0;
    let gstTotal = 0;
    let itemsTotalIncl = 0;
    const computedItems = [];

    for (const ci of items) {
      const p = prodMap.get(Number(ci.product_id));
      if (!p) throw new Error(`Product ${ci.product_id} is unavailable`);
      const qty = Math.max(1, parseInt(String(ci.qty), 10) || 1);
      let unitIncl = effectiveUnitPrice(p.selling_price, p.tier_prices_json, qty);
      const kitEntry = ci.kit_id ? kitMap.get(Number(ci.kit_id)) : null;
      if (kitEntry && kitEntry.allowed.has(Number(p.product_id)) && kitEntry.discount_pct > 0) {
        unitIncl = +(unitIncl * (1 - kitEntry.discount_pct / 100)).toFixed(2);
      }
      const gstPct = Number(p.gst_pct || 5);
      const unitEx = +(unitIncl / (1 + gstPct / 100)).toFixed(2);
      const lineTotal = +(unitIncl * qty).toFixed(2);
      const lineEx = +(unitEx * qty).toFixed(2);
      const taxAmt = +(lineTotal - lineEx).toFixed(2);

      subtotalExGst += lineEx;
      gstTotal += taxAmt;
      itemsTotalIncl += lineTotal;
      computedItems.push({ product_id: p.product_id, sku: p.sku, name: p.name, qty, unitIncl, unitEx, gstPct, taxAmt, lineTotal });
    }

    let discountTotal = 0;
    let appliedCoupon = '';
    if (String(coupon_code).trim()) {
      const [cRows] = await conn.query(
        'SELECT * FROM coupons WHERE UPPER(code)=UPPER(?) AND is_active=1 AND (valid_until IS NULL OR valid_until>=CURDATE()) AND used_count < usage_limit LIMIT 1',
        [String(coupon_code).trim()]
      );
      if (cRows.length && itemsTotalIncl >= Number(cRows[0].min_order_amount)) {
        const c = cRows[0];
        discountTotal = c.discount_type === 'percent' ? (itemsTotalIncl * Number(c.discount_value)) / 100 : Number(c.discount_value);
        if (Number(c.max_discount) > 0) discountTotal = Math.min(discountTotal, Number(c.max_discount));
        discountTotal = +discountTotal.toFixed(2);
        appliedCoupon = c.code;
        await conn.query('UPDATE coupons SET used_count = used_count + 1 WHERE id = ?', [c.id]);
      }
    }

    const memCfg = settings.membership_config || {};
    let isPlusMember = false;
    let coinsUsed = 0;
    if (customer_id) {
      const [mRows] = await conn.query('SELECT membership_tier, reward_points FROM customers WHERE id = ? FOR UPDATE', [Number(customer_id)]);
      if (mRows.length) {
        isPlusMember = Boolean(mRows[0].membership_tier === 'Mediverse Plus' && memCfg.free_delivery_all_orders !== false);
        const availCoins = Number(mRows[0].reward_points || 0);
        if (redeem_coins && availCoins > 0) {
          const maxCap = Math.floor(Math.max(0, itemsTotalIncl - discountTotal) * 0.25);
          coinsUsed = Math.min(availCoins, maxCap);
          if (coinsUsed > 0) {
            discountTotal = +(discountTotal + coinsUsed).toFixed(2);
            await conn.query('UPDATE customers SET reward_points = reward_points - ? WHERE id = ?', [coinsUsed, Number(customer_id)]);
          }
        }
      }
    }
    const shippingFee = isPlusMember || itemsTotalIncl >= freeShipAt ? 0 : stdShipFee;
    const grandTotal = +Math.max(0, itemsTotalIncl + shippingFee - discountTotal).toFixed(2);
    const orderNo = `MV-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 899999)}`;

    const [ordRes] = await conn.query(
      `INSERT INTO orders (order_number, customer_id, customer_name, clinic_name, phone, email, gstin, shipping_address, city, state, pincode,
        subtotal_ex_gst, gst_total, shipping_fee, discount_total, coupon_code, grand_total, payment_method, payment_status, order_status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Placed', ?)`,
      [
        orderNo, customer_id || null, customer_name.trim(), clinic_name.trim(), phone.trim(), email.trim(), gstin.trim().toUpperCase(),
        shipping_address.trim(), city.trim(), state.trim(), pincode.trim(),
        +subtotalExGst.toFixed(2), +gstTotal.toFixed(2), shippingFee, discountTotal, appliedCoupon, grandTotal,
        payment_method, payment_method === 'UPI' ? 'Paid' : 'Pending', notes.trim(),
      ]
    );
    const orderId = ordRes.insertId;

    for (const it of computedItems) {
      await conn.query(
        `INSERT INTO order_items (order_id, product_id, sku, product_name, qty, unit_price_incl_gst, unit_price_ex_gst, gst_pct, tax_amount, line_total, batch_no, expiry_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [orderId, it.product_id, it.sku, it.name, it.qty, it.unitIncl, it.unitEx, it.gstPct, it.taxAmt, it.lineTotal, `MV${new Date().getFullYear().toString().slice(-2)}`, '2028-12']
      );
      await conn.query('UPDATE products SET stock_qty = GREATEST(0, stock_qty - ?) WHERE product_id = ?', [it.qty, it.product_id]);
    }

    const isIgst = state.trim().toLowerCase() !== homeState ? 1 : 0;
    const halfGst = +(gstTotal / 2).toFixed(2);
    const invNo = `INV-MV-${orderId.toString().padStart(5, '0')}`;
    await conn.query(
      `INSERT INTO invoices (invoice_number, order_id, invoice_date, due_date, place_of_supply, is_igst, taxable_value, cgst_amount, sgst_amount, igst_amount, total_amount, status)
       VALUES (?, ?, CURDATE(), DATE_ADD(CURDATE(), INTERVAL ? DAY), ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        invNo, orderId, payment_method === 'Net-15 Credit' ? 15 : 0, `${state.trim()}`, isIgst,
        +subtotalExGst.toFixed(2), isIgst ? 0 : halfGst, isIgst ? 0 : +(gstTotal - halfGst).toFixed(2),
        isIgst ? +gstTotal.toFixed(2) : 0, grandTotal, payment_method === 'UPI' ? 'Paid' : 'Issued',
      ]
    );

    const isNcr = ['delhi', 'new delhi', 'gurugram', 'gurgaon', 'noida', 'greater noida', 'faridabad', 'ghaziabad'].includes(city.trim().toLowerCase());
    await conn.query(
      `INSERT INTO deliveries (order_id, courier_partner, dispatch_warehouse, expected_delivery, delivery_status, tracking_notes)
       VALUES (?, ?, ?, DATE_ADD(CURDATE(), INTERVAL ? DAY), 'Pending Dispatch', 'Order received and queued for warehouse QC')`,
      [orderId, isNcr ? 'Mediverse Express NCR' : 'Delhivery Air B2B', siteCfg.warehouse_address || 'Okhla Central Hub, New Delhi', isNcr ? 1 : 4]
    );

    let earnedCoins = 0;
    if (customer_id) {
      if (coinsUsed > 0) {
        await conn.query(
          'INSERT INTO reward_transactions (customer_id, order_id, points, tx_type, description) VALUES (?, ?, ?, "redeemed", ?)',
          [Number(customer_id), orderId, -coinsUsed, `Redeemed ${coinsUsed} Coins on Order ${orderNo}`]
        );
      }
      const earnPct = Math.max(0, Number(memCfg.reward_earn_pct ?? 2)) / 100;
      earnedCoins = earnPct > 0 ? Math.max(5, Math.floor(grandTotal * earnPct)) : 0;
      if (earnedCoins > 0) {
        await conn.query('UPDATE customers SET reward_points = reward_points + ? WHERE id = ?', [earnedCoins, Number(customer_id)]);
        await conn.query(
          'INSERT INTO reward_transactions (customer_id, order_id, points, tx_type, description) VALUES (?, ?, ?, "earned", ?)',
          [Number(customer_id), orderId, earnedCoins, `Earned ${Number(memCfg.reward_earn_pct ?? 2)}% Coins on Order ${orderNo}`]
        );
      }
    }

    await conn.commit();
    res.status(201).json({ order_number: orderNo, invoice_number: invNo, order_id: orderId, grand_total: grandTotal, coins_used: coinsUsed, coins_earned: earnedCoins });
  } catch (err) {
    await conn.rollback();
    res.status(400).json({ error: err.message });
  } finally {
    conn.release();
  }
});

router.get('/orders/track', async (req, res) => {
  try {
    const orderNumber = String(req.query.orderNumber || '').trim();
    const phone = String(req.query.phone || '').trim();
    if (!orderNumber) return res.status(400).json({ error: 'Order number is required' });

    const [orders] = await pool.query(
      'SELECT * FROM orders WHERE order_number = ? AND (? = "" OR phone LIKE ?) LIMIT 1',
      [orderNumber, phone, `%${phone.slice(-6)}%`]
    );
    if (!orders.length) return res.status(404).json({ error: 'Order not found. Check order number & phone.' });

    const order = orders[0];
    const [items] = await pool.query('SELECT * FROM order_items WHERE order_id = ?', [order.id]);
    const [deliveries] = await pool.query('SELECT * FROM deliveries WHERE order_id = ? LIMIT 1', [order.id]);
    const [invoices] = await pool.query('SELECT * FROM invoices WHERE order_id = ? LIMIT 1', [order.id]);
    const settings = await getSettingsMap();

    res.json({ order, items, delivery: deliveries[0] || null, invoice: invoices[0] || null, site: settings.site_config || {} });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Registered Customer Portal Endpoints
router.get('/customer/orders', requireCustomer(), async (req, res) => {
  try {
    const c = req.customer;
    const [orders] = await pool.query(
      `SELECT o.*, d.delivery_status, d.awb_number, d.courier_partner, d.expected_delivery, d.tracking_notes,
              i.id AS invoice_id, i.invoice_number, i.status AS invoice_status
       FROM orders o LEFT JOIN deliveries d ON d.order_id=o.id LEFT JOIN invoices i ON i.order_id=o.id
       WHERE o.customer_id = ? OR o.phone = ? ORDER BY o.id DESC LIMIT 60`,
      [c.id, c.phone]
    );

    const ordIds = orders.map((o) => o.id);
    let itemsByOrder = new Map();
    if (ordIds.length) {
      const [ordItems] = await pool.query(
        `SELECT oi.*, p.image_url, p.slug FROM order_items oi LEFT JOIN products p ON p.product_id=oi.product_id WHERE oi.order_id IN (?)`,
        [ordIds]
      );
      for (const it of ordItems) {
        if (!itemsByOrder.has(it.order_id)) itemsByOrder.set(it.order_id, []);
        itemsByOrder.get(it.order_id).push(it);
      }
    }
    const enrichedOrders = orders.map((o) => ({ ...o, items: itemsByOrder.get(o.id) || [] }));

    const [addresses] = await pool.query('SELECT * FROM customer_addresses WHERE customer_id = ? ORDER BY is_default DESC, id DESC', [c.id]);
    const [rewards] = await pool.query('SELECT * FROM reward_transactions WHERE customer_id = ? ORDER BY id DESC LIMIT 40', [c.id]);
    const [returns] = await pool.query('SELECT * FROM return_requests WHERE customer_id = ? ORDER BY id DESC LIMIT 30', [c.id]);
    const [tickets] = await pool.query('SELECT * FROM support_tickets WHERE customer_id = ? ORDER BY id DESC LIMIT 30', [c.id]);
    const [coupons] = await pool.query('SELECT * FROM coupons WHERE is_active = 1 AND (valid_until IS NULL OR valid_until >= CURDATE()) ORDER BY id DESC');
    const [quotes] = await pool.query('SELECT * FROM quote_requests WHERE phone = ? ORDER BY id DESC LIMIT 20', [c.phone]);

    res.json({ customer: c, orders: enrichedOrders, addresses, rewards, returns, tickets, coupons, quotes });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/customer/invoices/:orderId', requireCustomer(), async (req, res) => {
  try {
    const oid = Number(req.params.orderId);
    const [ords] = await pool.query('SELECT * FROM orders WHERE id = ? AND (customer_id = ? OR phone = ?) LIMIT 1', [oid, req.customer.id, req.customer.phone]);
    if (!ords.length) return res.status(404).json({ error: 'Order invoice not found' });
    const [invs] = await pool.query('SELECT * FROM invoices WHERE order_id = ? LIMIT 1', [oid]);
    const [items] = await pool.query('SELECT * FROM order_items WHERE order_id = ?', [oid]);
    const settings = await getSettingsMap();
    res.json({ invoice: invs[0] || null, order: ords[0], items, site: settings.site_config || {} });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/customer/orders/:id/items', requireCustomer(), async (req, res) => {
  const [items] = await pool.query(
    'SELECT p.product_id, p.sku, p.slug, p.name, p.brand_name, p.selling_price, p.mrp, p.gst_pct, p.tier_prices_json, p.image_url, oi.qty FROM order_items oi JOIN products p ON p.product_id=oi.product_id WHERE oi.order_id=?',
    [Number(req.params.id)]
  );
  res.json({ items });
});

router.put('/customer/profile', requireCustomer(), async (req, res) => {
  try {
    const { name, clinic_or_org = '', customer_type = 'individual', email = '', gstin = '', city = '', state = 'Delhi', pincode = '', address = '' } = req.body || {};
    if (!name) return res.status(400).json({ error: 'Name is required' });
    await pool.query(
      'UPDATE customers SET name=?, clinic_or_org=?, customer_type=?, email=?, gstin=?, city=?, state=?, pincode=?, address=? WHERE id=?',
      [name.trim(), clinic_or_org.trim(), customer_type, email.trim().toLowerCase(), gstin.trim().toUpperCase(), city.trim(), state.trim(), pincode.trim(), address.trim(), req.customer.id]
    );
    const [rows] = await pool.query('SELECT id, name, clinic_or_org, customer_type, phone, email, gstin, city, state, pincode, address, credit_limit, reward_points, membership_tier, referral_code FROM customers WHERE id=?', [req.customer.id]);
    res.json({ customer: rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/customer/password', requireCustomer(), async (req, res) => {
  try {
    const { current_password, new_password } = req.body || {};
    if (!current_password || !new_password || String(new_password).length < 6) {
      return res.status(400).json({ error: 'Current password & new password (min 6 chars) required' });
    }
    const [rows] = await pool.query('SELECT password_hash FROM customers WHERE id=?', [req.customer.id]);
    const ok = await bcrypt.compare(String(current_password), rows[0].password_hash);
    if (!ok) return res.status(400).json({ error: 'Current password is incorrect' });
    const hash = await bcrypt.hash(String(new_password), 10);
    await pool.query('UPDATE customers SET password_hash=? WHERE id=?', [hash, req.customer.id]);
    res.json({ ok: true, message: 'Password updated cleanly!' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/customer/addresses', requireCustomer(), async (req, res) => {
  try {
    const { label = 'Home', recipient_name, phone, address_line, city, state = 'Delhi', pincode, is_default = 0 } = req.body || {};
    if (!recipient_name || !phone || !address_line || !city || !pincode) {
      return res.status(400).json({ error: 'Recipient, phone, address, city & PIN code are required' });
    }
    if (is_default) {
      await pool.query('UPDATE customer_addresses SET is_default=0 WHERE customer_id=?', [req.customer.id]);
    }
    const [r] = await pool.query(
      'INSERT INTO customer_addresses (customer_id, label, recipient_name, phone, address_line, city, state, pincode, is_default) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [req.customer.id, label, recipient_name.trim(), phone.trim(), address_line.trim(), city.trim(), state.trim(), pincode.trim(), is_default ? 1 : 0]
    );
    res.status(201).json({ id: r.insertId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/customer/addresses/:id/default', requireCustomer(), async (req, res) => {
  await pool.query('UPDATE customer_addresses SET is_default=0 WHERE customer_id=?', [req.customer.id]);
  await pool.query('UPDATE customer_addresses SET is_default=1 WHERE id=? AND customer_id=?', [Number(req.params.id), req.customer.id]);
  res.json({ ok: true });
});

router.delete('/customer/addresses/:id', requireCustomer(), async (req, res) => {
  await pool.query('DELETE FROM customer_addresses WHERE id=? AND customer_id=?', [Number(req.params.id), req.customer.id]);
  res.json({ ok: true });
});

router.post('/customer/returns', requireCustomer(), async (req, res) => {
  try {
    const { order_number, reason, resolution_type = 'Replacement', comments = '' } = req.body || {};
    if (!order_number || !reason) return res.status(400).json({ error: 'Order number & reason required' });
    const [ords] = await pool.query('SELECT id, order_number FROM orders WHERE order_number=? AND (customer_id=? OR phone=?) LIMIT 1', [order_number.trim(), req.customer.id, req.customer.phone]);
    if (!ords.length) return res.status(404).json({ error: 'Order not found in your account' });
    await pool.query(
      'INSERT INTO return_requests (order_id, order_number, customer_id, reason, resolution_type, comments) VALUES (?, ?, ?, ?, ?, ?)',
      [ords[0].id, ords[0].order_number, req.customer.id, reason, resolution_type, comments]
    );
    res.status(201).json({ message: 'Return / replacement request submitted!' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/customer/tickets', requireCustomer(), async (req, res) => {
  try {
    const { order_number = '', subject, message } = req.body || {};
    if (!subject || !message) return res.status(400).json({ error: 'Subject & message required' });
    const tNo = `TKT-${Math.floor(10000 + Math.random() * 89999)}`;
    await pool.query(
      'INSERT INTO support_tickets (ticket_no, customer_id, order_number, subject, message) VALUES (?, ?, ?, ?, ?)',
      [tNo, req.customer.id, order_number.trim(), subject.trim(), message.trim()]
    );
    res.status(201).json({ ticket_no: tNo, message: `Support ticket ${tNo} created!` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/customer/membership', requireCustomer(), async (req, res) => {
  await pool.query("UPDATE customers SET membership_tier='Mediverse Plus' WHERE id=?", [req.customer.id]);
  res.json({ membership_tier: 'Mediverse Plus', message: 'Mediverse Plus Free-Delivery Membership activated!' });
});

router.post('/orders/:orderNumber/cancel', async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const ordNo = String(req.params.orderNumber || '').trim();
    const { phone = '', reason = 'Cancelled by buyer' } = req.body || {};
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM orders WHERE order_number = ? LIMIT 1', [ordNo]);
    if (!rows.length) return res.status(404).json({ error: 'Order not found' });
    const o = rows[0];
    if (phone && !String(o.phone).includes(String(phone).slice(-6))) {
      return res.status(403).json({ error: 'Phone number does not match this order' });
    }
    if (!['Placed', 'Confirmed'].includes(o.order_status)) {
      return res.status(400).json({ error: `Cannot cancel order in "${o.order_status}" stage` });
    }
    const [items] = await conn.query('SELECT product_id, qty FROM order_items WHERE order_id = ?', [o.id]);
    for (const it of items) {
      await conn.query('UPDATE products SET stock_qty = stock_qty + ? WHERE product_id = ?', [it.qty, it.product_id]);
    }
    await conn.query("UPDATE orders SET order_status='Cancelled', notes=CONCAT(COALESCE(notes,''), ' | ', ?) WHERE id=?", [reason, o.id]);
    await conn.query("UPDATE invoices SET status='Void' WHERE order_id=?", [o.id]);
    await conn.query("UPDATE deliveries SET delivery_status='RTO', tracking_notes=? WHERE order_id=?", [reason, o.id]);
    await conn.commit();
    res.json({ ok: true, message: `Order ${ordNo} cancelled and inventory restored.` });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: err.message });
  } finally {
    conn.release();
  }
});

router.post('/leads', async (req, res) => {
  try {
    const { source_type = 'inquiry', name, city = '', state = '', phone, email = '', notes = '' } = req.body || {};
    if (!name || !phone) return res.status(400).json({ error: 'Name / Organization and Phone are required' });
    const [resIns] = await pool.query(
      'INSERT INTO crm_leads (source_type, name, city, state, phone, email, notes, stage) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [source_type, name.trim(), city.trim(), state.trim(), phone.trim(), email.trim(), notes.trim(), 'Prospected']
    );
    res.status(201).json({ id: resIns.insertId, message: 'Thank you! Mediverse B2B team will contact you shortly.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/directory', async (req, res) => {
  try {
    const { type = '', q = '', socials = '1', limit = '36' } = req.query;
    const where = ["source_type IN ('clinic', 'college', 'hospital')"];
    const params = [];
    if (['clinic', 'college', 'hospital'].includes(String(type))) {
      where.push('source_type = ?');
      params.push(String(type));
    }
    if (String(q).trim()) {
      const like = `%${String(q).trim()}%`;
      where.push('(name LIKE ? OR city LIKE ? OR state LIKE ?)');
      params.push(like, like, like);
    }
    if (socials === '1') {
      where.push("(trim(coalesce(instagram_url,''))!='' OR trim(coalesce(facebook_url,''))!='' OR trim(coalesce(linkedin_url,''))!='' OR trim(coalesce(youtube_url,''))!='' OR trim(coalesce(website_url,''))!='')");
    }
    const wSql = where.join(' AND ');
    const lim = Math.min(60, Math.max(6, parseInt(String(limit), 10) || 36));
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM crm_leads WHERE ${wSql}`, params);
    const [items] = await pool.query(
      `SELECT id, source_type, name, city, state, website_url, instagram_url, facebook_url, linkedin_url, youtube_url
       FROM crm_leads
       WHERE ${wSql}
       ORDER BY
         (CASE WHEN trim(coalesce(instagram_url,''))!='' OR trim(coalesce(facebook_url,''))!='' OR trim(coalesce(linkedin_url,''))!='' OR trim(coalesce(youtube_url,''))!='' THEN 0 ELSE 1 END),
         (CASE WHEN trim(coalesce(website_url,''))!='' THEN 0 ELSE 1 END),
         id ASC
       LIMIT ?`,
      [...params, lim]
    );
    res.json({ total, items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
