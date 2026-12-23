import { useEffect, useState } from 'react';
import { Building2, GraduationCap, Hospital, CheckCircle2, Globe, Search, ExternalLink } from 'lucide-react';
import { apiFetch } from '../lib/api';
import SeoHead from '../components/SeoHead';

export default function ClinicsPage() {
  const [form, setForm] = useState({ source_type: 'clinic', name: '', city: '', state: 'Delhi', phone: '', email: '', notes: '' });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const [dirType, setDirType] = useState('');
  const [dirQ, setDirQ] = useState('');
  const [socialsOnly, setSocialsOnly] = useState(true);
  const [dirItems, setDirItems] = useState([]);
  const [dirTotal, setDirTotal] = useState(0);

  const loadDirectory = async (nextType = dirType, nextQ = dirQ, nextSocials = socialsOnly) => {
    try {
      const qs = new URLSearchParams({
        type: nextType,
        q: nextQ,
        socials: nextSocials ? '1' : '0',
        limit: '36',
      });
      const res = await apiFetch(`/directory?${qs.toString()}`);
      setDirItems(res.items || []);
      setDirTotal(res.total || 0);
    } catch {
      setDirItems([]);
    }
  };

  useEffect(() => {
    loadDirectory(dirType, dirQ, socialsOnly);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirType, socialsOnly]);

  const submit = async (e) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch('/leads', { method: 'POST', body: JSON.stringify(form) });
      setMsg(res.message);
      setForm({ source_type: 'clinic', name: '', city: '', state: 'Delhi', phone: '', email: '', notes: '' });
    } catch (e2) {
      setErr(e2.message);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-10 space-y-10">
      <SeoHead
        title="B2B Clinic Rate Contracts, Hospitals & Student Kits | Mediverse"
        description="Wholesale rate contracts for Indian dental clinics, 1,200+ hospital dental units, and 341 DCI dental colleges."
        canonicalPath="/clinics-and-hospitals"
      />

      <div className="bg-gradient-to-r from-brand-900 to-tealx-700 text-white rounded-3xl p-8 lg:p-10">
        <h1 className="text-3xl font-extrabold">Mediverse Institutional Supply: Clinics, Hospitals &amp; Dental Colleges</h1>
        <p className="text-sky-100 text-sm mt-2 max-w-2xl">Lock wholesale monthly pricing across 1,500+ anchor SKUs, BDS Year 1–4 student kits, and NABH hospital dental consumables with Net-15 credit &amp; GST Tax Invoices.</p>
      </div>

      <div className="grid md:grid-cols-3 gap-5">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-2">
          <Building2 className="w-8 h-8 text-brand-700" />
          <h2 className="font-bold text-lg">Dental Clinics &amp; Chains</h2>
          <p className="text-xs text-slate-600 leading-relaxed">Same/next-day Delhi NCR dispatch, 15–35% off MRP wholesale slabs, zero minimum hassle.</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-2">
          <Hospital className="w-8 h-8 text-tealx-600" />
          <h2 className="font-bold text-lg">Multi-Specialty Hospitals</h2>
          <p className="text-xs text-slate-600 leading-relaxed">Dedicated dental department rate contracts, batch/expiry tracking, and formal PO invoicing.</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-2">
          <GraduationCap className="w-8 h-8 text-amber-600" />
          <h2 className="font-bold text-lg">BDS / MDS Dental Colleges</h2>
          <p className="text-xs text-slate-600 leading-relaxed">Pre-packed BDS 1st–4th Year Student Clinical Kits &amp; bulk department tender supply across India.</p>
        </div>
      </div>

      {/* Pan-India Clinics & Colleges Social Handles Directory */}
      <section className="bg-white border border-slate-200 rounded-3xl p-6 lg:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900">India Dental Clinics, Hospitals &amp; Colleges Directory ({dirTotal.toLocaleString()})</h2>
            <p className="text-xs text-slate-500 mt-0.5">Browse verified websites and official Instagram, Facebook, LinkedIn &amp; YouTube handles across India.</p>
          </div>
          <div className="flex gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={dirQ}
                onChange={(e) => setDirQ(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadDirectory(dirType, dirQ, socialsOnly)}
                placeholder="Search clinic, college, city..."
                className="border rounded-xl pl-8 pr-3 py-2 text-xs w-56"
              />
            </div>
            <button type="button" onClick={() => loadDirectory(dirType, dirQ, socialsOnly)} className="bg-slate-900 text-white px-4 py-2 rounded-xl text-xs font-bold">
              Search
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {[
            ['', 'All Segments'],
            ['clinic', 'Dental Clinics'],
            ['college', 'Dental Colleges'],
            ['hospital', 'Hospitals'],
          ].map(([k, lbl]) => (
            <button
              key={k || 'all'}
              type="button"
              onClick={() => setDirType(k)}
              className={`px-3 py-1.5 rounded-full font-bold border ${dirType === k ? 'bg-brand-800 text-white border-brand-800' : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'}`}
            >
              {lbl}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setSocialsOnly(!socialsOnly)}
            className={`ml-auto px-3 py-1.5 rounded-full font-bold border ${socialsOnly ? 'bg-tealx-600 text-white border-tealx-600' : 'bg-slate-50 border-slate-200 text-slate-600'}`}
          >
            {socialsOnly ? 'Showing Web & Social Links' : 'Show All Entries'}
          </button>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          {dirItems.map((item) => (
            <div key={item.id} className="border border-slate-200 rounded-2xl p-4 flex flex-col justify-between gap-3 bg-slate-50/50">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-brand-50 text-brand-800">{item.source_type}</span>
                  <span className="text-[11px] text-slate-500">{item.city}{item.state ? `, ${item.state}` : ''}</span>
                </div>
                <div className="font-bold text-sm text-slate-900 leading-snug">{item.name}</div>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-200/80 font-bold text-[11px]">
                {item.website_url && (
                  <a href={item.website_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 bg-white border border-slate-200 text-slate-800 px-2.5 py-1 rounded-lg hover:bg-slate-100">
                    <Globe className="w-3 h-3" /> Website
                  </a>
                )}
                {item.instagram_url && (
                  <a href={item.instagram_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 bg-pink-50 border border-pink-200 text-pink-700 px-2.5 py-1 rounded-lg hover:bg-pink-100">
                    Instagram <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {item.facebook_url && (
                  <a href={item.facebook_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 bg-blue-50 border border-blue-200 text-blue-700 px-2.5 py-1 rounded-lg hover:bg-blue-100">
                    Facebook <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {item.linkedin_url && (
                  <a href={item.linkedin_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 bg-sky-50 border border-sky-200 text-sky-800 px-2.5 py-1 rounded-lg hover:bg-sky-100">
                    LinkedIn <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {item.youtube_url && (
                  <a href={item.youtube_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 bg-red-50 border border-red-200 text-red-700 px-2.5 py-1 rounded-lg hover:bg-red-100">
                    YouTube <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {!item.website_url && !item.instagram_url && !item.facebook_url && !item.linkedin_url && !item.youtube_url && (
                  <span className="text-slate-400 font-normal">No public social links added yet</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="bg-white border border-slate-200 rounded-3xl p-6 lg:p-8 max-w-2xl">
        <h2 className="text-xl font-extrabold text-slate-900 mb-4">Request Custom Rate Card / Bulk Quote</h2>
        {msg && <div className="mb-4 bg-emerald-50 border border-emerald-200 text-emerald-800 p-3.5 rounded-xl text-xs font-bold flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /> {msg}</div>}
        {err && <div className="mb-4 bg-red-50 border border-red-200 text-red-700 p-3.5 rounded-xl text-xs font-bold">{err}</div>}
        <form onSubmit={submit} className="grid sm:grid-cols-2 gap-3 text-sm">
          <select value={form.source_type} onChange={(e) => setForm({ ...form, source_type: e.target.value })} className="border rounded-xl px-3.5 py-2.5 sm:col-span-2 bg-slate-50 font-semibold">
            <option value="clinic">Dental Clinic / Multi-Branch Chain</option>
            <option value="hospital">Hospital / Dental Department</option>
            <option value="college">Dental College (BDS / MDS Student Kits)</option>
          </select>
          <input required placeholder="Clinic / Hospital / College Name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="border rounded-xl px-3.5 py-2.5 sm:col-span-2" />
          <input required placeholder="City *" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="border rounded-xl px-3.5 py-2.5" />
          <input placeholder="State" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className="border rounded-xl px-3.5 py-2.5" />
          <input required placeholder="Phone / WhatsApp *" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="border rounded-xl px-3.5 py-2.5" />
          <input type="email" placeholder="Official Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="border rounded-xl px-3.5 py-2.5" />
          <textarea rows={3} placeholder="Required items / monthly consumption / student batch count..." value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="border rounded-xl px-3.5 py-2.5 sm:col-span-2" />
          <button type="submit" className="sm:col-span-2 py-3 rounded-xl bg-brand-800 hover:bg-brand-900 text-white font-bold text-sm">
            Submit to Mediverse Sales Desk
          </button>
        </form>
      </div>
    </div>
  );
}
