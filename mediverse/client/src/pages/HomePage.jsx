import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Tag, ShieldCheck, Building2, Shield, Truck, GraduationCap, Repeat, BadgePercent, ChevronDown } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiFetch, formatINR, FALLBACK_IMG } from '../lib/api';
import ProductCard from '../components/ProductCard';
import SeoHead from '../components/SeoHead';
import AdSlot from '../components/AdSlot';

const SPECIALTY_TABS = ['Endodontics', 'Restorative', 'Orthodontics', 'Oral & Maxillofacial Surgery', 'Implantology'];

const FAQS = [
  ['Does Mediverse provide valid B2B GST Tax Invoices on every clinic & hospital order?', 'Yes. Every Mediverse order generates an instant GST Tax Invoice (CGST + SGST for Delhi or IGST inter-state) with full HSN/rate-wise tax breakdown and your buyer GSTIN for 100% Input Tax Credit.'],
  ['How fast does Mediverse deliver across Delhi NCR and Pan-India?', 'Orders across New Delhi, Gurugram, Noida, Greater Noida, Faridabad & Ghaziabad qualify for same/next-day Mediverse Express dispatch from our Okhla Phase-II hub. Tier-1 metros deliver in 2–3 business days via Air B2B.'],
  ['Do dental colleges & clinic chains get bulk tier slab discounts or Net-15 credit?', 'Yes. Hundreds of high-velocity consumables carry automatic bulk quantity slabs right on the product page, and verified clinics/colleges receive institutional batch kit pricing plus Net-15 B2B credit terms.'],
  ['Are products on Mediverse genuine and fresh batch?', 'All 16,820+ SKUs across 378 brands (Dentsply, 3M, Mani, Ivoclar, GDC, Prevest DenPro, Waldent, SuperEndo) are sourced from authorized importers and direct Indian manufacturers with strict FEFO batch & expiry tracking.'],
];

