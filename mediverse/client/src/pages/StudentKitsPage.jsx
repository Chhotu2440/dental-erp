import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { GraduationCap, ShoppingCart, CheckCircle2, Building2 } from 'lucide-react';
import { apiFetch, formatINR } from '../lib/api';
import { useStore } from '../context/StoreContext';
import SeoHead from '../components/SeoHead';

export default function StudentKitsPage() {
  const { addBundleToCart, showToast, homeData } = useStore();
  const [kits, setKits] = useState([]);
  const [audFilter, setAudFilter] = useState('all');
  const [batchForm, setBatchForm] = useState({ requester_name: '', organization: '', phone: '', city: '', qty_requested: 50, product_name: 'BDS Batch Student Kits', notes: '' });
  const kp = homeData?.settings?.kits_page || {};

  useEffect(() => {
    apiFetch('/kits').then((res) => setKits(res.kits || [])).catch(() => {});
  }, []);

  const filteredKits = kits.filter((k) => {
    if (audFilter === 'all') return true;
    if (audFilter === 'bds') return String(k.audience || '').startsWith('bds');
    if (audFilter === 'mds') return String(k.audience || '').startsWith('mds');
    if (audFilter === 'clinic') return ['new_clinic', 'hospital_dept'].includes(k.audience);
    return k.audience === audFilter;
  });

  const submitBatchQuote = async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/quotes', { method: 'POST', body: JSON.stringify(batchForm) });
      showToast(res.message);
      setBatchForm({ requester_name: '', organization: '', phone: '', city: '', qty_requested: 50, product_name: 'BDS Batch Student Kits', notes: '' });
    } catch (err) {
      showToast(err.message);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-10">
      <SeoHead
        title="BDS/MDS Dental Student Kits & New Clinic Setup Bundles | Mediverse"
        description="Shop curated BDS 1st to 4th Year Pre-Clinical & Clinical Kits, MDS Endodontics packs, and New Dental Clinic Operatory setups on Mediverse."
        canonicalPath="/student-kits"
      />

      <div className="bg-gradient-to-r from-brand-900 to-tealx-700 text-white rounded-3xl p-8 flex flex-wrap items-center justify-between gap-6">
        <div className="max-w-2xl space-y-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold bg-white/15 px-3 py-1 rounded-full"><GraduationCap className="w-4 h-4" /> {kp.eyebrow || 'Dental College & Clinic Launch Hub'}</div>
          <h1 className="text-3xl font-extrabold">{kp.headline || 'Student Clinical Kits & Turnkey Clinic Bundles'}</h1>
          <p className="text-sm text-sky-100">{kp.subheadline || 'Built for individual buyers, BDS 1st–4th Year students, MDS residents, college store officers, and doctors opening a new dental operatory.'}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          ['all', 'All Bundles'],
          ['bds', 'BDS Student Years 1–4'],
          ['mds', 'MDS / Residency'],
          ['clinic', 'New Clinic & Hospital'],
          ['individual', 'Individual & Home Care'],
        ].map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            onClick={() => setAudFilter(k)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition ${audFilter === k ? 'bg-brand-800 text-white shadow' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'}`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {filteredKits.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-10 text-center space-y-3">
          <div className="font-bold text-slate-800 text-base">No pre-packaged kits listed in this category yet</div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">Admins can create &amp; assign bundles here from the ERP dashboard, or you can browse individual oral care &amp; dental supplies directly.</p>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <button type="button" onClick={() => setAudFilter('all')} className="bg-brand-800 text-white px-4 py-2 rounded-xl text-xs font-bold">View All Bundles</button>
            <Link to="/shop" className="border border-slate-300 bg-slate-50 text-slate-800 px-4 py-2 rounded-xl text-xs font-bold hover:bg-slate-100">Browse Full Catalog →</Link>
          </div>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-6">
          {filteredKits.map((kit) => (
          <div key={kit.id} className="bg-white border border-slate-200 rounded-3xl p-6 flex flex-col justify-between gap-5 shadow-sm">
            <div className="space-y-3">
              {kit.image_url && (
                <div className="h-40 rounded-2xl overflow-hidden border bg-slate-50">
                  <img src={kit.image_url} alt={kit.title} className="w-full h-full object-cover" />
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="bg-teal-50 text-teal-800 border border-teal-200 px-3 py-1 rounded-full text-xs font-bold">{kit.badge_text}</span>
                <span className="bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-full text-xs font-extrabold">Bundle Save {Number(kit.discount_pct)}%</span>
              </div>
              <h2 className="text-xl font-extrabold text-slate-900">{kit.title}</h2>
              <p className="text-xs text-slate-600">{kit.subtitle}</p>
              <div className="border-t pt-3 space-y-2">
                <div className="text-xs font-bold uppercase text-slate-500">Included SKUs ({kit.items?.length || 0})</div>
                {(kit.items || []).map((it) => (
                  <div key={it.product_id} className="flex items-center justify-between text-xs bg-slate-50 rounded-xl px-3 py-2">
                    <span className="font-semibold text-slate-800 truncate pr-2">{it.kit_qty} × {it.name}</span>
                    <span className="font-bold text-slate-900 shrink-0">{formatINR(it.selling_price)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t pt-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs text-slate-400 line-through">Regular Total: {formatINR(kit.regular_total)}</div>
                <div className="text-2xl font-black text-brand-900">{formatINR(kit.bundle_price)}</div>
              </div>
              <button type="button" onClick={() => addBundleToCart(kit)} className="bg-brand-800 hover:bg-brand-900 text-white px-5 py-3 rounded-xl text-xs font-bold inline-flex items-center gap-2 shadow">
                <ShoppingCart className="w-4 h-4" /> Add Complete Kit to Cart
              </button>
            </div>
          </div>
          ))}
        </div>
      )}

      {/* Bulk College Batch Tender RFQ */}
      <div className="bg-white border border-slate-200 rounded-3xl p-8 max-w-3xl">
        <div className="flex items-center gap-2 text-brand-800 font-extrabold text-lg mb-2"><Building2 className="w-5 h-5" /> {kp.rfq_heading || 'College Batch Tender / 25–200 Student Kits Quote'}</div>
        <p className="text-xs text-slate-500 mb-5">{kp.rfq_subheadline || 'Procurement officer or student batch coordinator? Request custom college-branded kits with GST billing & institutional Net-30 credit.'}</p>
        <form onSubmit={submitBatchQuote} className="grid sm:grid-cols-2 gap-3 text-xs">
          <input required placeholder="Coordinator / Dean / Store Officer *" value={batchForm.requester_name} onChange={(e) => setBatchForm({ ...batchForm, requester_name: e.target.value })} className="border rounded-xl px-3.5 py-2.5" />
          <input required placeholder="Dental College / Hospital Name *" value={batchForm.organization} onChange={(e) => setBatchForm({ ...batchForm, organization: e.target.value })} className="border rounded-xl px-3.5 py-2.5" />
          <input required placeholder="Phone / WhatsApp *" value={batchForm.phone} onChange={(e) => setBatchForm({ ...batchForm, phone: e.target.value })} className="border rounded-xl px-3.5 py-2.5" />
          <input placeholder="City / State" value={batchForm.city} onChange={(e) => setBatchForm({ ...batchForm, city: e.target.value })} className="border rounded-xl px-3.5 py-2.5" />
          <select value={batchForm.product_name} onChange={(e) => setBatchForm({ ...batchForm, product_name: e.target.value })} className="border rounded-xl px-3.5 py-2.5 bg-slate-50">
            <option>BDS 1st Year Batch Kits</option>
            <option>BDS 2nd Year Prostho/Cons Kits</option>
            <option>BDS Final Year Exam Kits</option>
            <option>MDS Department Bulk Kit</option>
            <option>New Clinic Turnkey Setup</option>
          </select>
          <input type="number" placeholder="Batch Size (Qty Kits)" value={batchForm.qty_requested} onChange={(e) => setBatchForm({ ...batchForm, qty_requested: e.target.value })} className="border rounded-xl px-3.5 py-2.5" />
          <textarea rows={2} placeholder="Any custom instruments / textbooks / delivery date..." value={batchForm.notes} onChange={(e) => setBatchForm({ ...batchForm, notes: e.target.value })} className="border rounded-xl px-3.5 py-2.5 sm:col-span-2" />
          <button type="submit" className="sm:col-span-2 bg-brand-800 hover:bg-brand-900 text-white py-3 rounded-xl font-bold inline-flex items-center justify-center gap-2"><CheckCircle2 className="w-4 h-4" /> Submit Institutional Kit RFQ</button>
        </form>
      </div>
    </div>
  );
}
