import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, ShoppingCart, PackageCheck, ShieldCheck, Menu, X, Heart, UserCheck, ChevronDown, GraduationCap, Truck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiFetch, formatINR, FALLBACK_IMG } from '../lib/api';

export default function Navbar() {
  const { homeData, cartSummary, wishlist, staffUser, customerUser } = useStore();
  const [q, setQ] = useState('');
  const [suggest, setSuggest] = useState(null);
  const [megaOpen, setMegaOpen] = useState(false);
  const [mobOpen, setMobOpen] = useState(false);
  const suppressRef = useRef(false);
  const navigate = useNavigate();

  const site = homeData?.settings?.site_config || {};
  const topCats = (homeData?.categories || []).slice(0, 12);
  const freeThreshold = Number(site.free_shipping_threshold ?? 2500);
  const isPlus = customerUser?.membership_tier === 'Mediverse Plus';
  const shipRemaining = isPlus ? 0 : Math.max(0, freeThreshold - cartSummary.subtotal);

  useEffect(() => {
    if (suppressRef.current) {
      suppressRef.current = false;
      return;
    }
    const trimmed = q.trim();
    if (trimmed.length < 2) {
      setSuggest(null);
      return;
    }
    const timer = setTimeout(() => {
      if (!suppressRef.current) {
        apiFetch(`/products/suggest?q=${encodeURIComponent(trimmed)}`)
          .then((res) => { if (!suppressRef.current) setSuggest(res); })
          .catch(() => {});
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [q]);

  const onSearch = (e) => {
    e.preventDefault();
    suppressRef.current = true;
    setSuggest(null);
    navigate(`/shop${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`);
    setMobOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-sm no-print">
      {/* Top Announcement & Free Shipping Progress */}
      <div className="bg-brand-900 text-white text-xs py-1.5 px-4 flex flex-wrap items-center justify-center gap-3 text-center font-medium">
        <span>{site.announcement_bar || 'Same-Day Delhi NCR Dispatch | 100% GST Tax Invoices | Bulk Clinic Slabs'}</span>
        {cartSummary.count > 0 && (
          <span className="bg-tealx-600/90 px-2.5 py-0.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1">
            <Truck className="w-3 h-3" />
            {isPlus ? 'Mediverse Plus: FREE Delivery Active!' : shipRemaining === 0 ? 'FREE Shipping Unlocked!' : `Add ${formatINR(shipRemaining)} more for FREE shipping`}
          </span>
        )}
      </div>

      {/* Main Header */}
      <div className="max-w-7xl mx-auto px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setMobOpen(!mobOpen)}
            className="lg:hidden p-1.5 sm:p-2 rounded-lg border border-slate-200 text-slate-700 shrink-0"
            aria-label="Toggle Menu"
          >
            {mobOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <Link to="/" className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-brand-700 to-tealx-600 text-white font-black text-base sm:text-lg flex items-center justify-center shadow shrink-0">
              M
            </div>
            <div className="min-w-0">
              <div className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 leading-none truncate">
                {site.company_name || 'Mediverse'}
              </div>
              <div className="hidden sm:block text-[10px] font-semibold uppercase tracking-wider text-tealx-700">
                Dental &amp; Oral Care Store
              </div>
            </div>
          </Link>
        </div>

        {/* Search with Live Autocomplete */}
        <div className="hidden md:block flex-1 max-w-xl relative">
          <form onSubmit={onSearch} className="relative">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onBlur={() => setTimeout(() => setSuggest(null), 180)}
              placeholder="Search dental supplies, oral care, student kits, Waldent, 3M, GDC..."
              className="w-full pl-4 pr-12 py-2.5 rounded-xl bg-slate-100 border border-slate-200 focus:bg-white focus:border-brand-600 focus:outline-none text-sm"
            />
            <button
              type="submit"
              className="absolute right-1.5 top-1.5 bottom-1.5 px-3 rounded-lg bg-brand-800 hover:bg-brand-900 text-white flex items-center"
              aria-label="Search"
            >
              <Search className="w-4 h-4" />
            </button>
          </form>

          {suggest && (suggest.products?.length > 0 || suggest.categories?.length > 0 || suggest.brands?.length > 0) && (
            <div className="absolute left-0 right-0 min-w-[360px] mt-1.5 bg-white border border-slate-200 rounded-2xl shadow-2xl p-3 z-50 max-h-[70vh] overflow-y-auto text-xs space-y-2">
              {suggest.categories?.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pb-2 border-b">
                  {suggest.categories.map((c) => (
                    <Link key={c.name} to={`/shop?category=${encodeURIComponent(c.name)}`} onClick={() => setSuggest(null)} className="bg-brand-50 text-brand-800 px-2.5 py-1 rounded-full font-bold hover:bg-brand-100">
                      {c.name} ({c.sku_count})
                    </Link>
                  ))}
                  {suggest.brands?.map((b) => (
                    <Link key={b.name} to={`/shop?brand=${encodeURIComponent(b.name)}`} onClick={() => setSuggest(null)} className="bg-slate-100 text-slate-800 px-2.5 py-1 rounded-full font-bold hover:bg-slate-200">
                      {b.name}
                    </Link>
                  ))}
                </div>
              )}
              {suggest.products?.map((p) => (
                <Link
                  key={p.product_id}
                  to={`/product/${p.slug}`}
                  onClick={() => setSuggest(null)}
                  className="flex items-center gap-3 p-2 rounded-xl hover:bg-slate-50"
                >
                  <img src={p.image_url || FALLBACK_IMG} onError={(e) => { e.currentTarget.src = FALLBACK_IMG; }} alt="" className="w-10 h-10 object-contain rounded-lg border bg-white p-0.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-slate-900 truncate">{p.name}</div>
                    <div className="text-[11px] text-slate-500 font-mono">{p.brand_name} · {p.sku}</div>
                  </div>
                  <div className="font-extrabold text-brand-800 shrink-0">{formatINR(p.selling_price)}</div>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Right Utility Icons */}
        <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
          <Link to="/track-order" className="hidden xl:inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-brand-700 px-2.5 py-2 rounded-lg hover:bg-slate-100">
            <PackageCheck className="w-4 h-4 text-brand-700" /> Track
          </Link>
          <Link to="/wishlist" className="relative inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-brand-700 p-1.5 sm:px-2.5 sm:py-2 rounded-xl hover:bg-slate-100" title="Wishlist / Saved Items">
            <Heart className="w-4 h-4 text-rose-500" />
            <span className="hidden sm:inline">Saved</span>
            {wishlist.length > 0 && <span className="bg-rose-500 text-white text-[10px] font-bold px-1.5 rounded-full">{wishlist.length}</span>}
          </Link>
          <Link to="/account" className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-brand-700 p-1.5 sm:px-2.5 sm:py-2 rounded-xl hover:bg-slate-100" title="My Account">
            <UserCheck className="w-4 h-4 text-tealx-600" />
            <span className="hidden sm:inline">{customerUser ? (customerUser.name.replace(/^Dr\.?\s+/i, '').split(' ')[0] || 'Account') : 'Sign In'}</span>
          </Link>
          <Link
            to={staffUser ? '/admin' : '/admin/login'}
            className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 border border-slate-200 hover:border-brand-600 p-1.5 sm:px-2.5 sm:py-2 rounded-xl bg-slate-50 hover:bg-white transition"
            title="Staff / Admin ERP"
          >
            <ShieldCheck className="w-4 h-4 text-brand-700" />
            <span className="hidden sm:inline">{staffUser ? 'Admin ERP' : 'Staff'}</span>
          </Link>
          <Link
            to="/cart"
            className="relative inline-flex items-center gap-1 bg-brand-800 hover:bg-brand-900 text-white px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl text-xs font-bold shadow-sm transition"
          >
            <ShoppingCart className="w-4 h-4" />
            <span className="hidden sm:inline">{cartSummary.count > 0 ? formatINR(cartSummary.subtotal) : 'Cart'}</span>
            <span className="bg-tealx-600 text-white text-[11px] font-extrabold px-1.5 rounded-full">{cartSummary.count}</span>
          </Link>
        </div>
      </div>

      {/* Persistent Mobile Search Bar */}
      <div className="md:hidden px-4 pb-2.5">
        <form onSubmit={onSearch} className="relative">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search dental supplies, oral care, kits, brands..."
            className="w-full pl-3.5 pr-11 py-2 rounded-xl bg-slate-100 border border-slate-200 focus:bg-white focus:border-brand-600 focus:outline-none text-xs"
          />
          <button
            type="submit"
            className="absolute right-1 top-1 bottom-1 px-2.5 rounded-lg bg-brand-800 text-white flex items-center"
            aria-label="Mobile Search"
          >
            <Search className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>

      {/* Category & Mega-Menu Bar */}
      <nav className="hidden lg:block bg-slate-50 border-t border-slate-200/80 relative" onMouseLeave={() => setMegaOpen(false)}>
        <div className="max-w-7xl mx-auto px-4 flex items-center gap-1 overflow-x-auto scrollbar-hide text-xs font-semibold text-slate-700">
          <button
            type="button"
            onMouseEnter={() => setMegaOpen(true)}
            onClick={() => setMegaOpen(!megaOpen)}
            className="py-2.5 px-2.5 text-brand-900 font-bold hover:bg-white shrink-0 inline-flex items-center gap-1"
          >
            All Categories <ChevronDown className="w-3.5 h-3.5" />
          </button>
          <Link to="/student-kits" className="py-2.5 px-2.5 text-tealx-700 font-bold hover:bg-white shrink-0 inline-flex items-center gap-1">
            <GraduationCap className="w-3.5 h-3.5" /> Student Kits
          </Link>
          <Link to="/shop?anchor=1" className="py-2.5 px-2.5 text-emerald-700 hover:bg-white shrink-0">Bestsellers</Link>
          <Link to="/shop?maxPrice=199&inStock=1" className="py-2.5 px-2.5 text-rose-700 hover:bg-white shrink-0">Under ₹199</Link>
          {topCats.slice(0, 4).map((c) => (
            <Link key={c.slug} to={`/shop?category=${encodeURIComponent(c.name)}`} className="py-2.5 px-2.5 hover:text-brand-800 hover:bg-white shrink-0 transition">
              {c.name}
            </Link>
          ))}
          <Link to="/brands" className="py-2.5 px-2.5 hover:text-brand-800 hover:bg-white shrink-0">{homeData?.counts?.brands || 378} Brands</Link>
          <Link to="/clinics-and-hospitals" className="py-2.5 px-2.5 hover:text-brand-800 hover:bg-white shrink-0">Bulk &amp; Clinics</Link>
        </div>

        {/* Mega Menu Flyout */}
        {megaOpen && (
          <div className="absolute left-0 right-0 bg-white border-b border-slate-200 shadow-2xl z-50">
            <div className="max-w-7xl mx-auto px-6 py-6 grid grid-cols-4 gap-6 text-xs">
              <div>
                <div className="font-extrabold text-brand-900 uppercase tracking-wider mb-2.5">Top Categories</div>
                <div className="space-y-1.5">
                  {topCats.slice(0, 8).map((c) => (
                    <Link key={c.slug} to={`/shop?category=${encodeURIComponent(c.name)}`} onClick={() => setMegaOpen(false)} className="flex justify-between hover:text-brand-700 py-0.5">
                      <span>{c.name}</span><span className="text-slate-400">{c.sku_count}</span>
                    </Link>
                  ))}
                </div>
              </div>
              <div>
                <div className="font-extrabold text-brand-900 uppercase tracking-wider mb-2.5">Clinical Specialties</div>
                <div className="space-y-1.5">
                  {(homeData?.activities || []).slice(0, 8).map((a) => (
                    <Link key={a.name} to={`/shop?activity=${encodeURIComponent(a.name)}`} onClick={() => setMegaOpen(false)} className="flex justify-between hover:text-brand-700 py-0.5">
                      <span>{a.name}</span><span className="text-slate-400">{a.sku_count}</span>
                    </Link>
                  ))}
                </div>
              </div>
              <div>
                <div className="font-extrabold text-brand-900 uppercase tracking-wider mb-2.5">Featured Brands</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(homeData?.brands || []).slice(0, 12).map((b) => (
                    <Link key={b.slug} to={`/shop?brand=${encodeURIComponent(b.name)}`} onClick={() => setMegaOpen(false)} className="hover:text-brand-700 truncate py-0.5 font-medium">
                      {b.name}
                    </Link>
                  ))}
                </div>
              </div>
              <div className="bg-gradient-to-br from-brand-50 to-teal-50 rounded-2xl p-4 space-y-2 border border-brand-100">
                <div className="font-extrabold text-brand-900 text-sm">Institutional &amp; Student Kits</div>
                <p className="text-slate-600 leading-relaxed">Pre-packed BDS 1st–4th Year Kits, MDS Rotary Bundles, &amp; New Clinic Launch Packs.</p>
                <Link to="/student-kits" onClick={() => setMegaOpen(false)} className="inline-block bg-brand-800 text-white px-4 py-2 rounded-xl font-bold mt-2">
                  Explore All Kits →
                </Link>
              </div>
            </div>
          </div>
        )}
      </nav>

      {/* Mobile Drawer */}
      {mobOpen && (
        <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-3">
          <form onSubmit={onSearch} className="flex gap-2">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search SKUs, brands..." className="flex-1 px-3 py-2 rounded-xl bg-slate-100 border text-sm" />
            <button type="submit" className="px-3.5 py-2 rounded-xl bg-brand-800 text-white text-sm font-bold">Go</button>
          </form>
          <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
            <Link to="/shop" onClick={() => setMobOpen(false)} className="p-2.5 rounded-lg bg-slate-50 border">All {Number(homeData?.counts?.products || 16820).toLocaleString()}+ Products</Link>
            <Link to="/student-kits" onClick={() => setMobOpen(false)} className="p-2.5 rounded-lg bg-teal-50 border border-teal-200 text-tealx-700">Student &amp; Clinic Kits</Link>
            <Link to="/brands" onClick={() => setMobOpen(false)} className="p-2.5 rounded-lg bg-slate-50 border">{homeData?.counts?.brands || 378} Brands</Link>
            <Link to="/account" onClick={() => setMobOpen(false)} className="p-2.5 rounded-lg bg-slate-50 border">My Account</Link>
            <Link to="/wishlist" onClick={() => setMobOpen(false)} className="p-2.5 rounded-lg bg-slate-50 border">Wishlist ({wishlist.length})</Link>
            <Link to="/track-order" onClick={() => setMobOpen(false)} className="p-2.5 rounded-lg bg-slate-50 border">Track &amp; Invoice</Link>
          </div>
        </div>
      )}
    </header>
  );
}
