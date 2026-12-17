import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, X, Search, Scale } from 'lucide-react';
import { apiFetch, formatINR, parseJsonSafe, FALLBACK_IMG } from '../lib/api';
import { useStore } from '../context/StoreContext';
import ProductCard from '../components/ProductCard';
import SeoHead from '../components/SeoHead';

const splitCsv = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);

function MultiFilterBox({ title, items, selected, onToggle, searchPlaceholder }) {
  const [fq, setFq] = useState('');
  const filtered = fq.trim()
    ? items.filter((it) => it.name.toLowerCase().includes(fq.trim().toLowerCase()))
    : items;

  return (
    <div className="border-t pt-4 space-y-2">
      <div className="flex items-center justify-between">
        <span className="font-bold text-slate-800">{title}</span>
        {selected.length > 0 && (
          <span className="bg-brand-100 text-brand-800 text-[10px] font-extrabold px-2 py-0.5 rounded-full">{selected.length}</span>
        )}
      </div>
      {searchPlaceholder && items.length > 6 && (
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
          <input
            value={fq}
            onChange={(e) => setFq(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full rounded-lg border border-slate-200 pl-7 pr-2.5 py-1.5 bg-slate-50 text-[11px] focus:bg-white focus:outline-none focus:border-brand-600"
          />
        </div>
      )}
      <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
        {filtered.map((it) => {
          const checked = selected.includes(it.name);
          return (
            <label key={it.name} className="flex items-center justify-between gap-2 cursor-pointer py-0.5 hover:text-brand-800">
              <span className="flex items-center gap-2 min-w-0">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggle(it.name)}
                  className="rounded border-slate-300 text-brand-700 shrink-0"
                />
                <span className={`truncate ${checked ? 'font-bold text-brand-800' : 'text-slate-700'}`}>{it.name}</span>
              </span>
              <span className="text-[10px] text-slate-400 shrink-0">({Number(it.sku_count || 0).toLocaleString()})</span>
            </label>
          );
        })}
        {filtered.length === 0 && <div className="text-[11px] text-slate-400 py-1">No matches</div>}
      </div>
    </div>
  );
}

export default function ShopPage() {
  const { addToCart, showToast } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useState({ categories: [], brands: [], activities: [] });
  const [data, setData] = useState({ items: [], pagination: { total: 0, page: 1, totalPages: 1 } });
  const [loading, setLoading] = useState(true);
  const [mobDrawer, setMobDrawer] = useState(false);
  const [compareItems, setCompareItems] = useState([]);
  const [compareOpen, setCompareOpen] = useState(false);

  const toggleCompare = (prod) => {
    setCompareItems((prev) => {
      if (prev.some((x) => x.product_id === prod.product_id)) {
        return prev.filter((x) => x.product_id !== prod.product_id);
      }
      if (prev.length >= 4) {
        showToast('You can compare up to 4 products at a time');
        return prev;
      }
      return [...prev, prod];
    });
  };

  const q = searchParams.get('q') || '';
  const selectedCats = splitCsv(searchParams.get('category'));
  const selectedBrands = splitCsv(searchParams.get('brand'));
  const selectedActs = splitCsv(searchParams.get('activity'));
  const inStock = searchParams.get('inStock') || '';
  const express = searchParams.get('express') || '';
  const hasTier = searchParams.get('hasTier') || '';
  const anchor = searchParams.get('anchor') || '';
  const oem = searchParams.get('oem') || '';
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const minDiscount = searchParams.get('minDiscount') || '';
  const sort = searchParams.get('sort') || 'popular';
  const page = Number(searchParams.get('page') || 1);

  useEffect(() => {
    apiFetch('/filters').then(setFilters).catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    const qs = new URLSearchParams();
    if (q) qs.set('q', q);
    if (selectedCats.length) qs.set('category', selectedCats.join(','));
    if (selectedBrands.length) qs.set('brand', selectedBrands.join(','));
    if (selectedActs.length) qs.set('activity', selectedActs.join(','));
    if (inStock) qs.set('inStock', inStock);
    if (express) qs.set('express', express);
    if (hasTier) qs.set('hasTier', hasTier);
    if (anchor) qs.set('anchor', anchor);
    if (oem) qs.set('oem', oem);
    if (minPrice) qs.set('minPrice', minPrice);
    if (maxPrice) qs.set('maxPrice', maxPrice);
    if (minDiscount) qs.set('minDiscount', minDiscount);
    if (sort) qs.set('sort', sort);
    qs.set('page', String(page));
    qs.set('limit', '24');

    apiFetch(`/products?${qs.toString()}`)
      .then(setData)
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams.toString()]);

  const setParam = (key, val) => {
    const next = new URLSearchParams(searchParams);
    if (val) next.set(key, val);
    else next.delete(key);
    if (key !== 'page') next.set('page', '1');
    setSearchParams(next);
  };

  const toggleMulti = (key, val) => {
    const cur = splitCsv(searchParams.get(key));
    const nextArr = cur.includes(val) ? cur.filter((x) => x !== val) : [...cur, val];
    setParam(key, nextArr.join(','));
  };

  const resetAll = () => setSearchParams(new URLSearchParams());

  const activeChips = [
    ...selectedCats.map((c) => ({ label: `Category: ${c}`, clear: () => toggleMulti('category', c) })),
    ...selectedActs.map((a) => ({ label: `Specialty: ${a}`, clear: () => toggleMulti('activity', a) })),
    ...selectedBrands.map((b) => ({ label: `Brand: ${b}`, clear: () => toggleMulti('brand', b) })),
    ...(inStock === '1' ? [{ label: 'In Stock Only', clear: () => setParam('inStock', '') }] : []),
    ...(express === '1' ? [{ label: 'Express Dispatch', clear: () => setParam('express', '') }] : []),
    ...(hasTier === '1' ? [{ label: 'Bulk Slab Discount', clear: () => setParam('hasTier', '') }] : []),
    ...(anchor === '1' ? [{ label: 'Top 1,500 Bestsellers', clear: () => setParam('anchor', '') }] : []),
    ...(oem === '1' ? [{ label: 'Value Top 100 SKUs', clear: () => setParam('oem', '') }] : []),
    ...(minDiscount ? [{ label: `${minDiscount}%+ Off`, clear: () => setParam('minDiscount', '') }] : []),
    ...(minPrice || maxPrice ? [{ label: `₹${minPrice || 0} – ${maxPrice ? `₹${maxPrice}` : 'Max'}`, clear: () => { const n = new URLSearchParams(searchParams); n.delete('minPrice'); n.delete('maxPrice'); n.set('page', '1'); setSearchParams(n); } }] : []),
    ...(q ? [{ label: `Search: "${q}"`, clear: () => setParam('q', '') }] : []),
  ];

  const pageTitle = selectedCats.length === 1
    ? `${selectedCats[0]} Dental Supplies Online | Mediverse`
    : selectedBrands.length === 1
    ? `${selectedBrands[0]} Dental Products Wholesale | Mediverse`
    : 'Shop 16,820+ Dental Supplies Wholesale | Mediverse';

  const filterPanelContent = (
    <div className="space-y-4 text-xs">
      <div className="flex items-center justify-between">
        <span className="font-extrabold text-sm text-slate-900">Filter Catalog {activeChips.length > 0 ? `(${activeChips.length})` : ''}</span>
        <button type="button" onClick={resetAll} className="text-brand-700 font-bold hover:underline">Reset All</button>
      </div>

      <div className="space-y-2 border-t pt-4">
        <div className="font-bold text-slate-800">Quick Toggles</div>
        {[
          ['inStock', 'In Stock Only'],
          ['express', '24-Hr Express Dispatch'],
          ['hasTier', 'Bulk Slab Discount'],
          ['anchor', 'Top 1,500 Bestsellers'],
          ['oem', 'Value Top 100 SKUs'],
        ].map(([k, lbl]) => (
          <label key={k} className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={searchParams.get(k) === '1'}
              onChange={(e) => setParam(k, e.target.checked ? '1' : '')}
              className="rounded border-slate-300 text-brand-700"
            />
            <span>{lbl}</span>
          </label>
        ))}
      </div>

      <MultiFilterBox
        title="Categories (Multi-Select)"
        items={filters.categories}
        selected={selectedCats}
        onToggle={(val) => toggleMulti('category', val)}
        searchPlaceholder="Find category..."
      />

      <MultiFilterBox
        title="Clinical Specialty (Multi-Select)"
        items={filters.activities}
        selected={selectedActs}
        onToggle={(val) => toggleMulti('activity', val)}
        searchPlaceholder="Find specialty..."
      />

      <MultiFilterBox
        title={`Brands (${filters.brands.length || 378})`}
        items={filters.brands}
        selected={selectedBrands}
        onToggle={(val) => toggleMulti('brand', val)}
        searchPlaceholder="Search Waldent, 3M, Mani..."
      />

      <div className="border-t pt-4">
        <div className="font-bold text-slate-800 mb-2">Discount Slab</div>
        <div className="flex flex-wrap gap-1.5">
          {[['10', '10%+ Off'], ['20', '20%+ Off'], ['30', '30%+ Off'], ['50', '50%+ Off']].map(([val, lbl]) => (
            <button
              key={val}
              type="button"
              onClick={() => setParam('minDiscount', minDiscount === val ? '' : val)}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${minDiscount === val ? 'bg-brand-800 text-white border-brand-800' : 'border-slate-200 bg-slate-50 hover:bg-brand-50'}`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      <div className="border-t pt-4">
        <div className="font-bold text-slate-800 mb-2">Price Range (INR)</div>
        <div className="flex flex-wrap gap-1.5 mb-2">
          {[
            ['Under ₹199', '', '199'],
            ['₹200–₹1K', '200', '1000'],
            ['₹1K–₹5K', '1000', '5000'],
            ['₹5K+', '5000', ''],
          ].map(([lbl, mn, mx]) => (
            <button
              key={lbl}
              type="button"
              onClick={() => {
                const next = new URLSearchParams(searchParams);
                if (mn) next.set('minPrice', mn); else next.delete('minPrice');
                if (mx) next.set('maxPrice', mx); else next.delete('maxPrice');
                next.set('page', '1');
                setSearchParams(next);
              }}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-brand-50 hover:border-brand-600 text-[11px] font-semibold"
            >
              {lbl}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input type="number" placeholder="Min ₹" value={minPrice} onChange={(e) => setParam('minPrice', e.target.value)} className="border rounded-xl px-2.5 py-1.5 bg-slate-50" />
          <input type="number" placeholder="Max ₹" value={maxPrice} onChange={(e) => setParam('maxPrice', e.target.value)} className="border rounded-xl px-2.5 py-1.5 bg-slate-50" />
        </div>
      </div>
    </div>
  );

  const heading = selectedCats.length === 1
    ? selectedCats[0]
    : selectedBrands.length === 1
    ? selectedBrands[0]
    : selectedActs.length === 1
    ? selectedActs[0]
    : q
    ? `Search: "${q}"`
    : 'Mediverse Complete Dental Catalog';

  const totalPages = data.pagination.totalPages || 1;
  const pageNumbers = Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
    const start = Math.max(1, Math.min(page - 2, totalPages - 4));
    return start + i;
  }).filter((p) => p >= 1 && p <= totalPages);

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <SeoHead title={pageTitle} canonicalPath="/shop" />

      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">{heading}</h1>
          <p className="text-xs text-slate-500 mt-1">
            Showing {data.items.length} of {data.pagination.total.toLocaleString()} matching dental SKUs
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMobDrawer(true)}
            className="lg:hidden inline-flex items-center gap-1.5 bg-white border border-slate-200 px-3.5 py-2 rounded-xl text-xs font-bold"
          >
            <SlidersHorizontal className="w-4 h-4" /> Filters {activeChips.length > 0 ? `(${activeChips.length})` : ''}
          </button>
          <select
            value={sort}
            onChange={(e) => setParam('sort', e.target.value)}
            className="bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-semibold"
          >
            <option value="popular">Sort: Recommended</option>
            <option value="rating">Top Rated</option>
            <option value="discount">Highest Discount</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="newest">Newest Added</option>
          </select>
        </div>
      </div>

      {/* Removable Active Filter Chips */}
      {activeChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 mb-5">
          {activeChips.map((chip, idx) => (
            <button
              key={idx}
              type="button"
              onClick={chip.clear}
              className="inline-flex items-center gap-1.5 bg-brand-50 text-brand-800 border border-brand-200 px-3 py-1 rounded-full text-xs font-bold hover:bg-brand-100"
            >
              <span>{chip.label}</span>
              <X className="w-3.5 h-3.5" />
            </button>
          ))}
          <button type="button" onClick={resetAll} className="text-xs font-bold text-slate-500 hover:text-red-600 px-2">
            Clear All
          </button>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <aside className="hidden lg:block lg:col-span-3 bg-white border border-slate-200 rounded-2xl p-5 sticky top-28 max-h-[82vh] overflow-y-auto">
          {filterPanelContent}
        </aside>

        <div className="lg:col-span-9">
          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="bg-white rounded-2xl border border-slate-200 h-72 animate-pulse" />
              ))}
            </div>
          ) : data.items.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
              <div className="text-lg font-bold text-slate-800">No products matched those filters</div>
              <button type="button" onClick={resetAll} className="mt-4 bg-brand-800 text-white px-5 py-2.5 rounded-xl text-xs font-bold">
                Clear All Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {data.items.map((p) => (
                <ProductCard
                  key={p.product_id}
                  product={p}
                  onToggleCompare={toggleCompare}
                  isCompared={compareItems.some((c) => c.product_id === p.product_id)}
                />
              ))}
            </div>
          )}

          {/* Numbered Pagination */}
          {totalPages > 1 && (
            <div className="mt-8 flex flex-wrap items-center justify-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setParam('page', String(page - 1))}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold disabled:opacity-40"
              >
                Prev
              </button>
              {pageNumbers.map((pn) => (
                <button
                  key={pn}
                  type="button"
                  onClick={() => setParam('page', String(pn))}
                  className={`w-9 h-9 rounded-xl text-xs font-bold border ${pn === page ? 'bg-brand-800 text-white border-brand-800 shadow' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'}`}
                >
                  {pn}
                </button>
              ))}
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setParam('page', String(page + 1))}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      {mobDrawer && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex justify-end">
          <div className="w-80 max-w-[88vw] bg-white h-full flex flex-col">
            <div className="flex items-center justify-between p-4 border-b">
              <span className="font-extrabold text-sm text-slate-900">Catalog Filters</span>
              <button type="button" onClick={() => setMobDrawer(false)} className="p-1.5 rounded-lg bg-slate-100"><X className="w-5 h-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              {filterPanelContent}
            </div>
            <div className="p-4 border-t bg-slate-50 flex gap-2">
              <button type="button" onClick={resetAll} className="flex-1 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold">Reset</button>
              <button type="button" onClick={() => setMobDrawer(false)} className="flex-1 py-2.5 rounded-xl bg-brand-800 text-white text-xs font-bold">Show {data.pagination.total.toLocaleString()} Items</button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Compare Tray */}
      {compareItems.length > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 bg-slate-900 text-white rounded-2xl shadow-2xl px-4 py-2.5 flex items-center gap-3 max-w-[95vw] border border-slate-700">
          <div className="flex items-center gap-1.5 text-xs font-bold">
            <Scale className="w-4 h-4 text-tealx-600" />
            <span>Compare ({compareItems.length}/4)</span>
          </div>
          <div className="hidden sm:flex items-center gap-1.5">
            {compareItems.map((it) => (
              <span key={it.product_id} className="bg-slate-800 text-[11px] px-2.5 py-1 rounded-lg flex items-center gap-1 max-w-[140px]">
                <span className="truncate">{it.name}</span>
                <button type="button" onClick={() => toggleCompare(it)} className="text-slate-400 hover:text-white">×</button>
              </span>
            ))}
          </div>
          <button type="button" onClick={() => setCompareOpen(true)} className="bg-tealx-600 hover:bg-tealx-700 text-white px-3.5 py-1.5 rounded-xl text-xs font-bold shrink-0">
            Compare Side-by-Side
          </button>
          <button type="button" onClick={() => setCompareItems([])} className="text-xs text-slate-400 hover:text-white shrink-0">Clear</button>
        </div>
      )}

      {/* Side-by-Side Product Comparison Modal */}
      {compareOpen && compareItems.length > 0 && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-5xl w-full p-6 max-h-[90vh] overflow-auto space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2"><Scale className="w-5 h-5 text-brand-700" /> Side-by-Side Product Comparison</h2>
              <button type="button" onClick={() => setCompareOpen(false)} className="p-1.5 rounded-lg bg-slate-100"><X className="w-5 h-5" /></button>
            </div>
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b">
                  <th className="p-3 w-36 text-slate-500 uppercase">Spec</th>
                  {compareItems.map((it) => (
                    <th key={it.product_id} className="p-3 min-w-[180px] align-top">
                      <img src={it.image_url || FALLBACK_IMG} onError={(e) => { if (e.currentTarget.src !== FALLBACK_IMG) e.currentTarget.src = FALLBACK_IMG; }} alt={it.name} className="w-20 h-20 object-contain bg-slate-50 rounded-xl border p-1 mb-2" />
                      <Link to={`/product/${it.slug}`} className="font-bold text-slate-900 hover:text-brand-700 line-clamp-2">{it.name}</Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                <tr><td className="p-3 font-bold text-slate-500">Brand</td>{compareItems.map((it) => <td key={it.product_id} className="p-3 font-bold">{it.brand_name || '-'}</td>)}</tr>
                <tr><td className="p-3 font-bold text-slate-500">SKU</td>{compareItems.map((it) => <td key={it.product_id} className="p-3 font-mono">{it.sku}</td>)}</tr>
                <tr><td className="p-3 font-bold text-slate-500">Selling Price</td>{compareItems.map((it) => <td key={it.product_id} className="p-3 text-base font-black text-brand-900">{formatINR(it.selling_price)} {Number(it.discount_pct) > 0 && <span className="text-[11px] text-emerald-700 font-bold">({Math.round(Number(it.discount_pct))}% off)</span>}</td>)}</tr>
                <tr><td className="p-3 font-bold text-slate-500">Best Bulk Slab</td>{compareItems.map((it) => { const t = parseJsonSafe(it.tier_prices_json, []); const best = Array.isArray(t) && t.length ? t[t.length - 1] : null; return <td key={it.product_id} className="p-3">{best ? `${best.qty || best.min_qty}+ @ ${formatINR(best.price || best.tier_price)}` : 'Standard rate'}</td>; })}</tr>
                <tr><td className="p-3 font-bold text-slate-500">GST Rate</td>{compareItems.map((it) => <td key={it.product_id} className="p-3">{Number(it.gst_pct)}%</td>)}</tr>
                <tr><td className="p-3 font-bold text-slate-500">Rating</td>{compareItems.map((it) => <td key={it.product_id} className="p-3 text-amber-600 font-bold">★ {Number(it.rating_avg || 4.6).toFixed(1)}</td>)}</tr>
                <tr><td className="p-3 font-bold text-slate-500">Stock &amp; Dispatch</td>{compareItems.map((it) => <td key={it.product_id} className="p-3">{it.is_in_stock ? `In Stock (${it.dispatch_days || 2}d dispatch)` : 'Out of Stock'}</td>)}</tr>
                <tr><td className="p-3 font-bold text-slate-500">Action</td>{compareItems.map((it) => <td key={it.product_id} className="p-3"><button type="button" disabled={!it.is_in_stock} onClick={() => addToCart(it, 1)} className="bg-brand-800 text-white px-3.5 py-2 rounded-xl font-bold disabled:opacity-40">+ Add to Cart</button></td>)}</tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
