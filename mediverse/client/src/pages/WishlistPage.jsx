import { Link } from 'react-router-dom';
import { Heart, ShoppingCart, Trash2, MessageCircle } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatINR, makeWhatsAppUrl, FALLBACK_IMG } from '../lib/api';
import SeoHead from '../components/SeoHead';

export default function WishlistPage() {
  const { wishlist, toggleWishlist, addToCart, homeData, showToast } = useStore();
  const waNum = homeData?.settings?.site_config?.whatsapp_number || '919871231810';

  const moveAllToCart = () => {
    for (const p of wishlist) addToCart(p, 1, true);
    showToast(`Added ${wishlist.length} saved items to cart!`);
  };

  const shareText = `Mediverse Saved Shopping List:\n${wishlist.map((p, i) => `${i + 1}. ${p.name} (${p.sku}) - ₹${p.selling_price}`).join('\n')}`;

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
      <SeoHead title="Saved Items & Wishlist | Mediverse" canonicalPath="/wishlist" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Saved Items &amp; Requisition List ({wishlist.length})</h1>
          <p className="text-xs text-slate-500">Save instruments, student kits, or monthly supplies for quick checkout or WhatsApp sharing.</p>
        </div>
        {wishlist.length > 0 && (
          <div className="flex gap-2">
            <a href={makeWhatsAppUrl(waNum, shareText)} target="_blank" rel="noreferrer" className="bg-emerald-600 text-white px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5">
              <MessageCircle className="w-4 h-4" /> Share on WhatsApp
            </a>
            <button type="button" onClick={moveAllToCart} className="bg-brand-800 text-white px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5">
              <ShoppingCart className="w-4 h-4" /> Move All to Cart
            </button>
          </div>
        )}
      </div>

      {wishlist.length === 0 ? (
        <div className="bg-white rounded-3xl border p-12 text-center space-y-3">
          <Heart className="w-10 h-10 text-slate-300 mx-auto" />
          <div className="font-bold text-slate-700">No saved SKUs yet</div>
          <Link to="/shop" className="inline-block bg-brand-800 text-white px-5 py-2.5 rounded-xl text-xs font-bold">Browse Products</Link>
        </div>
      ) : (
        <div className="space-y-3">
          {wishlist.map((p) => (
            <div key={p.product_id} className="bg-white border rounded-2xl p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <img src={p.image_url || FALLBACK_IMG} onError={(e) => { e.currentTarget.src = FALLBACK_IMG; }} alt="" className="w-14 h-14 object-contain rounded-xl border p-1 bg-slate-50 shrink-0" />
                <div className="min-w-0">
                  <Link to={`/product/${p.slug}`} className="font-bold text-sm text-slate-900 hover:text-brand-700 truncate block">{p.name}</Link>
                  <div className="text-xs text-slate-500 font-mono">{p.brand_name} · {p.sku}</div>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="font-extrabold text-sm">{formatINR(p.selling_price)}</span>
                <button type="button" onClick={() => addToCart(p, 1)} className="bg-brand-800 text-white px-3 py-2 rounded-xl text-xs font-bold">Add to Cart</button>
                <button type="button" onClick={() => toggleWishlist(p)} className="text-red-500 p-1.5"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
