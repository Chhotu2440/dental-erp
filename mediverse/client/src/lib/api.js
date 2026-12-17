const API_BASE = '/api';

export const FALLBACK_IMG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320"><rect width="320" height="320" fill="#f8fafc"/><rect x="40" y="40" width="240" height="240" rx="28" fill="#e0f2fe"/><text x="160" y="152" text-anchor="middle" font-family="Arial,sans-serif" font-size="26" font-weight="bold" fill="#075985">MEDIVERSE</text><text x="160" y="182" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" fill="#0d9488">DENTAL B2B SUPPLY</text></svg>'
  );

export async function apiFetch(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  } else if (path.startsWith('/admin') || path === '/auth/me') {
    const staffToken = localStorage.getItem('mv_staff_token');
    if (staffToken) headers.Authorization = `Bearer ${staffToken}`;
  } else if (path.startsWith('/customer')) {
    const custToken = localStorage.getItem('mv_cust_token');
    if (custToken) headers.Authorization = `Bearer ${custToken}`;
  }
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export function formatINR(val, decimals = 0) {
  return `₹${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function parseJsonSafe(raw, fallback = []) {
  try {
    let val = typeof raw === 'string' ? JSON.parse(raw) : (raw ?? fallback);
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
        val = JSON.parse(trimmed);
      } else {
        const parsedSlabs = [];
        const re = /qty\s*(\d+)\+?\s*[:@-]?\s*₹?\s*([\d,.]+)/gi;
        let m;
        while ((m = re.exec(trimmed)) !== null) {
          parsedSlabs.push({ qty: Number(m[1]), price: Number(String(m[2]).replace(/,/g, '')) });
        }
        return parsedSlabs.length ? parsedSlabs : fallback;
      }
    }
    return val ?? fallback;
  } catch {
    if (typeof raw === 'string') {
      const parsedSlabs = [];
      const re = /qty\s*(\d+)\+?\s*[:@-]?\s*₹?\s*([\d,.]+)/gi;
      let m;
      while ((m = re.exec(raw)) !== null) {
        parsedSlabs.push({ qty: Number(m[1]), price: Number(String(m[2]).replace(/,/g, '')) });
      }
      if (parsedSlabs.length) return parsedSlabs;
    }
    return fallback;
  }
}

export function getEffectiveTierPrice(baseSelling, tierRaw, qty) {
  const tiers = parseJsonSafe(tierRaw, []);
  let best = Number(baseSelling || 0);
  if (Array.isArray(tiers)) {
    for (const t of tiers) {
      const minQ = Number(t.qty || t.min_qty || 0);
      const p = Number(t.price || t.tier_price || 0);
      if (minQ > 0 && qty >= minQ && p > 0 && p < best) best = p;
    }
  }
  return best;
}

export function makeWhatsAppUrl(phone, msg) {
  const d = String(phone || '').replace(/\D+/g, '');
  const clean = d.length === 10 ? `91${d}` : d;
  return `https://wa.me/${clean || '919871231810'}?text=${encodeURIComponent(msg || '')}`;
}
