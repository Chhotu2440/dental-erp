import { Link } from 'react-router-dom';
import { ShoppingCart, Star, Zap, Layers, Heart, Scale } from 'lucide-react';
import { formatINR, parseJsonSafe, FALLBACK_IMG } from '../lib/api';
import { useStore } from '../context/StoreContext';

export default function ProductCard({ product, onToggleCompare, isCompared = false }) {
  const { cart, addToCart, updateCartQty, toggleWishlist, isWishlisted } = useStore();
  const tiers = parseJsonSafe(product.tier_prices_json, []);
  const hasBulk = Array.isArray(tiers) && tiers.length > 0;
  const bestTier = hasBulk ? tiers[tiers.length - 1] : null;
  const inCart = cart.find((x) => x.product_id === product.product_id);
  const saved = isWishlisted(product.product_id);
  const img = product.image_url || FALLBACK_IMG;

  return (
    <div className="group bg-white rounded-2xl border border-slate-200 hover:border-brand-600/50 hover:shadow-lg transition-all flex flex-col overflow-hidden relative">
      <div className="absolute top-2 right-2 z-10 flex flex-col items-center gap-1">
        <button
          type="button"
          onClick={() => toggleWishlist(product)}
          title="Save to Wishlist"
          className={`p-1.5 rounded-full border shadow-sm transition ${
            saved ? 'bg-rose-500 border-rose-500 text-white' : 'bg-white/90 border-slate-200 text-slate-400 hover:text-rose-500'
          }`}
        >
          <Heart className={`w-3.5 h-3.5 ${saved ? 'fill-white' : ''}`} />
        </button>
        {onToggleCompare && (
          <button
            type="button"
            onClick={() => onToggleCompare(product)}
            title={isCompared ? 'Remove from Compare' : 'Compare Specs & Price'}
            className={`p-1.5 rounded-full border shadow-sm transition ${
              isCompared ? 'bg-brand-800 border-brand-800 text-white' : 'bg-white/90 border-slate-200 text-slate-400 hover:text-brand-700'
            }`}
          >
            <Scale className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <Link to={`/product/${product.slug}`} className="relative bg-slate-50 aspect-square overflow-hidden flex items-center justify-center p-4">
        <img
          src={img}
          alt={product.name}
          loading="lazy"
          onError={(e) => { if (e.currentTarget.src !== FALLBACK_IMG) e.currentTarget.src = FALLBACK_IMG; }}
          className="max-h-full max-w-full object-contain group-hover:scale-105 transition-transform duration-300"
        />
        <div className="absolute top-2 left-2 flex flex-col gap-1 pr-9">
          {Number(product.discount_pct) > 5 && (
            <span className="bg-emerald-600 text-white text-[10px] sm:text-[11px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full w-fit">
              {Math.round(Number(product.discount_pct))}% OFF
            </span>
          )}
          {product.is_anchor === 1 && (
            <span className="bg-brand-800 text-white text-[10px] font-semibold px-1.5 sm:px-2 py-0.5 rounded-full inline-flex items-center gap-1 w-fit">
              <Zap className="w-2.5 h-2.5" /> Bestseller
            </span>
          )}
        </div>
        {hasBulk && (
          <span className="absolute bottom-2.5 right-2.5 bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold px-2 py-0.5 rounded-full inline-flex items-center gap-1">
            <Layers className="w-2.5 h-2.5" /> Bulk Slab
          </span>
        )}
      </Link>

      <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
        <div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
            <span className="font-semibold text-brand-700 truncate">{product.brand_name || product.l1_category}</span>
            <span className="inline-flex items-center gap-0.5 text-amber-600 font-semibold">
              <Star className="w-3 h-3 fill-amber-400 text-amber-400" /> {Number(product.rating_avg || 4.6).toFixed(1)}
            </span>
          </div>
          <Link to={`/product/${product.slug}`} className="text-sm font-semibold text-slate-900 line-clamp-2 hover:text-brand-700 leading-snug">
            {product.name}
          </Link>
          <div className="text-[11px] text-slate-400 mt-1 font-mono">SKU: {product.sku} · GST {Number(product.gst_pct)}%</div>
        </div>

        <div className="pt-2 border-t border-slate-100">
          <div className="flex items-baseline gap-2">
            <span className="text-lg font-extrabold text-slate-900">{formatINR(product.selling_price)}</span>
            {Number(product.mrp) > Number(product.selling_price) && (
              <span className="text-xs text-slate-400 line-through">{formatINR(product.mrp)}</span>
            )}
          </div>
          {bestTier && Number(bestTier.price || bestTier.tier_price) > 0 && (
            <div className="text-[10px] font-bold text-amber-800 mt-0.5">
              Buy {bestTier.qty || bestTier.min_qty}+ @ {formatINR(bestTier.price || bestTier.tier_price)}/unit
            </div>
          )}
          <div className="mt-2.5 flex items-center gap-2">
            {inCart ? (
              <div className="w-full flex items-center justify-between bg-brand-50 border border-brand-200 rounded-xl p-1 text-brand-900 font-bold text-xs">
                <button type="button" onClick={() => updateCartQty(product.product_id, inCart.qty - 1)} className="w-8 h-7 rounded-lg bg-white hover:bg-brand-100 shadow-sm">-</button>
                <span>{inCart.qty} in cart</span>
                <button type="button" onClick={() => updateCartQty(product.product_id, inCart.qty + 1)} className="w-8 h-7 rounded-lg bg-brand-800 text-white hover:bg-brand-900 shadow-sm">+</button>
              </div>
            ) : (
              <button
                type="button"
                disabled={!product.is_in_stock}
                onClick={() => addToCart(product, 1)}
                className={`w-full py-2 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
                  product.is_in_stock ? 'bg-brand-800 hover:bg-brand-900 text-white shadow-sm' : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                }`}
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                {product.is_in_stock ? 'Add to Cart' : 'Out of Stock'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
