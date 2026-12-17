import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Tag, FileText } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiFetch, formatINR, getEffectiveTierPrice } from '../lib/api';
import SeoHead from '../components/SeoHead';

const STATES = ['Delhi', 'Haryana', 'Uttar Pradesh', 'Maharashtra', 'Karnataka', 'Tamil Nadu', 'Telangana', 'Gujarat', 'Rajasthan', 'Punjab', 'West Bengal', 'Kerala', 'Madhya Pradesh', 'Andhra Pradesh', 'Odisha', 'Bihar', 'Other'];

export default function CheckoutPage() {
  const { cart, cartSummary, clearCart, homeData, customerUser, customerToken } = useStore();
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [form, setForm] = useState({
    customer_name: customerUser?.name || '',
    clinic_name: customerUser?.clinic_or_org || '',
    phone: customerUser?.phone || '',
    email: customerUser?.email || '',
    gstin: customerUser?.gstin || '',
    shipping_address: customerUser?.address || '',
    city: customerUser?.city || '',
    state: customerUser?.state || 'Delhi',
    pincode: customerUser?.pincode || '',
    payment_method: 'UPI',
    notes: '',
  });

  useEffect(() => {
    if (customerUser && !form.phone) {
      setForm((prev) => ({
        ...prev,
        customer_name: customerUser.name || prev.customer_name,
        clinic_name: customerUser.clinic_or_org || prev.clinic_name,
        phone: customerUser.phone || prev.phone,
        email: customerUser.email || prev.email,
        gstin: customerUser.gstin || prev.gstin,
        shipping_address: customerUser.address || prev.shipping_address,
        city: customerUser.city || prev.city,
        state: customerUser.state || prev.state,
        pincode: customerUser.pincode || prev.pincode,
      }));
    }
    if (customerToken) {
      apiFetch('/customer/orders', { token: customerToken })
        .then((res) => {
          setSavedAddresses(res.addresses || []);
          setLiveCoins(Number(res.customer?.reward_points ?? customerUser?.reward_points ?? 0));
        })
        .catch(() => {});
    } else {
      setSavedAddresses([]);
      setLiveCoins(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerUser, customerToken]);
  const [liveCoins, setLiveCoins] = useState(Number(customerUser?.reward_points ?? 0));
  const [redeemCoins, setRedeemCoins] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [discount, setDiscount] = useState(0);
  const [couponMsg, setCouponMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [placed, setPlaced] = useState(null);

  const freeShip = Number(homeData?.settings?.site_config?.free_shipping_threshold ?? 2500);
  const stdShip = Number(homeData?.settings?.site_config?.standard_shipping_fee ?? 149);
  const isPlus = customerUser?.membership_tier === 'Mediverse Plus';
  const shipping = (isPlus || cartSummary.subtotal >= freeShip) ? 0 : stdShip;
  const maxCoinCap = Math.floor(Math.max(0, cartSummary.subtotal - discount) * 0.25);
  const coinDiscount = redeemCoins && customerUser ? Math.min(liveCoins, maxCoinCap) : 0;
  const grandTotal = Math.max(0, cartSummary.subtotal + shipping - discount - coinDiscount);
  const earnPct = Math.max(0, Number(homeData?.settings?.membership_config?.reward_earn_pct ?? 2));
  const estCoins = customerUser && earnPct > 0 ? Math.max(5, Math.floor((grandTotal * earnPct) / 100)) : 0;

  const applyCoupon = async (overrideCode) => {
    const codeToTry = String(typeof overrideCode === 'string' ? overrideCode : couponCode).trim().toUpperCase();
    if (!codeToTry) return;
    setCouponCode(codeToTry);
    setCouponMsg('');
    try {
      const res = await apiFetch('/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({ code: codeToTry, subtotal: cartSummary.subtotal }),
      });
      setDiscount(res.coupon.discount);
      setCouponMsg(`Applied ${res.coupon.code}: -${formatINR(res.coupon.discount)}`);
    } catch (err) {
      setDiscount(0);
      setCouponMsg(err.message);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch('/orders', {
        method: 'POST',
        token: customerToken,
        body: JSON.stringify({
          ...form,
          customer_id: customerUser?.id || null,
          coupon_code: discount > 0 ? couponCode : '',
          redeem_coins: redeemCoins,
          items: cart.map((c) => ({ product_id: c.product_id, qty: c.qty, kit_id: c.kit_id || null })),
        }),
      });
      clearCart();
      setPlaced(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (placed) {
    const upiId = homeData?.settings?.site_config?.upi_id || 'mediversedental@hdfcbank';
    const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent('Mediverse Dental')}&am=${placed.grand_total}&tr=${encodeURIComponent(placed.order_number)}&tn=${encodeURIComponent(`Mediverse Order ${placed.order_number}`)}&cu=INR`;
    return (
      <div className="max-w-2xl mx-auto px-4 py-14 text-center space-y-5">
        <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm space-y-4">
          <CheckCircle2 className="w-16 h-16 text-emerald-600 mx-auto" />
          <h1 className="text-2xl font-extrabold text-slate-900">Order Confirmed!</h1>
          <p className="text-sm text-slate-600">
            Thank you for ordering with <strong>Mediverse</strong>. Your GST Tax Invoice and dispatch AWB have been generated automatically.
          </p>
          <div className="bg-slate-50 border rounded-2xl p-4 text-sm space-y-1">
            <div>Order Number: <strong className="font-mono text-brand-800">{placed.order_number}</strong></div>
            <div>GST Invoice: <strong className="font-mono text-emerald-700">{placed.invoice_number}</strong></div>
            <div>Total Payable: <strong>{formatINR(placed.grand_total, 2)}</strong></div>
            {(placed.coins_used > 0 || placed.coins_earned > 0) && (
              <div className="text-xs text-amber-800 font-bold">
                {placed.coins_used > 0 ? `Redeemed ${placed.coins_used} Coins (-${formatINR(placed.coins_used)}) · ` : ''}
                {placed.coins_earned > 0 ? `Earned +${placed.coins_earned} Coins!` : ''}
              </div>
            )}
            {form.payment_method === 'UPI' && (
              <div className="pt-2 text-xs text-slate-600">
                Pay via UPI ID: <strong className="font-mono text-slate-900">{upiId}</strong>{' '}
                <a href={upiUri} className="ml-2 inline-block bg-emerald-600 text-white px-3 py-1 rounded-lg font-bold">Open UPI App ↗</a>
              </div>
            )}
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link
              to={`/track-order?orderNumber=${encodeURIComponent(placed.order_number)}`}
              className="inline-flex items-center gap-2 bg-brand-800 text-white px-5 py-3 rounded-xl text-sm font-bold"
            >
              <FileText className="w-4 h-4" /> View GST Invoice &amp; Track Delivery
            </Link>
            <Link to="/shop" className="px-5 py-3 rounded-xl border border-slate-200 text-sm font-bold">Continue Shopping</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <SeoHead title="Fast Checkout & Tax Invoice | Mediverse" canonicalPath="/checkout" />
      <h1 className="text-2xl font-extrabold text-slate-900 mb-6">Fast Checkout &amp; Tax Invoice</h1>

      <form onSubmit={handleSubmit} className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 min-w-0 bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-base text-slate-900">1. Delivery &amp; Buyer Details (No Minimum Order)</h2>
            {!customerUser && <Link to="/account" className="text-xs font-bold text-brand-700 hover:underline">Have an account? Sign in →</Link>}
          </div>
          {savedAddresses.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {savedAddresses.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setForm({ ...form, customer_name: a.recipient_name, phone: a.phone, shipping_address: a.address_line, city: a.city, state: a.state, pincode: a.pincode })}
                  className="text-left border border-brand-200 bg-brand-50/70 hover:bg-brand-100 px-3 py-1.5 rounded-xl text-[11px] max-w-full"
                >
                  <strong>{a.label}:</strong> {a.address_line.slice(0, 28)}, {a.city}
                </button>
              ))}
            </div>
          )}
          {error && <div className="bg-red-50 text-red-700 border border-red-200 p-3 rounded-xl text-xs font-semibold">{error}</div>}
          <div className="grid sm:grid-cols-2 gap-3 text-sm">
            <input required placeholder="Full Name *" value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} className="w-full min-w-0 border rounded-xl px-3.5 py-2.5" />
            <input placeholder="Clinic / College / Org (Optional)" value={form.clinic_name} onChange={(e) => setForm({ ...form, clinic_name: e.target.value })} className="w-full min-w-0 border rounded-xl px-3.5 py-2.5" />
            <input required placeholder="Phone / WhatsApp *" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full min-w-0 border rounded-xl px-3.5 py-2.5" />
            <input type="email" placeholder="Email for Order & Invoice" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full min-w-0 border rounded-xl px-3.5 py-2.5" />
            <input placeholder="GSTIN (Optional — only if claiming B2B tax credit)" value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} className="w-full min-w-0 border rounded-xl px-3.5 py-2.5 uppercase font-mono sm:col-span-2" />
            <textarea required placeholder="Complete Street Address *" rows={2} value={form.shipping_address} onChange={(e) => setForm({ ...form, shipping_address: e.target.value })} className="w-full min-w-0 border rounded-xl px-3.5 py-2.5 sm:col-span-2" />
            <input required placeholder="City *" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="w-full min-w-0 border rounded-xl px-3.5 py-2.5" />
            <select value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className="w-full min-w-0 border rounded-xl px-3.5 py-2.5 bg-white">
              {STATES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <input required placeholder="PIN Code *" value={form.pincode} onChange={(e) => setForm({ ...form, pincode: e.target.value })} className="w-full min-w-0 border rounded-xl px-3.5 py-2.5" />
            <select value={form.payment_method} onChange={(e) => setForm({ ...form, payment_method: e.target.value })} className="w-full min-w-0 border rounded-xl px-3.5 py-2.5 bg-white font-semibold">
              {(homeData?.settings?.payment_config?.upi_enabled ?? true) && <option value="UPI">UPI / Instant Pay</option>}
              {(homeData?.settings?.payment_config?.cod_enabled ?? true) && <option value="COD">Cash / UPI on Delivery (COD)</option>}
              {(homeData?.settings?.payment_config?.neft_enabled ?? true) && <option value="NEFT/RTGS">NEFT / RTGS Bank Transfer</option>}
              {(homeData?.settings?.payment_config?.net15_enabled ?? true) && <option value="Net-15 Credit">Net-15 Verified Clinic Credit</option>}
            </select>
          </div>
          <textarea placeholder="Delivery instructions / PO reference" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="w-full min-w-0 border rounded-xl px-3.5 py-2.5 text-sm" />
        </div>

        <div className="lg:col-span-5 min-w-0 bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-4">
          <h2 className="font-bold text-base text-slate-900">2. Promo Code &amp; Final Summary</h2>

          <div className="flex gap-2">
            <input placeholder="Promo code (e.g. MEDIVERSE5)" value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())} className="flex-1 min-w-0 border rounded-xl px-3 py-2 text-xs font-mono uppercase" />
            <button type="button" onClick={() => applyCoupon()} className="shrink-0 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1">
              <Tag className="w-3.5 h-3.5" /> Apply
            </button>
          </div>
          {(homeData?.coupons || []).length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {homeData.coupons.map((cp) => (
                <button
                  key={cp.code}
                  type="button"
                  onClick={() => applyCoupon(cp.code)}
                  title={cp.description}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold transition ${couponCode === cp.code && discount > 0 ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-amber-50/80 border-amber-200 text-amber-900 hover:bg-amber-100'}`}
                >
                  {cp.code}
                </button>
              ))}
            </div>
          )}
          {couponMsg && <div className="text-xs font-semibold text-brand-800">{couponMsg}</div>}

          {customerUser && liveCoins > 0 && (
            <label className="flex items-center justify-between gap-2 bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs cursor-pointer">
              <span className="flex items-center gap-2 font-bold text-amber-900">
                <input type="checkbox" checked={redeemCoins} onChange={(e) => setRedeemCoins(e.target.checked)} className="rounded text-amber-600" />
                <span>Use Mediverse Coins ({liveCoins} avail · max ₹{maxCoinCap})</span>
              </span>
              {coinDiscount > 0 && <span className="font-extrabold text-emerald-700">-{formatINR(coinDiscount)}</span>}
            </label>
          )}

          <div className="border-t pt-3 space-y-2 text-xs max-h-48 overflow-y-auto">
            {cart.map((c) => (
              <div key={c.product_id} className="flex justify-between gap-2">
                <span className="truncate">{c.qty} × {c.name}</span>
                <span className="font-bold shrink-0">{formatINR(getEffectiveTierPrice(c.selling_price, c.tier_prices_json, c.qty) * c.qty, 2)}</span>
              </div>
            ))}
          </div>

          <div className="border-t pt-3 space-y-1.5 text-sm">
            <div className="flex justify-between"><span className="text-slate-600">Subtotal (Incl. GST)</span><span>{formatINR(cartSummary.subtotal, 2)}</span></div>
            <div className="flex justify-between"><span className="text-slate-600">Delivery {isPlus ? '(Mediverse Plus)' : ''}</span><span>{shipping === 0 ? 'FREE' : formatINR(shipping)}</span></div>
            {discount > 0 && <div className="flex justify-between text-emerald-700 font-bold"><span>Coupon Discount</span><span>-{formatINR(discount, 2)}</span></div>}
            {coinDiscount > 0 && <div className="flex justify-between text-amber-700 font-bold"><span>Mediverse Coins</span><span>-{formatINR(coinDiscount, 2)}</span></div>}
            <div className="flex justify-between text-lg font-black text-slate-900 border-t pt-2">
              <span>Grand Total</span>
              <span>{formatINR(grandTotal, 2)}</span>
            </div>
            <div className="text-[11px] text-slate-500">
              Tax mode: {form.state === 'Delhi' ? 'Intra-State CGST + SGST (Delhi 07)' : `Inter-State IGST (${form.state})`}
            </div>
            {estCoins > 0 && (
              <div className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5">
                ★ You will earn +{estCoins} Mediverse Coins ({earnPct}%) after placing this order!
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting || cart.length === 0}
            className="w-full py-3.5 rounded-xl bg-brand-800 hover:bg-brand-900 text-white font-bold text-sm shadow-lg disabled:opacity-40"
          >
            {submitting ? 'Generating Order & GST Invoice...' : `Place Order · ${formatINR(grandTotal, 2)}`}
          </button>
        </div>
      </form>
    </div>
  );
}
