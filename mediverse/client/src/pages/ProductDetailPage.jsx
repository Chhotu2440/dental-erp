import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ShoppingCart, MessageCircle, ShieldCheck, Truck, Layers, ArrowLeft, Heart, Star, MapPin, Send, X } from 'lucide-react';
import { apiFetch, formatINR, getEffectiveTierPrice, makeWhatsAppUrl, parseJsonSafe, FALLBACK_IMG } from '../lib/api';
import { useStore } from '../context/StoreContext';
import ProductCard from '../components/ProductCard';
import SeoHead from '../components/SeoHead';
import AdSlot from '../components/AdSlot';

export default function ProductDetailPage() {
  const { slug } = useParams();
  const { addToCart, toggleWishlist, isWishlisted, homeData, showToast, customerUser } = useStore();
  const [product, setProduct] = useState(null);
  const [related, setRelated] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [qty, setQty] = useState(1);
  const [activeImg, setActiveImg] = useState('');
  const [tab, setTab] = useState('description');
  const [loading, setLoading] = useState(true);

  const [pin, setPin] = useState(customerUser?.pincode || '110024');
  const [etaInfo, setEtaInfo] = useState(null);
  const [quoteModal, setQuoteModal] = useState(false);
  const [quoteForm, setQuoteForm] = useState({
    requester_name: customerUser?.name || '',
    organization: customerUser?.clinic_or_org || '',
    phone: customerUser?.phone || '',
    city: customerUser?.city || '',
    qty_requested: 10,
    notes: '',
  });
  const [revForm, setRevForm] = useState({
    reviewer_name: customerUser?.name || '',
    clinic_or_city: customerUser?.clinic_or_org || customerUser?.city || '',
    rating: 5,
    title: '',
    comment: '',
  });

  const loadProduct = () => {
    setLoading(true);
    setQty(1);
    apiFetch(`/products/${encodeURIComponent(slug)}`)
      .then((res) => {
        setProduct(res.product);
        setRelated(res.related || []);
        setReviews(res.reviews || []);
        setActiveImg(res.product.image_url || '');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => { loadProduct(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [slug]);

  const checkPincode = async () => {
    try {
      setEtaInfo(await apiFetch(`/delivery/check?pincode=${encodeURIComponent(pin)}`));
    } catch (e) {
      showToast(e.message);
    }
  };

  const submitQuote = async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/quotes', {
        method: 'POST',
        body: JSON.stringify({ ...quoteForm, product_id: product.product_id, product_name: product.name }),
      });
      showToast(res.message);
      setQuoteModal(false);
    } catch (err) {
      showToast(err.message);
    }
  };

  const submitReview = async (e) => {
    e.preventDefault();
    try {
      await apiFetch(`/products/${product.product_id}/reviews`, { method: 'POST', body: JSON.stringify(revForm) });
      showToast('Thank you! Your clinical review is live.');
      setRevForm({ reviewer_name: '', clinic_or_city: '', rating: 5, title: '', comment: '' });
      loadProduct();
    } catch (err) {
      showToast(err.message);
    }
  };

  if (loading) return <div className="max-w-7xl mx-auto px-4 py-16 text-center text-sm text-slate-500">Loading product specifications...</div>;
  if (!product) return <div className="max-w-7xl mx-auto px-4 py-16 text-center text-sm text-red-600">Product not found.</div>;

  const tiers = parseJsonSafe(product.tier_prices_json, []);
  const gallery = parseJsonSafe(product.gallery_json, []);
  const specs = parseJsonSafe(product.specs_json, []);
  const features = parseJsonSafe(product.features_json, []);
  const unitPrice = getEffectiveTierPrice(product.selling_price, product.tier_prices_json, qty);
  const exGst = +(unitPrice / (1 + Number(product.gst_pct || 5) / 100)).toFixed(2);
  const waNumber = homeData?.settings?.site_config?.whatsapp_number || '919871231810';
  const saved = isWishlisted(product.product_id);

  const productSchema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    sku: product.sku,
    image: gallery.length ? gallery : [product.image_url],
    description: product.meta_description || product.short_description || product.name,
    brand: { '@type': 'Brand', name: product.brand_name || 'Mediverse' },
    aggregateRating: { '@type': 'AggregateRating', ratingValue: Number(product.rating_avg || 4.6), reviewCount: Math.max(1, Number(product.rating_count || reviews.length || 1)) },
    offers: { '@type': 'Offer', priceCurrency: 'INR', price: unitPrice, availability: product.is_in_stock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock' },
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <SeoHead title={product.meta_title || `${product.name} | Mediverse`} description={product.meta_description} keywords={product.meta_keywords} canonicalPath={`/product/${product.slug}`} jsonLd={productSchema} />

      <div className="mb-4 flex items-center gap-2 text-xs text-slate-500">
        <Link to="/shop" className="inline-flex items-center gap-1 hover:text-brand-700 font-semibold"><ArrowLeft className="w-3.5 h-3.5" /> Catalog</Link>
        <span>/</span>
        <Link to={`/shop?category=${encodeURIComponent(product.l1_category)}`} className="hover:text-brand-700">{product.l1_category}</Link>
        <span>/</span>
        <span className="text-slate-800 truncate">{product.name}</span>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 p-6 lg:p-8 grid lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 space-y-3">
          <div className="aspect-square bg-slate-50 rounded-2xl border border-slate-100 flex items-center justify-center p-6">
            <img src={activeImg || product.image_url || FALLBACK_IMG} onError={(e) => { if (e.currentTarget.src !== FALLBACK_IMG) e.currentTarget.src = FALLBACK_IMG; }} alt={product.name} className="max-h-full max-w-full object-contain" />
          </div>
          {Array.isArray(gallery) && gallery.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {gallery.slice(0, 6).map((url, idx) => (
                <button type="button" key={idx} onClick={() => setActiveImg(url)} className={`w-16 h-16 rounded-xl border p-1 shrink-0 bg-slate-50 ${activeImg === url ? 'border-brand-700 ring-2 ring-brand-600/20' : 'border-slate-200'}`}>
                  <img src={url} alt="" className="w-full h-full object-contain" />
                </button>
              ))}
            </div>
          )}
          <AdSlot spot="product_below_image" variant="compact" className="mt-2" />
        </div>

        <div className="lg:col-span-7 space-y-5">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <Link to={`/shop?brand=${encodeURIComponent(product.brand_name)}`} className="text-xs font-bold text-brand-700 bg-brand-50 px-2.5 py-1 rounded-full">{product.brand_name || 'Dental Brand'}</Link>
              <span className="text-xs font-mono text-slate-500">SKU: {product.sku}</span>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600"><Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" /> {Number(product.rating_avg || 4.6).toFixed(1)}</span>
              <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${product.is_in_stock ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
                {product.is_in_stock ? `In Stock (${product.stock_qty}+ units)` : 'Out of Stock'}
              </span>
            </div>
            <h1 className="text-2xl lg:text-3xl font-extrabold text-slate-900 leading-tight">{product.name}</h1>
            {product.short_description && <p className="text-sm text-slate-600 mt-2">{product.short_description}</p>}
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4">
            <div className="flex flex-wrap items-baseline gap-3">
              <span className="text-3xl font-black text-slate-900">{formatINR(unitPrice, 2)}</span>
              {Number(product.mrp) > unitPrice && <span className="text-sm text-slate-400 line-through">MRP {formatINR(product.mrp)}</span>}
              {Number(product.discount_pct) > 0 && <span className="text-xs font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md">Save {Math.round(Number(product.discount_pct))}%</span>}
            </div>
            <div className="text-xs text-slate-500 mt-1">Ex-GST: <strong>{formatINR(exGst, 2)}</strong> + GST {Number(product.gst_pct)}% (100% B2B Input Tax Credit)</div>
          </div>

          {Array.isArray(tiers) && tiers.length > 0 && (
            <div className="border border-amber-200 bg-amber-50/60 rounded-2xl p-4">
              <div className="text-xs font-extrabold text-amber-900 flex items-center gap-1.5 mb-2.5"><Layers className="w-4 h-4" /> Bulk Wholesale Slabs</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {tiers.map((t, idx) => {
                  const minQ = Number(t.qty || t.min_qty || 0);
                  const tp = Number(t.price || t.tier_price || 0);
                  if (!minQ || !tp) return null;
                  return (
                    <button type="button" key={idx} onClick={() => setQty(minQ)} className={`p-2.5 rounded-xl border text-left text-xs ${qty >= minQ ? 'border-brand-700 bg-white ring-2 ring-brand-600/20' : 'border-amber-200 bg-white/80 hover:bg-white'}`}>
                      <div className="font-bold text-slate-900">Buy {minQ}+ Units</div>
                      <div className="text-brand-800 font-extrabold">{formatINR(tp)} / unit</div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Qty + Cart + Wishlist + Best Price */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center border border-slate-300 rounded-xl bg-white">
              <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} className="px-3.5 py-3 font-bold">-</button>
              <input type="number" min={1} value={qty} onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))} className="w-12 text-center font-bold text-sm focus:outline-none" />
              <button type="button" onClick={() => setQty((q) => q + 1)} className="px-3.5 py-3 font-bold">+</button>
            </div>
            <button type="button" disabled={!product.is_in_stock} onClick={() => addToCart(product, qty)} className="flex-1 min-w-[170px] py-3.5 px-5 rounded-xl bg-brand-800 hover:bg-brand-900 text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-md disabled:opacity-40">
              <ShoppingCart className="w-4 h-4" /> Add {qty} ({formatINR(unitPrice * qty)})
            </button>
            <button type="button" onClick={() => toggleWishlist(product)} className={`py-3.5 px-4 rounded-xl border font-bold text-xs inline-flex items-center gap-1.5 ${saved ? 'bg-rose-50 border-rose-300 text-rose-700' : 'bg-white border-slate-200 text-slate-700'}`}>
              <Heart className={`w-4 h-4 ${saved ? 'fill-rose-500 text-rose-500' : ''}`} /> {saved ? 'Saved' : 'Save'}
            </button>
            <button type="button" onClick={() => setQuoteModal(true)} className="py-3.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs">
              Request Best Price
            </button>
            <a href={makeWhatsAppUrl(waNumber, `Hi Mediverse, bulk quote needed for ${qty} × ${product.name} (${product.sku}).`)} target="_blank" rel="noreferrer" className="py-3.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center gap-1.5">
              <MessageCircle className="w-4 h-4" /> WhatsApp
            </a>
          </div>

          {/* Delivery Pincode ETA Checker */}
          <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50/70 space-y-2 text-xs">
            <div className="font-bold text-slate-800 flex items-center gap-1.5"><MapPin className="w-4 h-4 text-brand-700" /> Check Clinic Delivery SLA by PIN Code</div>
            <div className="flex gap-2">
              <input value={pin} onChange={(e) => setPin(e.target.value)} maxLength={6} placeholder="Enter 6-digit PIN" className="border rounded-xl px-3 py-2 bg-white font-mono w-40" />
              <button type="button" onClick={checkPincode} className="bg-brand-800 text-white px-4 py-2 rounded-xl font-bold">Check</button>
              {etaInfo && <div className="self-center font-semibold text-emerald-700">Est. {etaInfo.eta_date} ({etaInfo.hub})</div>}
            </div>
            <div className="flex flex-wrap gap-4 text-slate-500 pt-1">
              <span className="inline-flex items-center gap-1"><Truck className="w-3.5 h-3.5 text-tealx-600" /> Dispatch in {Math.min(7, Math.max(1, Number(product.dispatch_days || 2)))}d</span>
              <span className="inline-flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5 text-tealx-600" /> {product.is_cod ? 'COD, UPI & Net-15 Supported' : 'Prepaid / B2B Credit'}</span>
              {customerUser?.membership_tier === 'Mediverse Plus' && (
                <span className="inline-flex items-center gap-1 text-amber-700 font-bold">★ FREE Delivery (Mediverse Plus)</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs + Reviews */}
      <div className="mt-8 bg-white rounded-3xl border border-slate-200 overflow-hidden">
        <div className="border-b border-slate-200 flex flex-wrap gap-1 px-4 pt-3 bg-slate-50">
          {[['description', 'Description'], ['specs', 'Specifications'], ['usage', 'Packaging & Use'], ['reviews', `Reviews (${reviews.length})`]].map(([k, lbl]) => (
            <button key={k} type="button" onClick={() => setTab(k)} className={`px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition ${tab === k ? 'bg-white text-brand-800 border-brand-800' : 'text-slate-500 border-transparent hover:text-slate-800'}`}>{lbl}</button>
          ))}
        </div>
        <div className="p-6 text-sm text-slate-700 space-y-4">
          {tab === 'description' && (
            <>
              {Array.isArray(features) && features.length > 0 && <ul className="list-disc pl-5 space-y-1">{features.map((f, i) => <li key={i}>{typeof f === 'string' ? f : JSON.stringify(f)}</li>)}</ul>}
              {product.description_html ? <div className="prose max-w-none text-sm" dangerouslySetInnerHTML={{ __html: product.description_html }} /> : <p>{product.short_description || `Genuine ${product.brand_name} clinical supply.`}</p>}
            </>
          )}
          {tab === 'specs' && (
            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl flex justify-between"><span>Brand</span><strong>{product.brand_name || '-'}</strong></div>
              <div className="p-3 bg-slate-50 rounded-xl flex justify-between"><span>Category</span><strong>{product.l1_category}</strong></div>
              <div className="p-3 bg-slate-50 rounded-xl flex justify-between"><span>Activity</span><strong>{product.clinical_activity || '-'}</strong></div>
              <div className="p-3 bg-slate-50 rounded-xl flex justify-between"><span>Warranty</span><strong>{product.warranty_duration || 'Standard Mfg Warranty'}</strong></div>
              {Array.isArray(specs) && specs.map((sp, i) => <div key={i} className="p-3 bg-slate-50 rounded-xl sm:col-span-2">{typeof sp === 'string' ? sp : JSON.stringify(sp)}</div>)}
            </div>
          )}
          {tab === 'usage' && (
            <div className="space-y-3 text-xs">
              {product.packaging && <div><div className="font-bold">Packaging</div><p>{product.packaging}</p></div>}
              {product.directions_to_use && <div><div className="font-bold">Directions</div><p>{product.directions_to_use}</p></div>}
              {product.manufacturer_info && <div><div className="font-bold">Manufacturer / Origin</div><p>{product.manufacturer_info}</p></div>}
            </div>
          )}
          {tab === 'reviews' && (
            <div className="grid lg:grid-cols-12 gap-6 text-xs">
              <div className="lg:col-span-7 space-y-3">
                {reviews.length === 0 ? <div className="text-slate-500">Be the first dentist to review this SKU.</div> : reviews.map((rv) => (
                  <div key={rv.id} className="border rounded-2xl p-4 space-y-1">
                    <div className="flex justify-between font-bold text-slate-900"><span>{rv.reviewer_name} ({rv.clinic_or_city || 'Verified Clinic'})</span><span className="text-amber-600">{'★'.repeat(rv.rating)}</span></div>
                    {rv.title && <div className="font-bold">{rv.title}</div>}
                    <p className="text-slate-600">{rv.comment}</p>
                  </div>
                ))}
              </div>
              <form onSubmit={submitReview} className="lg:col-span-5 bg-slate-50 border rounded-2xl p-4 space-y-2.5">
                <div className="font-bold text-sm">Write a Clinical Review</div>
                <input required placeholder="Doctor / Buyer Name *" value={revForm.reviewer_name} onChange={(e) => setRevForm({ ...revForm, reviewer_name: e.target.value })} className="w-full border rounded-xl px-3 py-2 bg-white" />
                <input placeholder="Clinic Name / City" value={revForm.clinic_or_city} onChange={(e) => setRevForm({ ...revForm, clinic_or_city: e.target.value })} className="w-full border rounded-xl px-3 py-2 bg-white" />
                <select value={revForm.rating} onChange={(e) => setRevForm({ ...revForm, rating: Number(e.target.value) })} className="w-full border rounded-xl px-3 py-2 bg-white">
                  {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} Stars</option>)}
                </select>
                <input placeholder="Headline" value={revForm.title} onChange={(e) => setRevForm({ ...revForm, title: e.target.value })} className="w-full border rounded-xl px-3 py-2 bg-white" />
                <textarea required rows={3} placeholder="Your clinical feedback *" value={revForm.comment} onChange={(e) => setRevForm({ ...revForm, comment: e.target.value })} className="w-full border rounded-xl px-3 py-2 bg-white" />
                <button type="submit" className="w-full bg-brand-800 text-white py-2.5 rounded-xl font-bold inline-flex items-center justify-center gap-1.5"><Send className="w-3.5 h-3.5" /> Publish Review</button>
              </form>
            </div>
          )}
        </div>
      </div>

      {related.length > 0 && (
        <section className="mt-10">
          <h2 className="text-lg font-extrabold text-slate-900 mb-4">Frequently Bought Together</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">{related.slice(0, 4).map((rp) => <ProductCard key={rp.product_id} product={rp} />)}</div>
        </section>
      )}

      {/* Request Best Price Modal */}
      {quoteModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form onSubmit={submitQuote} className="bg-white rounded-3xl max-w-md w-full p-6 space-y-3 text-xs">
            <div className="flex justify-between items-center"><h2 className="text-base font-extrabold">Request Institutional / Bulk Price</h2><button type="button" onClick={() => setQuoteModal(false)}><X className="w-5 h-5" /></button></div>
            <div className="bg-slate-50 p-2.5 rounded-xl font-semibold text-slate-700">{product.name} ({product.sku})</div>
            <input required placeholder="Doctor / Purchase Officer *" value={quoteForm.requester_name} onChange={(e) => setQuoteForm({ ...quoteForm, requester_name: e.target.value })} className="w-full border rounded-xl px-3 py-2.5" />
            <input placeholder="Clinic / Hospital / College" value={quoteForm.organization} onChange={(e) => setQuoteForm({ ...quoteForm, organization: e.target.value })} className="w-full border rounded-xl px-3 py-2.5" />
            <input required placeholder="Phone / WhatsApp *" value={quoteForm.phone} onChange={(e) => setQuoteForm({ ...quoteForm, phone: e.target.value })} className="w-full border rounded-xl px-3 py-2.5" />
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="City" value={quoteForm.city} onChange={(e) => setQuoteForm({ ...quoteForm, city: e.target.value })} className="border rounded-xl px-3 py-2.5" />
              <input type="number" placeholder="Required Qty" value={quoteForm.qty_requested} onChange={(e) => setQuoteForm({ ...quoteForm, qty_requested: e.target.value })} className="border rounded-xl px-3 py-2.5" />
            </div>
            <textarea rows={2} placeholder="Target price / delivery timeline..." value={quoteForm.notes} onChange={(e) => setQuoteForm({ ...quoteForm, notes: e.target.value })} className="w-full border rounded-xl px-3 py-2.5" />
            <button type="submit" className="w-full py-3 rounded-xl bg-brand-800 text-white font-bold">Submit Quote Request</button>
          </form>
        </div>
      )}
    </div>
  );
}
