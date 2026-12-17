import { useState } from 'react';
import { Building2, GraduationCap, Hospital, CheckCircle2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import SeoHead from '../components/SeoHead';

export default function ClinicsPage() {
  const [form, setForm] = useState({ source_type: 'clinic', name: '', city: '', state: 'Delhi', phone: '', email: '', notes: '' });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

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
