import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Trash2, ArrowRight, ShoppingBag, Layers, Zap } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiFetch, formatINR, getEffectiveTierPrice, parseJsonSafe, FALLBACK_IMG } from '../lib/api';
import ProductCard from '../components/ProductCard';
import SeoHead from '../components/SeoHead';
import AdSlot from '../components/AdSlot';

export default function CartPage() {
  const { cart, cartSummary, addToCart, updateCartQty, removeFromCart, clearCart, homeData, customerUser, showToast } = useStore();
  const [skuBatch, setSkuBatch] = useState('');
  const [skuLoading, setSkuLoading] = useState(false);

  const freeThreshold = Number(homeData?.settings?.site_config?.free_shipping_threshold ?? 2500);
  const stdShip = Number(homeData?.settings?.site_config?.standard_shipping_fee ?? 149);
  const isPlus = customerUser?.membership_tier === 'Mediverse Plus';
  const shipping = isPlus || cartSummary.subtotal >= freeThreshold || cart.length === 0 ? 0 : stdShip;
  const earnPct = Math.max(0, Number(homeData?.settings?.membership_config?.reward_earn_pct ?? 2));
  const estCoins = customerUser && cart.length > 0 && earnPct > 0 ? Math.max(5, Math.floor(((cartSummary.subtotal + shipping) * earnPct) / 100)) : 0;
  const addOns = (homeData?.under199 || []).slice(0, 4);

  const submitQuickSku = async (e) => {
    e.preventDefault();
    const lines = skuBatch.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const entries = lines.map((l) => {
      const [skuPart, qtyPart] = l.split(/[,\s;]+/);
      return { sku: skuPart, qty: Number(qtyPart) || 1 };
    }).filter((x) => x.sku);
    if (!entries.length) return;
    setSkuLoading(true);
    try {
      const res = await apiFetch('/products/batch-sku', { method: 'POST', body: JSON.stringify({ entries }) });
      for (const m of res.matched || []) {
        addToCart(m, m.requested_qty || 1, true);
      }
      const msgParts = [`Added ${res.matched?.length || 0} SKU(s) to cart`];
      if (res.missing?.length) msgParts.push(`Not in stock/missing: ${res.missing.join(', ')}`);
      showToast(msgParts.join(' · '));
      if (res.matched?.length) setSkuBatch('');
    } catch (err) {
      showToast(err.message);
    } finally {
      setSkuLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      <SeoHead title="Shopping Cart | Mediverse" canonicalPath="/cart" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold text-slate-900">Shopping Cart ({cartSummary.count} items)</h1>
        {cart.length > 0 && (
          <button type="button" onClick={clearCart} className="text-xs font-bold text-red-600 hover:underline">
            Clear Cart
          </button>
        )}
      </div>

      {cart.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-4">
          <ShoppingBag className="w-12 h-12 text-slate-300 mx-auto" />
          <div className="text-lg font-bold text-slate-800">Your Mediverse cart is empty</div>
          <Link to="/shop" className="inline-flex items-center gap-2 bg-brand-800 text-white px-6 py-3 rounded-xl font-bold text-sm">
            Browse {Number(homeData?.counts?.products || 16820).toLocaleString()}+ Dental Supplies <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-3">
            {cart.map((item) => {
              const unit = getEffectiveTierPrice(item.selling_price, item.tier_prices_json, item.qty);
              const tiers = parseJsonSafe(item.tier_prices_json, []);
              const nextTier = Array.isArray(tiers)
                ? tiers.find((t) => Number(t.qty || t.min_qty || 0) > item.qty && Number(t.price || t.tier_price || 0) < unit)
                : null;
              const nextQty = nextTier ? Number(nextTier.qty || nextTier.min_qty) : 0;
              const nextPrice = nextTier ? Number(nextTier.price || nextTier.tier_price) : 0;

              return (
                <div key={item.product_id} className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <img
                      src={item.image_url || FALLBACK_IMG}
                      onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = FALLBACK_IMG; }}
                      alt={item.name}
                      className="w-16 h-16 object-contain rounded-xl bg-slate-50 border p-1 shrink-0"
                    />
                    <div>
                      <Link to={`/product/${item.slug}`} className="font-bold text-sm text-slate-900 hover:text-brand-700 line-clamp-2">{item.name}</Link>
                      <div className="text-xs text-slate-500 mt-0.5 font-mono">SKU: {item.sku} · GST {item.gst_pct}%</div>
                      <div className="text-xs font-bold text-brand-800 mt-1">
                        {formatINR(unit, 2)} / unit {unit < item.selling_price && <span className="text-emerald-600">(Bulk Slab Applied!)</span>}
                      </div>
                      {nextTier && (
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.product_id, nextQty)}
                          className="mt-1.5 inline-flex items-center gap-1 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                        >
                          <Layers className="w-3 h-3" /> Upgrade to {nextQty}+ pcs @ {formatINR(nextPrice)}/unit
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4">
                    <div className="inline-flex items-center border border-slate-200 rounded-xl">
                      <button type="button" onClick={() => updateCartQty(item.product_id, item.qty - 1)} className="px-3 py-1.5 font-bold">-</button>
                      <span className="px-3 text-sm font-bold">{item.qty}</span>
                      <button type="button" onClick={() => updateCartQty(item.product_id, item.qty + 1)} className="px-3 py-1.5 font-bold">+</button>
                    </div>
                    <div className="text-right min-w-[90px] font-extrabold text-slate-900">{formatINR(unit * item.qty, 2)}</div>
                    <button type="button" onClick={() => removeFromCart(item.product_id)} className="text-red-500 hover:text-red-700 p-1.5">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 space-y-4 sticky top-28">
            <h2 className="font-extrabold text-lg text-slate-900">Order Summary</h2>
            <div className="space-y-2 text-sm border-t pt-3">
              <div className="flex justify-between"><span className="text-slate-600">Items Subtotal (Incl. GST)</span><span className="font-bold">{formatINR(cartSummary.subtotal, 2)}</span></div>
              <div className="flex justify-between">
                <span className="text-slate-600">Shipping {isPlus ? '(Mediverse Plus)' : ''}</span>
                <span className="font-bold text-emerald-700">{shipping === 0 ? 'FREE' : formatINR(shipping)}</span>
              </div>
              {shipping > 0 && (
                <div className="text-xs text-amber-700 bg-amber-50 p-2.5 rounded-xl">
                  Add {formatINR(freeThreshold - cartSummary.subtotal)} more for FREE shipping (or join <Link to="/account" className="underline font-bold">Mediverse Plus</Link>)!
                </div>
              )}
              <div className="flex justify-between text-base font-black text-slate-900 border-t pt-3">
                <span>Estimated Total</span>
                <span>{formatINR(cartSummary.subtotal + shipping, 2)}</span>
              </div>
              {estCoins > 0 && (
                <div className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5">
                  ★ Earn +{estCoins} Mediverse Coins on checkout!
                </div>
              )}
            </div>
            <Link to="/checkout" className="w-full py-3.5 rounded-xl bg-brand-800 hover:bg-brand-900 text-white font-bold text-sm flex items-center justify-center gap-2 shadow">
              Proceed to Checkout &amp; Invoice <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      )}

      {/* Partner Spotlight Ads (Bottom of Cart & Summary) */}
      <AdSlot spot="cart_below_items" />

      {/* Quick Order by SKU Pad (Requisition / Fast Reorder) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 max-w-2xl space-y-2.5 text-xs">
        <div className="font-extrabold text-sm text-slate-900 flex items-center gap-1.5"><Zap className="w-4 h-4 text-tealx-600" /> Quick-Add by SKU Code (Single or Multi-Line)</div>
        <p className="text-slate-500">Have SKUs from an invoice or requisition sheet? Enter one per line as <span className="font-mono font-bold">SKU, Qty</span> (e.g. <span className="font-mono">ZHEXX00108, 3</span>).</p>
        <form onSubmit={submitQuickSku} className="space-y-2">
          <textarea
            rows={2}
            value={skuBatch}
            onChange={(e) => setSkuBatch(e.target.value)}
            placeholder="ZHEXX00108, 2"
            className="w-full border rounded-xl px-3 py-2 font-mono text-xs"
          />
          <button type="submit" disabled={skuLoading} className="bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 rounded-xl font-bold disabled:opacity-40">
            {skuLoading ? 'Looking up SKUs...' : '+ Add SKU List to Cart'}
          </button>
        </form>
      </div>

      {/* Quick Disposables & Add-Ons Under ₹199 */}
      {addOns.length > 0 && (
        <section className="pt-4 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">Quick Add-Ons &amp; Clinic Savers Under ₹199</h2>
              <p className="text-xs text-slate-500">Top high-rotation consumables to top up your order</p>
            </div>
            <Link to="/shop?maxPrice=199&inStock=1" className="text-xs font-bold text-brand-700 hover:underline">See All Under ₹199 →</Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {addOns.map((p) => <ProductCard key={p.product_id} product={p} />)}
          </div>
        </section>
      )}
    </div>
  );
}
