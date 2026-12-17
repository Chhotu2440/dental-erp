import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle, ShieldCheck, Truck, FileText, PhoneCall, Send } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiFetch, makeWhatsAppUrl } from '../lib/api';

export default function Footer() {
  const { homeData, showToast } = useStore();
  const [subInput, setSubInput] = useState('');
  const site = homeData?.settings?.site_config || {};
  const marketing = homeData?.settings?.marketing || {};
  const waUrl = makeWhatsAppUrl(
    site.whatsapp_number || '919871231810',
    'Hi Mediverse Team, I need wholesale dental quotes / clinic order assistance.'
  );

  const subscribe = async (e) => {
    e.preventDefault();
    if (!subInput.trim()) return;
    try {
      const ch = subInput.includes('@') ? 'email' : 'whatsapp';
      const res = await apiFetch('/newsletter', { method: 'POST', body: JSON.stringify({ contact: subInput.trim(), channel: ch }) });
      showToast(res.message);
      setSubInput('');
    } catch (err) {
      showToast(err.message);
    }
  };

  return (
    <footer className="bg-slate-900 text-slate-300 mt-16 no-print">
      {/* Newsletter / Deal Alerts */}
      {marketing.enable_newsletter_bar !== false && (
        <div className="bg-brand-800 text-white">
          <div className="max-w-7xl mx-auto px-4 py-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="font-extrabold text-base">Get Weekly Dental Price Drops &amp; Clinic Rate Cards</div>
              <div className="text-xs text-sky-100">Join clinics across India receiving wholesale flash deals &amp; BDS student kit offers.</div>
            </div>
            <form onSubmit={subscribe} className="flex gap-2 w-full sm:w-auto">
              <input
                value={subInput}
                onChange={(e) => setSubInput(e.target.value)}
                placeholder="Enter email or WhatsApp mobile..."
                className="flex-1 sm:w-72 px-4 py-2.5 rounded-xl text-slate-900 text-xs font-medium focus:outline-none"
              />
              <button type="submit" className="bg-slate-900 hover:bg-slate-800 text-white px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5">
                <Send className="w-3.5 h-3.5" /> Subscribe
              </button>
            </form>
          </div>
        </div>
      )}

      <div className="border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 py-6 grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
          <div className="flex items-center gap-3"><ShieldCheck className="w-8 h-8 text-tealx-600 shrink-0" /><div><div className="font-bold text-white">100% Authentic Supply</div><div>Authorized distributor &amp; OEM sourcing</div></div></div>
          <div className="flex items-center gap-3"><FileText className="w-8 h-8 text-tealx-600 shrink-0" /><div><div className="font-bold text-white">Instant GST Tax Invoice</div><div>Claim 100% B2B GST Input Tax Credit</div></div></div>
          <div className="flex items-center gap-3"><Truck className="w-8 h-8 text-tealx-600 shrink-0" /><div><div className="font-bold text-white">Same-Day NCR Dispatch</div><div>Free shipping above ₹{Number(site.free_shipping_threshold || 2500).toLocaleString()}</div></div></div>
          <div className="flex items-center gap-3"><PhoneCall className="w-8 h-8 text-tealx-600 shrink-0" /><div><div className="font-bold text-white">Dedicated Clinic Desk</div><div>{site.support_phone || '+91-9871231810'}</div></div></div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-10 grid grid-cols-1 md:grid-cols-4 gap-8 text-sm">
        <div>
          <div className="text-xl font-extrabold text-white mb-2">{site.company_name || 'Mediverse'}</div>
          <p className="text-xs text-slate-400 leading-relaxed">{site.tagline}</p>
          <p className="text-xs text-slate-400 mt-3">GSTIN: <span className="text-slate-200 font-mono">{site.gstin || '07AABCM1234F1Z5'}</span></p>
          <p className="text-xs text-slate-400 mt-1">{site.warehouse_address}</p>
        </div>

        <div>
          <div className="font-bold text-white mb-3 text-xs uppercase tracking-wider">Catalog &amp; Kits</div>
          <ul className="space-y-2 text-xs">
            <li><Link to="/shop" className="hover:text-white">Full Dental Catalog (16,820+ SKUs)</Link></li>
            <li><Link to="/student-kits" className="hover:text-white">BDS/MDS Student Kits &amp; Clinic Setup</Link></li>
            <li><Link to="/shop?anchor=1" className="hover:text-white">Top 1,500 Clinic Essentials</Link></li>
            <li><Link to="/shop?maxPrice=199&inStock=1" className="hover:text-white">Under ₹199 Clinic Savers</Link></li>
            <li><Link to="/brands" className="hover:text-white">378 Dental Brands Directory</Link></li>
          </ul>
        </div>

        <div>
          <div className="font-bold text-white mb-3 text-xs uppercase tracking-wider">Accounts &amp; Services</div>
          <ul className="space-y-2 text-xs">
            <li><Link to="/account" className="hover:text-white">My Account, Orders &amp; Invoices</Link></li>
            <li><Link to="/clinics-and-hospitals" className="hover:text-white">Clinics, Hospitals &amp; College RFQs</Link></li>
            <li><Link to="/wishlist" className="hover:text-white">Saved Wishlist</Link></li>
            <li><Link to="/track-order" className="hover:text-white">Track Order &amp; GST Invoice</Link></li>
            <li><Link to="/admin/login" className="hover:text-white">Staff &amp; Admin ERP Login</Link></li>
          </ul>
        </div>

        <div>
          <div className="font-bold text-white mb-3 text-xs uppercase tracking-wider">SEO, GEO &amp; Direct Desk</div>
          <p className="text-xs text-slate-400 mb-3">Automated XML Sitemap &amp; AI-Search GEO Discovery:</p>
          <div className="flex flex-wrap gap-2 mb-4 text-[11px]">
            <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="bg-slate-800 px-2.5 py-1 rounded hover:text-white">sitemap.xml</a>
            <a href="/robots.txt" target="_blank" rel="noreferrer" className="bg-slate-800 px-2.5 py-1 rounded hover:text-white">robots.txt</a>
            <a href="/llms.txt" target="_blank" rel="noreferrer" className="bg-slate-800 px-2.5 py-1 rounded hover:text-white">llms.txt</a>
          </div>
          <a href={waUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold">
            <MessageCircle className="w-4 h-4" /> Chat on WhatsApp
          </a>
        </div>
      </div>

      <div className="border-t border-slate-800 py-4 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} {String(site.legal_name || 'Mediverse Dental & Healthcare Supplies Pvt. Ltd.').replace(/\.+$/, '')}. All rights reserved.
      </div>

      {marketing.enable_whatsapp_float !== false && (
        <a href={waUrl} target="_blank" rel="noreferrer" title="WhatsApp Mediverse Sales" className="fixed bottom-4 right-4 z-30 p-3 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white shadow-xl flex items-center justify-center transition-transform hover:scale-105">
          <MessageCircle className="w-5 h-5" />
        </a>
      )}
    </footer>
  );
}