export default function HomePage() {
  const { homeData, addBundleToCart } = useStore();
  const [activeTab, setActiveTab] = useState(SPECIALTY_TABS[0]);
  const [tabProds, setTabProds] = useState([]);
  const [openFaq, setOpenFaq] = useState(0);

  const hero = homeData?.settings?.hero_banner || {};
  const faqCfg = homeData?.settings?.home_faqs || {};
  const activeFaqs = Array.isArray(faqCfg.items) && faqCfg.items.length
    ? faqCfg.items.map((x) => [x.q, x.a])
    : FAQS;
  const categories = (homeData?.categories || []).slice(0, 12);
  const activities = (homeData?.activities || []).slice(0, 8);
  const bestsellers = homeData?.bestsellers || [];
  const under199 = homeData?.under199 || [];
  const kits = homeData?.kits || [];
  const brands = (homeData?.brands || []).slice(0, 16);
  const coupons = homeData?.coupons || [];
  const bc = homeData?.buyerCounts || {};

  useEffect(() => {
    apiFetch(`/products?activity=${encodeURIComponent(activeTab)}&inStock=1&limit=4`)
      .then((res) => setTabProds(res.items || []))
      .catch(() => {});
  }, [activeTab]);

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: activeFaqs.map(([q, a]) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: { '@type': 'Answer', text: a },
    })),
  };

  return (
    <div>
      <SeoHead canonicalPath="/" jsonLd={faqSchema} />

      {/* Dynamic Hero */}
      <section className="bg-gradient-to-br from-slate-900 via-brand-900 to-slate-900 text-white">
        <div className="max-w-7xl mx-auto px-4 py-10 md:py-14 grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <span className="inline-flex items-center gap-2 bg-white/10 border border-white/15 px-3.5 py-1.5 rounded-full text-xs font-semibold text-sky-200">
              <ShieldCheck className="w-3.5 h-3.5 text-tealx-600" />
              {hero.eyebrow || 'Dental & Medical Supplies · 16,820+ Genuine Products'}
            </span>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-tight">
              {hero.headline || 'Stock Your Dental Clinic Smarter with Direct Wholesale Slabs'}
            </h1>
            <p className="text-slate-300 text-sm sm:text-base max-w-2xl leading-relaxed">
              {hero.subheadline || 'Shop 378 trusted brands across Endodontics, Restorative, Ortho, Implants & Disposables with instant GST Tax Invoices.'}
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link to={hero.primary_cta_url || '/shop'} className="inline-flex items-center gap-2 bg-tealx-600 hover:bg-tealx-700 text-white px-6 py-3.5 rounded-xl font-bold text-sm shadow-lg transition">
                {hero.primary_cta_label || 'Explore Full Catalog'} <ArrowRight className="w-4 h-4" />
              </Link>
              <Link to="/student-kits" className="inline-flex items-center gap-2 bg-white text-slate-900 hover:bg-sky-50 px-5 py-3.5 rounded-xl font-bold text-sm shadow transition">
                <GraduationCap className="w-4 h-4 text-brand-700" /> BDS/MDS Kits &amp; Clinic Setup
              </Link>
              <Link to="/clinics-and-hospitals" className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 border border-white/20 text-white px-5 py-3.5 rounded-xl font-semibold text-sm transition">
                <Building2 className="w-4 h-4" /> Bulk Quote Request
              </Link>
            </div>
            <div className="pt-3 flex flex-wrap gap-5 text-xs font-semibold text-sky-200">
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-emerald-400" /> {hero.accent_stat_1 || '16,820+ Verified SKUs'}</span>
              <span className="inline-flex items-center gap-1.5"><Shield className="w-4 h-4 text-emerald-400" /> {hero.accent_stat_2 || '378 Dental Brands'}</span>
              <span className="inline-flex items-center gap-1.5"><Truck className="w-4 h-4 text-emerald-400" /> {hero.accent_stat_3 || '24-Hr NCR Dispatch'}</span>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-3">
            <div className="rounded-2xl overflow-hidden border border-white/15 shadow-2xl">
              <img src={hero.hero_image_url || '/hero-mediverse.jpg'} alt="Mediverse Dental Clinical Instruments & Consumables" className="w-full h-44 sm:h-48 object-cover" />
            </div>
            <div className="bg-white/5 border border-white/15 backdrop-blur rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-sky-300">Storewide Offers</span>
                <Link to="/shop?hasTier=1" className="text-xs text-tealx-600 font-semibold hover:underline">Bulk Slabs →</Link>
              </div>
              {coupons.slice(0, 2).map((cp) => (
                <div key={cp.code} className="bg-white/10 rounded-xl p-3 flex items-center justify-between gap-3 border border-white/10">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-sm font-extrabold text-amber-300 font-mono"><Tag className="w-3.5 h-3.5" /> {cp.code}</div>
                    <div className="text-xs text-slate-200 mt-0.5">{cp.description}</div>
                  </div>
                  <Link to="/shop" className="shrink-0 text-[11px] font-bold bg-white text-slate-900 px-3 py-1.5 rounded-lg hover:bg-sky-50">Shop</Link>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Dentalkart-style Quick Utility Shortcuts */}
      <section className="max-w-7xl mx-auto px-4 -mt-5 relative z-10">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-lg p-3 grid grid-cols-2 md:grid-cols-5 gap-2.5 text-xs font-bold">
          <Link to="/shop?maxPrice=199&inStock=1" className="flex items-center gap-2.5 p-3 rounded-xl bg-rose-50 text-rose-800 hover:bg-rose-100 transition">
            <BadgePercent className="w-5 h-5 shrink-0" /> Under ₹199 Savers
          </Link>
          <Link to="/student-kits" className="flex items-center gap-2.5 p-3 rounded-xl bg-teal-50 text-teal-800 hover:bg-teal-100 transition">
            <GraduationCap className="w-5 h-5 shrink-0" /> BDS / MDS Kits
          </Link>
          <Link to="/shop?hasTier=1" className="flex items-center gap-2.5 p-3 rounded-xl bg-amber-50 text-amber-900 hover:bg-amber-100 transition">
            <Tag className="w-5 h-5 shrink-0" /> Wholesale Bulk Slabs
          </Link>
          <Link to="/account" className="flex items-center gap-2.5 p-3 rounded-xl bg-brand-50 text-brand-900 hover:bg-brand-100 transition">
            <Repeat className="w-5 h-5 shrink-0" /> 1-Click Reorder
          </Link>
          <Link to="/shop?activity=Preventive%20%26%20Oral%20Hygiene" className="col-span-2 md:col-span-1 flex items-center gap-2.5 p-3 rounded-xl bg-slate-100 text-slate-900 hover:bg-slate-200 transition">
            <Building2 className="w-5 h-5 shrink-0" /> Personal Oral Care
          </Link>
        </div>
      </section>

      {/* Partner Spotlight Ads (Above Explore by Clinical Specialty) */}
      <section className="max-w-7xl mx-auto px-4 pt-8">
        <AdSlot spot="home_above_specialty" />
      </section>

      {/* Interactive Clinical Specialty Tab Showcase */}
      <section className="max-w-7xl mx-auto px-4 pt-10">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900">Explore by Clinical Specialty</h2>
            <p className="text-xs text-slate-500">Switch clinical departments to preview fast-moving essentials</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SPECIALTY_TABS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setActiveTab(t)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                  activeTab === t ? 'bg-brand-800 text-white shadow' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {t.replace('Oral & Maxillofacial Surgery', 'Oral Surgery')}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {tabProds.map((p) => <ProductCard key={p.product_id} product={p} />)}
        </div>
      </section>

      {/* Top Categories Grid */}
      <section className="max-w-7xl mx-auto px-4 pt-12">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-extrabold text-slate-900">Shop by Dental Category</h2>
          <Link to="/shop" className="text-xs font-bold text-brand-700 hover:underline">All Categories →</Link>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {categories.map((cat) => (
            <Link key={cat.slug} to={`/shop?category=${encodeURIComponent(cat.name)}`} className="bg-white border border-slate-200 hover:border-brand-600 rounded-2xl p-3.5 text-center hover:shadow-md transition">
              <div className="aspect-square bg-slate-50 rounded-xl mb-2.5 flex items-center justify-center p-3 overflow-hidden">
                <img src={cat.image_url || FALLBACK_IMG} alt={cat.name} loading="lazy" onError={(e) => { if (e.currentTarget.src !== FALLBACK_IMG) e.currentTarget.src = FALLBACK_IMG; }} className="max-h-full max-w-full object-contain" />
              </div>
              <div className="font-bold text-xs text-slate-900 line-clamp-1">{cat.name}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">{Number(cat.sku_count).toLocaleString()} SKUs</div>
            </Link>
          ))}
        </div>
      </section>

      {/* Under ₹199 Budget Clinic Savers */}
      {under199.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 pt-12">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">Under ₹199 Daily Clinic Savers</h2>
              <p className="text-xs text-slate-500">High-rotation clinic consumables &amp; accessories at everyday low prices</p>
            </div>
            <Link to="/shop?maxPrice=199&inStock=1" className="text-xs font-bold bg-rose-50 text-rose-700 px-3.5 py-2 rounded-xl hover:bg-rose-100">View All Under ₹199 →</Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {under199.slice(0, 4).map((p) => <ProductCard key={p.product_id} product={p} />)}
          </div>
        </section>
      )}

      {/* BDS/MDS Student Kits & Clinic Setup Showcase */}
      {kits.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 pt-12">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">Dental College Student Kits &amp; Clinic Setup Packs</h2>
              <p className="text-xs text-slate-500">Pre-curated BDS Year 1–4, MDS Rotary &amp; New Operatory packages with extra bundle savings</p>
            </div>
            <Link to="/student-kits" className="text-xs font-bold text-brand-700 hover:underline">All Kits &amp; Batch RFQ →</Link>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {kits.map((kit) => (
              <div key={kit.id} className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:shadow-md transition">
                <div>
                  <span className="inline-block bg-teal-50 text-teal-800 border border-teal-200 text-[10px] font-bold px-2.5 py-0.5 rounded-full mb-2">
                    {kit.badge_text} · Save {Number(kit.discount_pct)}%
                  </span>
                  <h3 className="font-extrabold text-sm text-slate-900 leading-snug">{kit.title}</h3>
                  <p className="text-xs text-slate-500 mt-1 line-clamp-2">{kit.subtitle}</p>
                  <div className="text-[11px] font-semibold text-slate-600 mt-2">{kit.items?.length || 0} Curated Clinical SKUs Included</div>
                </div>
                <div className="pt-3 border-t flex items-center justify-between gap-2">
                  <div>
                    <div className="text-base font-black text-slate-900">{formatINR(kit.bundle_price)}</div>
                    <div className="text-[11px] text-slate-400 line-through">{formatINR(kit.regular_total)}</div>
                  </div>
                  <button type="button" onClick={() => addBundleToCart(kit)} className="bg-brand-800 hover:bg-brand-900 text-white px-3.5 py-2 rounded-xl text-xs font-bold">
                    + Add Full Kit
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Bestsellers */}
      <section className="max-w-7xl mx-auto px-4 pt-12">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">Top Clinic Bestsellers (1,500 Anchor SKUs)</h2>
            <p className="text-xs text-slate-500">Ready in stock for fast clinic dispatch with bulk price tiers</p>
          </div>
          <Link to="/shop?anchor=1" className="text-xs font-bold bg-brand-50 text-brand-800 px-3.5 py-2 rounded-xl hover:bg-brand-100">See All 1,500 →</Link>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {bestsellers.map((p) => <ProductCard key={p.product_id} product={p} />)}
        </div>
      </section>

      {/* Network Reach Stats */}
      <section className="max-w-7xl mx-auto px-4 pt-12">
        <div className="bg-gradient-to-r from-slate-900 to-brand-900 text-white rounded-3xl p-8 grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
          <div><div className="text-3xl font-black text-tealx-600">{Number(homeData?.counts?.products || 16820).toLocaleString()}+</div><div className="text-xs text-slate-300 mt-1">Active Dental SKUs</div></div>
          <div><div className="text-3xl font-black text-sky-300">{Number(bc.clinics || 7845).toLocaleString()}+</div><div className="text-xs text-slate-300 mt-1">Clinics Mapped Pan-India</div></div>
          <div><div className="text-3xl font-black text-emerald-300">{Number(bc.hospitals || 1200).toLocaleString()}+</div><div className="text-xs text-slate-300 mt-1">Hospital Dental Units</div></div>
          <div><div className="text-3xl font-black text-amber-300">{Number(bc.colleges || 341).toLocaleString()}</div><div className="text-xs text-slate-300 mt-1">DCI/AIIMS Dental Colleges</div></div>
        </div>
      </section>

      {/* Trusted Dental Brands */}
      <section className="max-w-7xl mx-auto px-4 pt-12">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-extrabold text-slate-900">Authorized &amp; Trusted Dental Brands ({homeData?.counts?.brands || 378})</h2>
          <Link to="/brands" className="text-xs font-bold text-brand-700 hover:underline">All Brands →</Link>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          {brands.map((b) => (
            <Link key={b.slug} to={`/shop?brand=${encodeURIComponent(b.name)}`} className="bg-white border border-slate-200 hover:border-brand-600 rounded-xl px-3 py-3 text-center transition">
              <div className="font-bold text-xs text-slate-900 truncate">{b.name}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">{b.sku_count} SKUs</div>
            </Link>
          ))}
        </div>
      </section>

      {/* SEO & GEO FAQ Section */}
      <section className="max-w-4xl mx-auto px-4 pt-14">
        <h2 className="text-xl font-extrabold text-slate-900 mb-4 text-center">{faqCfg.heading || 'Frequently Asked Questions — Mediverse Dental Supply'}</h2>
        <div className="space-y-2.5">
          {activeFaqs.map(([q, a], idx) => (
            <div key={idx} className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenFaq(openFaq === idx ? -1 : idx)}
                className="w-full px-5 py-4 text-left font-bold text-sm text-slate-900 flex items-center justify-between gap-4"
              >
                <span>{q}</span>
                <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${openFaq === idx ? 'rotate-180' : ''}`} />
              </button>
              {openFaq === idx && <div className="px-5 pb-4 text-xs text-slate-600 leading-relaxed border-t pt-3">{a}</div>}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
