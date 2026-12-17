import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, ArrowRight, CheckSquare, Square } from 'lucide-react';
import { apiFetch } from '../lib/api';
import SeoHead from '../components/SeoHead';

export default function BrandsPage() {
  const [brands, setBrands] = useState([]);
  const [q, setQ] = useState('');
  const [seg, setSeg] = useState('all');
  const [selected, setSelected] = useState([]);

  useEffect(() => {
    apiFetch('/filters').then((d) => setBrands(d.brands || [])).catch(() => {});
  }, []);

  const toggleBrand = (name) => {
    setSelected((prev) => (prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name]));
  };

  const filtered = brands.filter((b) => {
    if (q.trim() && !b.name.toLowerCase().includes(q.trim().toLowerCase())) return false;
    if (seg === 'international') return Boolean(b.is_international);
    if (seg === 'indian') return !b.is_international;
    return true;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
      <SeoHead title="Dental Brands Wholesale Directory | Mediverse" canonicalPath="/brands" />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">All {brands.length} Dental &amp; Oral Care Brands on Mediverse</h1>
          <p className="text-xs text-slate-500 mt-1">Click any brand to shop, or select multiple brands to filter together</p>
        </div>
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search brands (Waldent, 3M, Dentsply, GDC)..." className="w-full pl-9 pr-3 py-2.5 border rounded-xl text-sm bg-white" />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2 text-xs font-bold">
          {[['all', `All Brands (${brands.length})`], ['indian', 'Indian & Direct OEM'], ['international', 'International Imports']].map(([k, lbl]) => (
            <button key={k} type="button" onClick={() => setSeg(k)} className={`px-3.5 py-2 rounded-xl border ${seg === k ? 'bg-brand-800 text-white border-brand-800' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'}`}>
              {lbl}
            </button>
          ))}
        </div>
        {selected.length > 0 && (
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setSelected([])} className="text-xs font-bold text-slate-500 hover:text-red-600">Clear ({selected.length})</button>
            <Link to={`/shop?brand=${encodeURIComponent(selected.join(','))}`} className="bg-tealx-600 hover:bg-tealx-700 text-white px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shadow">
              Shop {selected.length} Selected Brands <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-3">
        {filtered.map((b) => {
          const picked = selected.includes(b.name);
          return (
            <div
              key={b.slug}
              className={`bg-white border rounded-xl p-3.5 transition flex flex-col justify-between gap-2 ${picked ? 'border-brand-700 ring-2 ring-brand-600/20' : 'border-slate-200 hover:border-brand-600'}`}
            >
              <div className="flex items-start justify-between gap-2">
                <Link to={`/shop?brand=${encodeURIComponent(b.name)}`} className="font-bold text-sm text-slate-900 hover:text-brand-700 truncate flex-1">
                  {b.logo_url && <img src={b.logo_url} alt={b.name} className="h-7 object-contain mb-1.5" />}
                  <div className="truncate">{b.name}</div>
                </Link>
                <button type="button" onClick={() => toggleBrand(b.name)} title="Select for multi-brand shop filter" className="text-brand-700 shrink-0 p-0.5">
                  {picked ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4 text-slate-300" />}
                </button>
              </div>
              <div className="text-xs text-slate-500">{Number(b.sku_count || 0).toLocaleString()} SKUs</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
