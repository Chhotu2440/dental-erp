import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  LayoutDashboard, Package, ShoppingBag, Truck, FileText, Users, Tag,
  Settings, Building2, LogOut, Plus, MessageCircle, Edit3, X, Download,
  Briefcase, GraduationCap, MessageSquareQuote, CreditCard, Store, Headphones, Trash2, Search,
  Factory, Target, Megaphone, Globe
} from 'lucide-react';
import { apiFetch, formatINR, makeWhatsAppUrl, parseJsonSafe } from '../../lib/api';
import { useStore } from '../../context/StoreContext';
import SeoHead from '../../components/SeoHead';
import InvoiceModal from '../../components/InvoiceModal';

const ALL_PERMS = ['dashboard', 'products', 'orders', 'deliveries', 'billing', 'staff', 'marketing', 'settings', 'leads'];

export default function AdminPortal() {
  const { staffUser, logoutStaff, showToast, refreshHome } = useStore();
  const [section, setSection] = useState('dashboard');
  const [dash, setDash] = useState(null);

  const [prods, setProds] = useState([]);
  const [prodQ, setProdQ] = useState('');
  const [prodFilters, setProdFilters] = useState([]);
  const [prodModal, setProdModal] = useState(null);
  const [bulkModal, setBulkModal] = useState(false);
  const [bulkText, setBulkText] = useState('');

  const [orders, setOrders] = useState([]);
  const [orderQ, setOrderQ] = useState('');
  const [orderStatuses, setOrderStatuses] = useState([]);
  const [posModal, setPosModal] = useState(false);
  const [posForm, setPosForm] = useState({ customer_name: '', clinic_name: '', phone: '', gstin: '', city: 'New Delhi', state: 'Delhi', pincode: '110024', sku_or_id: '', qty: 1, payment_method: 'NEFT/RTGS' });

  const [deliveries, setDeliveries] = useState([]);
  const [delivQ, setDelivQ] = useState('');
  const [delivStatuses, setDelivStatuses] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [invQ, setInvQ] = useState('');
  const [invStatuses, setInvStatuses] = useState([]);
  const [invModal, setInvModal] = useState(null);

  const [dealers, setDealers] = useState([]);
  const [dealerStatesList, setDealerStatesList] = useState([]);
  const [dealerQ, setDealerQ] = useState('');
  const [dealerStates, setDealerStates] = useState([]);
  const [dealerCredits, setDealerCredits] = useState([]);
  const [newDealer, setNewDealer] = useState({ name: '', city: '', state: 'Delhi', phone: '', brands_handled: '', credit_days: 15 });
  const [posList, setPosList] = useState([]);
  const [poForm, setPoForm] = useState({ dealer_id: '', total_amount: 15000, items_summary: '', notes: '' });

  const [customers, setCustomers] = useState([]);
  const [custQ, setCustQ] = useState('');
  const [custTypes, setCustTypes] = useState([]);
  const [custTiers, setCustTiers] = useState([]);
  const [kits, setKits] = useState([]);
  const [kitModal, setKitModal] = useState(null);
  const [kitSkuQ, setKitSkuQ] = useState('');
  const [kitSkuResults, setKitSkuResults] = useState([]);
  const [merch, setMerch] = useState({ categories: [], brands: [] });
  const [merchQ, setMerchQ] = useState('');
  const [newCat, setNewCat] = useState({ name: '', image_url: '', sort_order: 1 });
  const [newBrand, setNewBrand] = useState({ name: '', logo_url: '' });
  const [quotes, setQuotes] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [supportData, setSupportData] = useState({ returns: [], tickets: [] });

  const [staffList, setStaffList] = useState([]);
  const [newStaff, setNewStaff] = useState({ name: '', email: '', phone: '', password: '', role: 'sales_ops', permissions: ['dashboard', 'orders', 'leads'] });
  const [editStaffModal, setEditStaffModal] = useState(null);

  const [coupons, setCoupons] = useState([]);
  const [subscribers, setSubscribers] = useState([]);
  const [newCoupon, setNewCoupon] = useState({ code: '', description: '', discount_type: 'percent', discount_value: 10, min_order_amount: 2000, max_discount: 1000 });
  const [settings, setSettings] = useState(null);
  const [leads, setLeads] = useState([]);
  const [leadTotal, setLeadTotal] = useState(0);
  const [leadTypes, setLeadTypes] = useState([]);
  const [leadStages, setLeadStages] = useState([]);
  const [leadSocialOnly, setLeadSocialOnly] = useState(false);
  const [leadQ, setLeadQ] = useState('');
  const [leadModal, setLeadModal] = useState(null);

  const [manufacturers, setManufacturers] = useState([]);
  const [mfgStatesList, setMfgStatesList] = useState([]);
  const [mfgQ, setMfgQ] = useState('');
  const [mfgStates, setMfgStates] = useState([]);
  const [mfgTypes, setMfgTypes] = useState([]);
  const [mfgOemOnly, setMfgOemOnly] = useState(false);
  const [newMfg, setNewMfg] = useState({ name: '', city: '', state: 'Delhi', manufacturer_type: 'Indian Manufacturer', product_lines: '', certifications: 'ISO 13485, CDSCO', oem_available: 1, moq_note: '', phone: '', email: '', website_url: '', instagram_url: '', linkedin_url: '' });

  const [competitors, setCompetitors] = useState([]);
  const [compQ, setCompQ] = useState('');
  const [compSegs, setCompSegs] = useState([]);
  const [newComp, setNewComp] = useState({ name: '', segment: 'Full-Line Marketplace', website_url: '', headquarters: '', key_categories: '', private_labels: '', pricing_notes: '', strengths: '', gaps_opportunity: '', instagram_url: '', facebook_url: '', linkedin_url: '', youtube_url: '' });

  const [ads, setAds] = useState([]);
  const [adsConfig, setAdsConfig] = useState({ enabled: true, spots: {} });
  const [adModal, setAdModal] = useState(null);

  const toggleArr = (setter, val) => setter((prev) => (prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val]));

  if (!staffUser) return <Navigate to="/admin/login" replace />;
  const can = (perm) => staffUser.role === 'super_admin' || (staffUser.permissions || []).includes(perm);

  const loadSection = async (sec = section) => {
    try {
      if (sec === 'dashboard' && can('dashboard')) setDash(await apiFetch('/admin/dashboard'));
      else if (sec === 'products' && can('products')) setProds((await apiFetch(`/admin/products?q=${encodeURIComponent(prodQ)}&filter=${encodeURIComponent(prodFilters.join(','))}&limit=40`)).items || []);
      else if (sec === 'orders' && can('orders')) setOrders((await apiFetch(`/admin/orders?q=${encodeURIComponent(orderQ)}&status=${encodeURIComponent(orderStatuses.join(','))}`)).orders || []);
      else if (sec === 'deliveries' && can('deliveries')) setDeliveries((await apiFetch(`/admin/deliveries?q=${encodeURIComponent(delivQ)}&status=${encodeURIComponent(delivStatuses.join(','))}`)).deliveries || []);
      else if (sec === 'billing' && can('billing')) setInvoices((await apiFetch(`/admin/invoices?q=${encodeURIComponent(invQ)}&status=${encodeURIComponent(invStatuses.join(','))}`)).invoices || []);
      else if (sec === 'procurement' && can('products')) {
        const [dRes, poRes] = await Promise.all([
          apiFetch(`/admin/dealers?q=${encodeURIComponent(dealerQ)}&state=${encodeURIComponent(dealerStates.join(','))}&credit=${encodeURIComponent(dealerCredits.join(','))}`),
          apiFetch('/admin/purchase-orders'),
        ]);
        setDealers(dRes.dealers || []);
        setDealerStatesList(dRes.states || []);
        setPosList(poRes.purchase_orders || []);
      } else if (sec === 'customers' && can('orders')) setCustomers((await apiFetch(`/admin/customers?q=${encodeURIComponent(custQ)}&type=${encodeURIComponent(custTypes.join(','))}&tier=${encodeURIComponent(custTiers.join(','))}`)).customers || []);
      else if (sec === 'kits' && can('products')) setKits((await apiFetch('/admin/kits')).kits || []);
      else if (sec === 'merchandising' && can('products')) setMerch(await apiFetch(`/admin/merchandising?q=${encodeURIComponent(merchQ)}`));
      else if (sec === 'quotes' && can('leads')) {
        const [qRes, rRes] = await Promise.all([apiFetch('/admin/quotes'), apiFetch('/admin/reviews')]);
        setQuotes(qRes.quotes || []);
        setReviews(rRes.reviews || []);
      } else if (sec === 'support' && can('orders')) setSupportData(await apiFetch('/admin/support')); else if (sec === 'staff' && can('staff')) setStaffList((await apiFetch('/admin/staff')).staff || []);
      else if (sec === 'marketing' && can('marketing')) {
        const res = await apiFetch('/admin/coupons');
        setCoupons(res.coupons || []);
        setSubscribers(res.subscribers || []);
      } else if (sec === 'settings' && can('settings')) setSettings((await apiFetch('/admin/settings')).settings || {});
      else if (sec === 'leads' && can('leads')) {
        const res = await apiFetch(`/admin/leads?type=${encodeURIComponent(leadTypes.join(','))}&stage=${encodeURIComponent(leadStages.join(','))}&hasSocial=${leadSocialOnly ? '1' : ''}&q=${encodeURIComponent(leadQ)}`);
        setLeads(res.leads || []);
        setLeadTotal(res.total || 0);
      } else if (sec === 'manufacturers' && can('products')) {
        const res = await apiFetch(`/admin/manufacturers?q=${encodeURIComponent(mfgQ)}&state=${encodeURIComponent(mfgStates.join(','))}&type=${encodeURIComponent(mfgTypes.join(','))}&oem=${mfgOemOnly ? '1' : ''}`);
        setManufacturers(res.manufacturers || []);
        setMfgStatesList(res.states || []);
      } else if (sec === 'competitors' && can('leads')) {
        const res = await apiFetch(`/admin/competitors?q=${encodeURIComponent(compQ)}&segment=${encodeURIComponent(compSegs.join(','))}`);
        setCompetitors(res.competitors || []);
      } else if (sec === 'ads' && can('marketing')) {
        const res = await apiFetch('/admin/ads');
        setAds(res.ads || []);
        setAdsConfig(res.adsConfig || { enabled: true, spots: {} });
      }
    } catch (err) {
      showToast(err.message);
    }
  };

  useEffect(() => {
    loadSection(section);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, prodFilters.join(','), orderStatuses.join(','), leadTypes.join(','), leadStages.join(','), leadSocialOnly, dealerStates.join(','), dealerCredits.join(','), delivStatuses.join(','), invStatuses.join(','), custTypes.join(','), custTiers.join(','), mfgStates.join(','), mfgTypes.join(','), mfgOemOnly, compSegs.join(',')]);

  const navItems = [
    ['dashboard', 'Executive Dashboard', LayoutDashboard, 'dashboard'],
    ['orders', 'Orders & POS Desk', ShoppingBag, 'orders'],
    ['deliveries', 'Delivery & AWB', Truck, 'deliveries'],
    ['billing', 'GST Invoices & GSTR-1', FileText, 'billing'],
    ['products', 'Products (16,820+)', Package, 'products'],
    ['procurement', 'Dealers & Supplier POs', Briefcase, 'products'],
    ['manufacturers', 'India Manufacturers (OEM)', Factory, 'products'],
    ['customers', 'Clinics & Net-15 Credit', CreditCard, 'orders'],
    ['kits', 'Student Kits & Bundles', GraduationCap, 'products'],
    ['merchandising', 'Featured Categories & Brands', Store, 'products'],
    ['quotes', 'RFQ Quotes & Reviews', MessageSquareQuote, 'leads'],
    ['support', 'Returns & Help Tickets', Headphones, 'orders'],
    ['leads', 'India Buyers CRM (9,386)', Building2, 'leads'],
    ['competitors', 'Competitors Intelligence', Target, 'leads'],
    ['marketing', 'Coupons & Subscribers', Tag, 'marketing'],
    ['ads', 'Partner Ads & Spots', Megaphone, 'marketing'],
    ['staff', 'Staff & RBAC Roles', Users, 'staff'],
    ['settings', 'Dynamic CMS, SEO & GEO', Settings, 'settings'],
  ].filter(([, , , p]) => can(p));

  const downloadAuthCsv = async (endpoint, filename) => {
    const token = localStorage.getItem('mv_staff_token');
    const res = await fetch(endpoint, { headers: { Authorization: `Bearer ${token}` } });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const saveProduct = async (e) => {
    e.preventDefault();
    if (prodModal.product_id) {
      await apiFetch(`/admin/products/${prodModal.product_id}`, { method: 'PUT', body: JSON.stringify(prodModal) });
      showToast('Product updated!');
    } else {
      await apiFetch('/admin/products', { method: 'POST', body: JSON.stringify(prodModal) });
      showToast('Product added!');
    }
    setProdModal(null);
    loadSection('products');
  };

  const createPosOrder = async (e) => {
    e.preventDefault();
    const res = await apiFetch('/admin/orders', { method: 'POST', body: JSON.stringify(posForm) });
    showToast(`Created ${res.order_number} & Invoice ${res.invoice_number}`);
    setPosModal(false);
    loadSection('orders');
  };

  const saveEditedStaff = async (e) => {
    e.preventDefault();
    await apiFetch(`/admin/staff/${editStaffModal.id}`, { method: 'PUT', body: JSON.stringify(editStaffModal) });
    showToast('Staff member updated!');
    setEditStaffModal(null);
    loadSection('staff');
  };

  const openKitModal = (kit = null) => {
    setKitSkuQ('');
    setKitSkuResults([]);
    if (kit) {
      setKitModal({
        ...kit,
        items: (kit.items || []).map((it) => ({ ...it, kit_qty: Number(it.kit_qty || 1) })),
      });
    } else {
      setKitModal({
        title: '',
        audience: 'bds_1',
        subtitle: '',
        badge_text: 'BDS Essential Kit',
        discount_pct: 10,
        image_url: '',
        sort_order: kits.length + 1,
        is_active: 1,
        items: [],
      });
    }
  };

  const searchKitSkus = async (qStr) => {
    setKitSkuQ(qStr);
    if (!qStr.trim()) {
      setKitSkuResults([]);
      return;
    }
    try {
      const res = await apiFetch(`/admin/products?q=${encodeURIComponent(qStr.trim())}&limit=8`);
      setKitSkuResults(res.items || []);
    } catch {
      setKitSkuResults([]);
    }
  };

  const addSkuToKit = (prod) => {
    setKitModal((prev) => {
      const existing = prev.items.find((x) => Number(x.product_id) === Number(prod.product_id));
      if (existing) {
        return { ...prev, items: prev.items.map((x) => Number(x.product_id) === Number(prod.product_id) ? { ...x, kit_qty: x.kit_qty + 1 } : x) };
      }
      return { ...prev, items: [...prev.items, { ...prod, kit_qty: 1 }] };
    });
  };

  const saveKitModal = async (e) => {
    e.preventDefault();
    const payload = {
      ...kitModal,
      items: (kitModal.items || []).map((x) => ({ product_id: x.product_id, qty: Math.max(1, Number(x.kit_qty || 1)) })),
    };
    if (kitModal.id) {
      await apiFetch(`/admin/kits/${kitModal.id}`, { method: 'PUT', body: JSON.stringify(payload) });
      showToast('Kit bundle saved & published!');
    } else {
      await apiFetch('/admin/kits', { method: 'POST', body: JSON.stringify(payload) });
      showToast('New kit bundle created!');
    }
    setKitModal(null);
    await refreshHome();
    loadSection('kits');
  };

  const maxGmv = dash?.dailySeries?.length ? Math.max(...dash.dailySeries.map((d) => Number(d.gmv)), 1) : 1;

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col md:flex-row">
      <SeoHead title="Mediverse Enterprise Operations ERP" canonicalPath="/admin" />

      <aside className="w-full md:w-64 bg-slate-900 text-slate-200 shrink-0 p-4 flex flex-col justify-between no-print">
        <div>
          <div className="px-2 pb-4 border-b border-slate-800 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-lg font-extrabold text-white">Mediverse ERP</div>
              <div className="text-[11px] text-tealx-600 font-semibold truncate">{staffUser.name}</div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400">{staffUser.role.replace('_', ' ')}</div>
            </div>
            <Link to="/" title="View Live Storefront" className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 shrink-0"><Store className="w-4 h-4" /></Link>
          </div>
          <nav className="mt-3 space-y-1">
            {navItems.map(([key, label, Icon]) => (
              <button key={key} type="button" onClick={() => setSection(key)} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition ${section === key ? 'bg-brand-700 text-white shadow' : 'text-slate-300 hover:bg-slate-800'}`}>
                <Icon className="w-4 h-4 shrink-0" /><span>{label}</span>
              </button>
            ))}
          </nav>
        </div>
        <button type="button" onClick={logoutStaff} className="mt-6 w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-bold text-red-300 hover:bg-slate-800">
          <LogOut className="w-4 h-4" /> Sign Out
        </button>
      </aside>

      <main className="flex-1 p-4 md:p-6 overflow-x-hidden space-y-6">
        {/* EXECUTIVE DASHBOARD + SVG ANALYTICS */}
        {section === 'dashboard' && dash && (
          <div className="space-y-6">
            <h1 className="text-2xl font-extrabold text-slate-900">Mediverse Enterprise Dashboard</h1>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="bg-white rounded-2xl border p-4"><div className="text-[11px] text-slate-500">Revenue</div><div className="text-lg font-black mt-1">{formatINR(dash.ordStats.revenue)}</div></div>
              <div className="bg-white rounded-2xl border p-4"><div className="text-[11px] text-slate-500">GST Collected</div><div className="text-lg font-black text-brand-800 mt-1">{formatINR(dash.ordStats.gst_collected)}</div></div>
              <div className="bg-white rounded-2xl border p-4"><div className="text-[11px] text-slate-500">Pending Dispatch</div><div className="text-lg font-black text-amber-600 mt-1">{dash.ordStats.pending_dispatch || 0}</div></div>
              <div className="bg-white rounded-2xl border p-4"><div className="text-[11px] text-slate-500">Open RFQs</div><div className="text-lg font-black text-rose-600 mt-1">{dash.quoteStats?.open_quotes || 0}</div></div>
              <div className="bg-white rounded-2xl border p-4"><div className="text-[11px] text-slate-500">Active SKUs</div><div className="text-lg font-black text-emerald-700 mt-1">{Number(dash.prodStats.total).toLocaleString()}</div></div>
              <div className="bg-white rounded-2xl border p-4"><div className="text-[11px] text-slate-500">Pan-India Buyers</div><div className="text-lg font-black mt-1">{Number(dash.leadStats.total_leads).toLocaleString()}</div></div>
            </div>

            <div className="grid lg:grid-cols-2 gap-6">
              {/* Revenue Trend Bars */}
              <div className="bg-white rounded-2xl border p-5 space-y-3">
                <h2 className="font-bold text-sm text-slate-900">Recent Daily GMV Trend</h2>
                <div className="flex items-end gap-3 h-40 pt-4 border-b">
                  {dash.dailySeries.map((d, i) => (
                    <div key={i} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                      <div className="text-[10px] font-bold text-brand-800">{formatINR(d.gmv)}</div>
                      <div className="w-full max-w-[44px] bg-gradient-to-t from-brand-800 to-tealx-600 rounded-t-lg" style={{ height: `${Math.max(12, (Number(d.gmv) / maxGmv) * 100)}%` }} />
                      <div className="text-[10px] text-slate-500">{d.day_label}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Catalog Category Depth */}
              <div className="bg-white rounded-2xl border p-5 space-y-2.5">
                <h2 className="font-bold text-sm text-slate-900">Catalog Depth by Category</h2>
                {dash.topCategories.map((c) => (
                  <div key={c.name} className="text-xs space-y-1">
                    <div className="flex justify-between font-semibold"><span>{c.name}</span><span>{c.sku_cnt} SKUs (Avg {formatINR(c.avg_price)})</span></div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden"><div className="h-full bg-brand-700 rounded-full" style={{ width: `${Math.min(100, (c.sku_cnt / 4500) * 100)}%` }} /></div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-2xl border p-5">
                <h2 className="font-bold text-sm text-slate-900 mb-3">Recent Orders</h2>
                <div className="space-y-2 text-xs">
                  {dash.recentOrders.map((o) => (
                    <div key={o.id} className="flex justify-between border-b pb-2">
                      <div><div className="font-bold font-mono text-brand-800">{o.order_number} · {o.clinic_name || o.customer_name}</div><div className="text-slate-500">{o.city}, {o.state} · {o.order_status} · {o.invoice_number}</div></div>
                      <div className="font-extrabold">{formatINR(o.grand_total)}</div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="bg-white rounded-2xl border p-5">
                <h2 className="font-bold text-sm text-slate-900 mb-3">Staff Audit Log</h2>
                <div className="space-y-2 text-xs">
                  {dash.logs.map((l) => (
                    <div key={l.id} className="border-b pb-1.5"><strong>{l.staff_name}</strong> · <span className="font-mono text-brand-700">{l.action}</span> — {l.details}</div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ORDERS + POS DESK */}
        {section === 'orders' && (
          <div className="space-y-4">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <h1 className="text-2xl font-extrabold text-slate-900">Orders &amp; Phone/WhatsApp POS Desk ({orders.length})</h1>
              <div className="flex gap-2">
                <button type="button" onClick={() => downloadAuthCsv('/api/admin/export/orders', 'mediverse_orders_export.csv')} className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"><Download className="w-4 h-4" /> Export Orders CSV</button>
                <button type="button" onClick={() => setPosModal(true)} className="bg-brand-800 text-white px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"><Plus className="w-4 h-4" /> Create Phone/WhatsApp Order</button>
              </div>
            </div>
            <div className="bg-white rounded-2xl border p-3.5 space-y-2.5 text-xs">
              <div className="flex flex-wrap gap-2">
                <input value={orderQ} onChange={(e) => setOrderQ(e.target.value)} placeholder="Search order no, buyer, clinic, phone..." className="flex-1 min-w-[200px] border rounded-xl px-3 py-2" />
                <button type="button" onClick={() => loadSection('orders')} className="bg-slate-900 text-white px-4 py-2 rounded-xl font-bold">Search</button>
                {orderStatuses.length > 0 && <button type="button" onClick={() => setOrderStatuses([])} className="text-red-600 font-bold px-2">Clear ({orderStatuses.length})</button>}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['Placed', 'Confirmed', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled'].map((s) => (
                  <button key={s} type="button" onClick={() => toggleArr(setOrderStatuses, s)} className={`px-2.5 py-1 rounded-full font-bold border ${orderStatuses.includes(s) ? 'bg-brand-800 text-white border-brand-800' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
            <div className="bg-white rounded-2xl border overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b text-slate-600 uppercase"><tr><th className="p-3">Order / Clinic</th><th className="p-3">City / GSTIN</th><th className="p-3">Total</th><th className="p-3">Order Status</th><th className="p-3">Payment</th><th className="p-3 text-right">Invoice</th></tr></thead>
                <tbody>
                  {orders.map((o) => (
                    <tr key={o.id} className="border-b">
                      <td className="p-3"><div className="font-mono font-bold text-brand-800">{o.order_number}</div><div>{o.clinic_name || o.customer_name}</div><div className="text-slate-500">{o.phone}</div></td>
                      <td className="p-3"><div>{o.city}, {o.state}</div><div className="font-mono text-slate-500">{o.gstin || '-'}</div></td>
                      <td className="p-3 font-extrabold">{formatINR(o.grand_total, 2)}</td>
                      <td className="p-3"><select value={o.order_status} onChange={async (e) => { await apiFetch(`/admin/orders/${o.id}/status`, { method: 'PUT', body: JSON.stringify({ order_status: e.target.value, payment_status: o.payment_status }) }); loadSection('orders'); }} className="border rounded-lg px-2 py-1 bg-white font-semibold">{['Placed', 'Confirmed', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled'].map((s) => <option key={s}>{s}</option>)}</select></td>
                      <td className="p-3"><select value={o.payment_status} onChange={async (e) => { await apiFetch(`/admin/orders/${o.id}/status`, { method: 'PUT', body: JSON.stringify({ order_status: o.order_status, payment_status: e.target.value }) }); loadSection('orders'); }} className="border rounded-lg px-2 py-1 bg-white">{['Pending', 'Paid', 'Partially Paid', 'Refunded'].map((s) => <option key={s}>{s}</option>)}</select></td>
                      <td className="p-3 text-right">{o.invoice_id && <button type="button" onClick={async () => setInvModal(await apiFetch(`/admin/invoices/${o.invoice_id}`))} className="text-brand-700 font-bold hover:underline">{o.invoice_number}</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* DELIVERIES */}
        {section === 'deliveries' && (
          <div className="space-y-4">
            <h1 className="text-2xl font-extrabold text-slate-900">Delivery &amp; AWB Dispatch Tracker ({deliveries.length})</h1>
            <div className="bg-white rounded-2xl border p-3.5 space-y-2.5 text-xs">
              <div className="flex flex-wrap gap-2">
                <input value={delivQ} onChange={(e) => setDelivQ(e.target.value)} placeholder="Search order no, AWB, courier, city..." className="flex-1 min-w-[200px] border rounded-xl px-3 py-2" />
                <button type="button" onClick={() => loadSection('deliveries')} className="bg-slate-900 text-white px-4 py-2 rounded-xl font-bold">Search</button>
                {delivStatuses.length > 0 && <button type="button" onClick={() => setDelivStatuses([])} className="text-red-600 font-bold px-2">Clear ({delivStatuses.length})</button>}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['Pending Dispatch', 'Dispatched', 'In Transit', 'Out for Delivery', 'Delivered', 'RTO'].map((s) => (
                  <button key={s} type="button" onClick={() => toggleArr(setDelivStatuses, s)} className={`px-2.5 py-1 rounded-full font-bold border ${delivStatuses.includes(s) ? 'bg-brand-800 text-white border-brand-800' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>{s}</button>
                ))}
              </div>
            </div>
            <div className="space-y-3">
              {deliveries.map((d) => (
                <div key={d.id} className="bg-white rounded-2xl border p-4 grid lg:grid-cols-12 gap-3 items-center text-xs">
                  <div className="lg:col-span-3"><div className="font-mono font-bold text-brand-800">{d.order_number}</div><div className="font-semibold">{d.clinic_name || d.customer_name}</div><div className="text-slate-500">{d.city}, {d.state} - {d.pincode}</div></div>
                  <input value={d.courier_partner} onChange={(e) => setDeliveries(deliveries.map((x) => x.id === d.id ? { ...x, courier_partner: e.target.value } : x))} className="lg:col-span-2 border rounded-xl px-3 py-2" />
                  <input value={d.awb_number} onChange={(e) => setDeliveries(deliveries.map((x) => x.id === d.id ? { ...x, awb_number: e.target.value } : x))} className="lg:col-span-2 border rounded-xl px-3 py-2 font-mono" placeholder="AWB No." />
                  <select value={d.delivery_status} onChange={(e) => setDeliveries(deliveries.map((x) => x.id === d.id ? { ...x, delivery_status: e.target.value } : x))} className="lg:col-span-2 border rounded-xl px-3 py-2 font-semibold bg-slate-50">{['Pending Dispatch', 'Dispatched', 'In Transit', 'Out for Delivery', 'Delivered', 'RTO'].map((s) => <option key={s}>{s}</option>)}</select>
                  <div className="lg:col-span-3 flex gap-2 justify-end">
                    <button type="button" onClick={async () => { await apiFetch(`/admin/deliveries/${d.order_id}`, { method: 'PUT', body: JSON.stringify(d) }); showToast('Dispatch saved!'); loadSection('deliveries'); }} className="bg-brand-800 text-white px-4 py-2 rounded-xl font-bold">Save</button>
                    <a href={makeWhatsAppUrl(d.phone, `Hello ${d.customer_name}, Mediverse order ${d.order_number} is ${d.delivery_status} (${d.courier_partner} AWB: ${d.awb_number || 'Assigning'}).`)} target="_blank" rel="noreferrer" className="bg-emerald-600 text-white px-3 py-2 rounded-xl font-bold inline-flex items-center gap-1"><MessageCircle className="w-3.5 h-3.5" /> WA</a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* GST INVOICES + GSTR-1 */}
        {section === 'billing' && (
          <div className="space-y-4">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <h1 className="text-2xl font-extrabold text-slate-900">GST Tax Invoices &amp; GSTR-1 Export ({invoices.length})</h1>
              <button type="button" onClick={() => downloadAuthCsv('/api/admin/export/gstr1', 'mediverse_gstr1_sales_register.csv')} className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"><Download className="w-4 h-4" /> Export GSTR-1 Sales Register CSV</button>
            </div>
            <div className="bg-white rounded-2xl border p-3.5 space-y-2.5 text-xs">
              <div className="flex flex-wrap gap-2">
                <input value={invQ} onChange={(e) => setInvQ(e.target.value)} placeholder="Search invoice no, order no, buyer, GSTIN..." className="flex-1 min-w-[200px] border rounded-xl px-3 py-2" />
                <button type="button" onClick={() => loadSection('billing')} className="bg-slate-900 text-white px-4 py-2 rounded-xl font-bold">Search</button>
                {invStatuses.length > 0 && <button type="button" onClick={() => setInvStatuses([])} className="text-red-600 font-bold px-2">Clear ({invStatuses.length})</button>}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['Issued', 'Paid', 'Void'].map((s) => (
                  <button key={s} type="button" onClick={() => toggleArr(setInvStatuses, s)} className={`px-2.5 py-1 rounded-full font-bold border ${invStatuses.includes(s) ? 'bg-brand-800 text-white border-brand-800' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>{s}</button>
                ))}
              </div>
            </div>
            <div className="bg-white rounded-2xl border overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b text-slate-600 uppercase"><tr><th className="px-2.5 py-2.5">Invoice / Order</th><th className="px-2.5 py-2.5">Buyer &amp; GSTIN</th><th className="px-2.5 py-2.5">Taxable</th><th className="px-2.5 py-2.5">GST Breakup</th><th className="px-2.5 py-2.5">Total</th><th className="px-2.5 py-2.5">Status</th><th className="px-2.5 py-2.5 text-right">PDF</th></tr></thead>
                <tbody>
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="border-b">
                      <td className="px-2.5 py-2.5"><div className="font-mono font-bold text-brand-800">{inv.invoice_number}</div><div className="text-slate-500">{inv.order_number}</div></td>
                      <td className="px-2.5 py-2.5"><div className="truncate max-w-[180px]">{inv.clinic_name || inv.customer_name}</div><div className="font-mono text-slate-500">{inv.gstin || inv.state}</div></td>
                      <td className="px-2.5 py-2.5">{formatINR(inv.taxable_value, 2)}</td>
                      <td className="px-2.5 py-2.5 whitespace-nowrap">{inv.is_igst ? `IGST ${formatINR(inv.igst_amount, 2)}` : `CGST ${formatINR(inv.cgst_amount, 2)} + SGST ${formatINR(inv.sgst_amount, 2)}`}</td>
                      <td className="px-2.5 py-2.5 font-extrabold">{formatINR(inv.total_amount, 2)}</td>
                      <td className="px-2.5 py-2.5"><button type="button" onClick={async () => { await apiFetch(`/admin/invoices/${inv.id}/status`, { method: 'PUT', body: JSON.stringify({ status: inv.status === 'Paid' ? 'Issued' : 'Paid' }) }); loadSection('billing'); }} className={`px-2 py-0.5 rounded-full font-bold ${inv.status === 'Paid' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>{inv.status}</button></td>
                      <td className="px-2.5 py-2.5 text-right whitespace-nowrap"><button type="button" onClick={async () => setInvModal(await apiFetch(`/admin/invoices/${inv.id}`))} className="text-brand-700 font-bold hover:underline">Print PDF</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* PRODUCTS */}
        {section === 'products' && (
          <div className="space-y-4">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <h1 className="text-2xl font-extrabold text-slate-900">Catalog &amp; Inventory Manager</h1>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => downloadAuthCsv('/api/admin/export/low-stock', 'mediverse_low_stock_reorder.csv')} className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"><Download className="w-4 h-4" /> Low-Stock Reorder CSV</button>
                <button type="button" onClick={() => setBulkModal(true)} className="bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5">Bulk Price/Stock CSV</button>
                <button type="button" onClick={() => setProdModal({ sku: '', name: '', brand_name: '', l1_category: 'Endodontics', mrp: 0, selling_price: 0, gst_pct: 5, stock_qty: 100, is_in_stock: 1, is_anchor: 0, is_oem_target: 0, is_active: 1, meta_title: '', meta_description: '' })} className="bg-brand-800 text-white px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"><Plus className="w-4 h-4" /> Add Product</button>
              </div>
            </div>
            <div className="bg-white rounded-2xl border p-3.5 space-y-2.5 text-xs">
              <div className="flex flex-wrap gap-2">
                <input value={prodQ} onChange={(e) => setProdQ(e.target.value)} placeholder="Search SKU, name, brand..." className="flex-1 min-w-[200px] border rounded-xl px-3.5 py-2" />
                <button type="button" onClick={() => loadSection('products')} className="bg-slate-900 text-white px-4 py-2 rounded-xl font-bold">Search</button>
                {prodFilters.length > 0 && <button type="button" onClick={() => setProdFilters([])} className="text-red-600 font-bold px-2">Clear ({prodFilters.length})</button>}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[['anchor', 'Anchor 1,500'], ['oem', 'OEM Top 100'], ['low_stock', 'Low Stock (<=10)'], ['inactive', 'Inactive']].map(([k, lbl]) => (
                  <button key={k} type="button" onClick={() => toggleArr(setProdFilters, k)} className={`px-3 py-1 rounded-full font-bold border ${prodFilters.includes(k) ? 'bg-brand-800 text-white border-brand-800' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
            <div className="bg-white rounded-2xl border overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b text-slate-600 uppercase"><tr><th className="p-3">SKU / Name</th><th className="p-3">Brand / Cat</th><th className="p-3">MRP / SP</th><th className="p-3">Stock</th><th className="p-3">Tags</th><th className="p-3 text-right">Edit</th></tr></thead>
                <tbody>
                  {prods.map((p) => (
                    <tr key={p.product_id} className="border-b hover:bg-slate-50">
                      <td className="p-3"><div className="font-bold">{p.name}</div><div className="font-mono text-slate-500">{p.sku} · GST {Number(p.gst_pct)}%</div></td>
                      <td className="p-3"><div>{p.brand_name}</div><div className="text-slate-500">{p.l1_category}</div></td>
                      <td className="p-3"><strong>{formatINR(p.selling_price)}</strong> <span className="text-slate-400">({formatINR(p.mrp)})</span></td>
                      <td className="p-3 font-bold">{p.stock_qty}</td>
                      <td className="p-3 space-x-1">{p.is_anchor === 1 && <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold">Anchor</span>}{p.is_oem_target === 1 && <span className="bg-sky-100 text-sky-800 px-2 py-0.5 rounded-full font-bold">OEM 100</span>}</td>
                      <td className="p-3 text-right"><button type="button" onClick={() => setProdModal({ ...p })} className="text-brand-700 font-bold inline-flex items-center gap-1"><Edit3 className="w-3.5 h-3.5" /> Edit</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* PROCUREMENT: 154 DEALERS & PURCHASE ORDERS */}
        {section === 'procurement' && (
          <div className="space-y-6">
            <h1 className="text-2xl font-extrabold text-slate-900">Supplier Procurement (154 Dealers &amp; Purchase Orders)</h1>
            <form onSubmit={async (e) => { e.preventDefault(); const r = await apiFetch('/admin/purchase-orders', { method: 'POST', body: JSON.stringify(poForm) }); showToast(`Created PO ${r.po_number}`); loadSection('procurement'); }} className="bg-white border rounded-2xl p-5 grid sm:grid-cols-4 gap-3 text-xs">
              <select required value={poForm.dealer_id} onChange={(e) => setPoForm({ ...poForm, dealer_id: e.target.value })} className="border rounded-xl px-3 py-2.5 bg-slate-50 font-semibold sm:col-span-2">
                <option value="">Select Verified Dealer / Manufacturer *</option>
                {dealers.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.city}) — {d.brands_handled}</option>)}
              </select>
              <input type="number" placeholder="PO Amount ₹" value={poForm.total_amount} onChange={(e) => setPoForm({ ...poForm, total_amount: e.target.value })} className="border rounded-xl px-3 py-2.5" />
              <button type="submit" className="bg-brand-800 text-white rounded-xl font-bold py-2.5">+ Issue Supplier PO</button>
              <input required placeholder="Items / SKUs Summary *" value={poForm.items_summary} onChange={(e) => setPoForm({ ...poForm, items_summary: e.target.value })} className="border rounded-xl px-3 py-2.5 sm:col-span-4" />
            </form>

            <div className="bg-white border rounded-2xl overflow-x-auto">
              <div className="p-4 border-b font-bold text-sm">Active Supplier Purchase Orders</div>
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b text-slate-600 uppercase"><tr><th className="p-3">PO No</th><th className="p-3">Dealer / Hub</th><th className="p-3">Items Summary</th><th className="p-3">Amount</th><th className="p-3">Status</th></tr></thead>
                <tbody>
                  {posList.map((po) => (
                    <tr key={po.id} className="border-b">
                      <td className="p-3 font-mono font-bold text-brand-800">{po.po_number}</td>
                      <td className="p-3"><div className="font-bold">{po.dealer_name}</div><div className="text-slate-500">{po.dealer_city} · {po.dealer_phone}</div></td>
                      <td className="p-3">{po.items_summary}</td>
                      <td className="p-3 font-extrabold">{formatINR(po.total_amount)}</td>
                      <td className="p-3"><select value={po.status} onChange={async (e) => { await apiFetch(`/admin/purchase-orders/${po.id}`, { method: 'PUT', body: JSON.stringify({ status: e.target.value }) }); loadSection('procurement'); }} className="border rounded-lg px-2 py-1 bg-white">{['Draft', 'Sent', 'Confirmed', 'Partially Received', 'Received', 'Cancelled'].map((s) => <option key={s}>{s}</option>)}</select></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="bg-white border rounded-2xl p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-sm">Verified Dealer Directory ({dealers.length} Matching)</div>
                {(dealerStates.length > 0 || dealerCredits.length > 0) && (
                  <button type="button" onClick={() => { setDealerStates([]); setDealerCredits([]); }} className="text-red-600 font-bold">Reset Multi-Filters</button>
                )}
              </div>
              <form onSubmit={async (e) => { e.preventDefault(); await apiFetch('/admin/dealers', { method: 'POST', body: JSON.stringify(newDealer) }); showToast('Dealer onboarded!'); setNewDealer({ name: '', city: '', state: 'Delhi', phone: '', brands_handled: '', credit_days: 15 }); loadSection('procurement'); }} className="grid sm:grid-cols-6 gap-2 bg-slate-50 border rounded-xl p-3">
                <input required placeholder="New Dealer Name *" value={newDealer.name} onChange={(e) => setNewDealer({ ...newDealer, name: e.target.value })} className="border rounded-lg px-2.5 py-1.5 bg-white sm:col-span-2" />
                <input placeholder="City" value={newDealer.city} onChange={(e) => setNewDealer({ ...newDealer, city: e.target.value })} className="border rounded-lg px-2.5 py-1.5 bg-white" />
                <input placeholder="State" value={newDealer.state} onChange={(e) => setNewDealer({ ...newDealer, state: e.target.value })} className="border rounded-lg px-2.5 py-1.5 bg-white" />
                <input placeholder="Phone" value={newDealer.phone} onChange={(e) => setNewDealer({ ...newDealer, phone: e.target.value })} className="border rounded-lg px-2.5 py-1.5 bg-white" />
                <button type="submit" className="bg-tealx-600 text-white rounded-lg font-bold py-1.5">+ Add Dealer</button>
                <input placeholder="Brands Handled (e.g. Dentsply, 3M, Mani)" value={newDealer.brands_handled} onChange={(e) => setNewDealer({ ...newDealer, brands_handled: e.target.value })} className="border rounded-lg px-2.5 py-1.5 bg-white sm:col-span-4" />
                <input type="number" placeholder="Credit Days" value={newDealer.credit_days} onChange={(e) => setNewDealer({ ...newDealer, credit_days: e.target.value })} className="border rounded-lg px-2.5 py-1.5 bg-white sm:col-span-2" />
              </form>
              <div className="flex flex-wrap gap-2">
                <input value={dealerQ} onChange={(e) => setDealerQ(e.target.value)} placeholder="Search dealers by name, city, state or brand..." className="border rounded-xl px-3 py-2 flex-1 min-w-[200px]" />
                <button type="button" onClick={() => loadSection('procurement')} className="bg-slate-900 text-white px-4 py-2 rounded-xl font-bold">Filter</button>
              </div>
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-bold text-slate-500 mr-1">Credit Terms:</span>
                  {[['advance', 'Cash / Advance'], ['net15', '1–15 Days Credit'], ['net30', '30+ Days Credit']].map(([k, lbl]) => (
                    <button key={k} type="button" onClick={() => toggleArr(setDealerCredits, k)} className={`px-2.5 py-1 rounded-full font-bold border ${dealerCredits.includes(k) ? 'bg-tealx-600 text-white border-tealx-600' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>{lbl}</button>
                  ))}
                </div>
                {dealerStatesList.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-slate-500 mr-1">States (Multi-Select):</span>
                    {dealerStatesList.slice(0, 14).map((st) => (
                      <button key={st.state} type="button" onClick={() => toggleArr(setDealerStates, st.state)} className={`px-2.5 py-1 rounded-full font-bold border ${dealerStates.includes(st.state) ? 'bg-brand-800 text-white border-brand-800' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>
                        {st.state} ({st.cnt})
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[480px] overflow-y-auto pr-1">
                {dealers.map((d) => (
                  <div key={d.id} className="border rounded-xl p-3 space-y-1">
                    <div className="font-bold text-slate-900">{d.name}</div>
                    <div className="text-slate-500">{d.city}, {d.state} · Credit {d.credit_days}d</div>
                    <div className="text-[11px] text-brand-800 truncate">{d.brands_handled}</div>
                    <div className="flex justify-between pt-1"><span className="font-mono">{d.phone || '-'}</span>{d.phone && <a href={makeWhatsAppUrl(d.phone, `Hi ${d.name}, RFQ from Mediverse Procurement.`)} target="_blank" rel="noreferrer" className="text-emerald-700 font-bold">WhatsApp RFQ ↗</a>}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* REGISTERED BUYERS, CLINICS & CREDIT */}
        {section === 'customers' && (
          <div className="space-y-4">
            <h1 className="text-2xl font-extrabold text-slate-900">Registered Buyers, Membership &amp; Net-15 Credit ({customers.length})</h1>
            <div className="bg-white rounded-2xl border p-3.5 space-y-2.5 text-xs">
              <div className="flex flex-wrap gap-2">
                <input value={custQ} onChange={(e) => setCustQ(e.target.value)} placeholder="Search name, clinic, phone, email, city, GSTIN..." className="flex-1 min-w-[200px] border rounded-xl px-3 py-2" />
                <button type="button" onClick={() => loadSection('customers')} className="bg-slate-900 text-white px-4 py-2 rounded-xl font-bold">Search</button>
                {(custTypes.length > 0 || custTiers.length > 0) && <button type="button" onClick={() => { setCustTypes([]); setCustTiers([]); }} className="text-red-600 font-bold px-2">Reset</button>}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-bold text-slate-500 mr-1">Buyer Types:</span>
                {['individual', 'student', 'dentist', 'clinic', 'hospital', 'college'].map((t) => (
                  <button key={t} type="button" onClick={() => toggleArr(setCustTypes, t)} className={`px-2.5 py-1 rounded-full font-bold border capitalize ${custTypes.includes(t) ? 'bg-brand-800 text-white border-brand-800' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>{t}</button>
                ))}
                <span className="font-bold text-slate-500 ml-3 mr-1">Tier:</span>
                {['Standard', 'Mediverse Plus'].map((tr) => (
                  <button key={tr} type="button" onClick={() => toggleArr(setCustTiers, tr)} className={`px-2.5 py-1 rounded-full font-bold border ${custTiers.includes(tr) ? 'bg-amber-600 text-white border-amber-600' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>{tr}</button>
                ))}
              </div>
            </div>
            <div className="bg-white border rounded-2xl overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b text-slate-600 uppercase"><tr><th className="p-3">Buyer / Org</th><th className="p-3">Type / GSTIN</th><th className="p-3">Membership &amp; Coins</th><th className="p-3">Orders / Spend</th><th className="p-3">Net-15 Credit ₹</th><th className="p-3">Save</th></tr></thead>
                <tbody>
                  {customers.map((c) => (
                    <tr key={c.id} className="border-b">
                      <td className="p-3"><div className="font-bold">{c.clinic_or_org || c.name}</div><div className="text-slate-500">{c.name} · {c.phone} · {c.city}</div></td>
                      <td className="p-3"><div className="uppercase font-semibold">{c.customer_type}</div><div className="font-mono text-slate-500">{c.gstin || '-'}</div></td>
                      <td className="p-3 space-y-1">
                        <select value={c.membership_tier || 'Standard'} onChange={(e) => setCustomers(customers.map((x) => x.id === c.id ? { ...x, membership_tier: e.target.value } : x))} className="border rounded-lg px-2 py-1 bg-white font-semibold">
                          <option value="Standard">Standard</option>
                          <option value="Mediverse Plus">Mediverse Plus</option>
                        </select>
                        <div className="text-[11px] text-amber-700 font-bold">{c.reward_points || 0} Coins</div>
                      </td>
                      <td className="p-3 font-bold">{c.order_cnt} orders · {formatINR(c.lifetime_spend)}</td>
                      <td className="p-3"><input type="number" value={c.credit_limit} onChange={(e) => setCustomers(customers.map((x) => x.id === c.id ? { ...x, credit_limit: e.target.value } : x))} className="border rounded-xl px-3 py-1.5 w-28 font-mono" /></td>
                      <td className="p-3"><button type="button" onClick={async () => { await apiFetch(`/admin/customers/${c.id}`, { method: 'PUT', body: JSON.stringify(c) }); showToast('Customer updated!'); }} className="bg-brand-800 text-white px-3 py-1.5 rounded-xl font-bold">Update</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* STUDENT KITS & CLINIC BUNDLES */}
        {section === 'kits' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-extrabold text-slate-900">Student Kits, Individual Packs &amp; Clinic Bundles ({kits.length})</h1>
                <p className="text-xs text-slate-500">Create, edit SKU contents, adjust bundle discounts, and manage kit visibility across Storefront &amp; /student-kits.</p>
              </div>
              <button type="button" onClick={() => openKitModal(null)} className="bg-brand-800 hover:bg-brand-900 text-white px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5">
                <Plus className="w-4 h-4" /> Create New Kit / Bundle
              </button>
            </div>
            <div className="grid md:grid-cols-2 gap-4 text-xs">
              {kits.map((k) => (
                <div key={k.id} className="bg-white border rounded-2xl p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold uppercase text-tealx-700">{k.audience} · #{k.sort_order ?? k.id}</span>
                      <span className={`px-2.5 py-0.5 rounded-full font-bold ${k.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>{k.is_active ? 'Live' : 'Hidden'}</span>
                    </div>
                    <div className="text-base font-extrabold text-slate-900">{k.title}</div>
                    <div className="text-slate-600">{k.subtitle}</div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="bg-teal-50 text-teal-800 border border-teal-200 px-2.5 py-0.5 rounded-full font-bold">{k.badge_text}</span>
                      <span className="bg-amber-50 text-amber-900 border border-amber-200 px-2.5 py-0.5 rounded-full font-bold">Discount {Number(k.discount_pct)}%</span>
                      <span className="text-slate-500 font-semibold">{k.items?.length || 0} SKUs · Bundle: {formatINR(k.bundle_price)}</span>
                    </div>
                    <div className="bg-slate-50 rounded-xl p-2.5 space-y-1 max-h-28 overflow-y-auto">
                      {(k.items || []).length === 0 ? <span className="text-slate-400">No SKUs attached yet — click Edit Kit &amp; SKUs.</span> : k.items.map((it) => (
                        <div key={it.product_id} className="flex justify-between gap-2 text-[11px]">
                          <span className="truncate">{it.kit_qty} × {it.name} <span className="text-slate-400 font-mono">({it.sku})</span></span>
                          <span className="font-bold shrink-0">{formatINR(Number(it.selling_price) * it.kit_qty)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between border-t pt-3 gap-2">
                    <button type="button" onClick={() => openKitModal(k)} className="bg-brand-800 hover:bg-brand-900 text-white px-4 py-2 rounded-xl font-bold inline-flex items-center gap-1.5">
                      <Edit3 className="w-3.5 h-3.5" /> Edit Kit &amp; SKUs
                    </button>
                    <button type="button" onClick={async () => { await apiFetch(`/admin/kits/${k.id}`, { method: 'DELETE' }); showToast('Kit deleted'); await refreshHome(); loadSection('kits'); }} className="text-red-600 hover:bg-red-50 px-3 py-2 rounded-xl font-bold inline-flex items-center gap-1">
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* MERCHANDISING: FEATURED CATEGORIES & BRANDS */}
        {section === 'merchandising' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-2xl font-extrabold text-slate-900">Storefront Merchandising (Categories &amp; Brands)</h1>
              <div className="flex gap-2">
                <input value={merchQ} onChange={(e) => setMerchQ(e.target.value)} placeholder="Search category or brand..." className="bg-white border rounded-xl px-3 py-2 text-xs" />
                <button type="button" onClick={() => loadSection('merchandising')} className="bg-slate-900 text-white px-3.5 py-2 rounded-xl text-xs font-bold">Filter</button>
              </div>
            </div>
            <div className="grid lg:grid-cols-2 gap-6 text-xs">
              <div className="bg-white border rounded-2xl p-5 space-y-3">
                <div className="font-bold text-sm border-b pb-2">Categories (Homepage &amp; Mega-Menu Priority)</div>
                <form onSubmit={async (e) => { e.preventDefault(); await apiFetch('/admin/categories', { method: 'POST', body: JSON.stringify(newCat) }); setNewCat({ name: '', image_url: '', sort_order: 1 }); showToast('Category added!'); await refreshHome(); loadSection('merchandising'); }} className="flex flex-wrap gap-2 pb-2 border-b">
                  <input required placeholder="New Category Name *" value={newCat.name} onChange={(e) => setNewCat({ ...newCat, name: e.target.value })} className="flex-1 border rounded-xl px-3 py-2" />
                  <input placeholder="Image URL (optional)" value={newCat.image_url} onChange={(e) => setNewCat({ ...newCat, image_url: e.target.value })} className="flex-1 border rounded-xl px-3 py-2" />
                  <button type="submit" className="bg-brand-800 text-white px-3.5 py-2 rounded-xl font-bold">+ Add</button>
                </form>
                <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                  {merch.categories.map((c) => (
                    <div key={c.id} className="flex items-center justify-between gap-2 border-b pb-2">
                      <div className="min-w-0 flex-1">
                        <div className="font-bold truncate">{c.name} <span className="text-slate-400 font-normal">({c.sku_count} SKUs)</span></div>
                        <input value={c.image_url || ''} placeholder="Category image URL..." onChange={(e) => setMerch({ ...merch, categories: merch.categories.map((x) => x.id === c.id ? { ...x, image_url: e.target.value } : x) })} className="mt-1 w-full border rounded-lg px-2 py-1 text-[11px]" />
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button type="button" onClick={async () => { await apiFetch(`/admin/categories/${c.id}`, { method: 'PUT', body: JSON.stringify(c) }); showToast('Saved!'); await refreshHome(); }} className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-bold">Save</button>
                        <button type="button" onClick={async () => { await apiFetch(`/admin/categories/${c.id}/toggle`, { method: 'PUT' }); await refreshHome(); loadSection('merchandising'); }} className={`px-2.5 py-1 rounded-full font-bold ${c.is_featured ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>{c.is_featured ? 'Featured' : 'Standard'}</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="bg-white border rounded-2xl p-5 space-y-3">
                <div className="font-bold text-sm border-b pb-2">Top Brands (Homepage Brand Grid)</div>
                <form onSubmit={async (e) => { e.preventDefault(); await apiFetch('/admin/brands', { method: 'POST', body: JSON.stringify(newBrand) }); setNewBrand({ name: '', logo_url: '' }); showToast('Brand added!'); await refreshHome(); loadSection('merchandising'); }} className="flex flex-wrap gap-2 pb-2 border-b">
                  <input required placeholder="New Brand Name *" value={newBrand.name} onChange={(e) => setNewBrand({ ...newBrand, name: e.target.value })} className="flex-1 border rounded-xl px-3 py-2" />
                  <input placeholder="Logo URL (optional)" value={newBrand.logo_url} onChange={(e) => setNewBrand({ ...newBrand, logo_url: e.target.value })} className="flex-1 border rounded-xl px-3 py-2" />
                  <button type="submit" className="bg-brand-800 text-white px-3.5 py-2 rounded-xl font-bold">+ Add</button>
                </form>
                <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                  {merch.brands.map((b) => (
                    <div key={b.id} className="flex items-center justify-between gap-2 border-b pb-2">
                      <div className="min-w-0 flex-1">
                        <div className="font-bold truncate">{b.name} <span className="text-slate-400 font-normal">({b.sku_count} SKUs)</span></div>
                        <input value={b.logo_url || ''} placeholder="Brand logo URL..." onChange={(e) => setMerch({ ...merch, brands: merch.brands.map((x) => x.id === b.id ? { ...x, logo_url: e.target.value } : x) })} className="mt-1 w-full border rounded-lg px-2 py-1 text-[11px]" />
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button type="button" onClick={async () => { await apiFetch(`/admin/brands/${b.id}`, { method: 'PUT', body: JSON.stringify(b) }); showToast('Saved!'); await refreshHome(); }} className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-bold">Save</button>
                        <button type="button" onClick={async () => { await apiFetch(`/admin/brands/${b.id}/toggle`, { method: 'PUT' }); await refreshHome(); loadSection('merchandising'); }} className={`px-2.5 py-1 rounded-full font-bold ${b.is_featured ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>{b.is_featured ? 'Featured' : 'Standard'}</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* RFQ QUOTES & REVIEWS */}
        {section === 'quotes' && (
          <div className="space-y-6">
            <h1 className="text-2xl font-extrabold text-slate-900">Institutional RFQ Quotes &amp; Product Reviews</h1>
            <div className="bg-white border rounded-2xl overflow-x-auto">
              <div className="p-4 border-b font-bold text-sm">Equipment &amp; Batch Tender Quote Requests</div>
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b text-slate-600 uppercase"><tr><th className="p-3">Requester / Org</th><th className="p-3">Product / Qty</th><th className="p-3">Quoted ₹</th><th className="p-3">Status</th><th className="p-3">Action</th></tr></thead>
                <tbody>
                  {quotes.map((q) => (
                    <tr key={q.id} className="border-b">
                      <td className="p-3"><div className="font-bold">{q.requester_name} ({q.organization})</div><div className="text-slate-500">{q.phone} · {q.city}</div></td>
                      <td className="p-3"><div className="font-semibold">{q.product_name}</div><div className="text-slate-500">Qty: {q.qty_requested} · {q.notes}</div></td>
                      <td className="p-3"><input type="number" value={q.quoted_unit_price} onChange={(e) => setQuotes(quotes.map((x) => x.id === q.id ? { ...x, quoted_unit_price: e.target.value } : x))} className="border rounded-lg px-2 py-1 w-24" /></td>
                      <td className="p-3"><select value={q.status} onChange={(e) => setQuotes(quotes.map((x) => x.id === q.id ? { ...x, status: e.target.value } : x))} className="border rounded-lg px-2 py-1 bg-white">{['Open', 'Quoted', 'Negotiating', 'Won', 'Closed'].map((s) => <option key={s}>{s}</option>)}</select></td>
                      <td className="p-3"><button type="button" onClick={async () => { await apiFetch(`/admin/quotes/${q.id}`, { method: 'PUT', body: JSON.stringify(q) }); showToast('Quote updated'); }} className="bg-brand-800 text-white px-3 py-1.5 rounded-xl font-bold">Save</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="bg-white border rounded-2xl p-4 space-y-2 text-xs">
              <div className="font-bold text-sm">Dentist Reviews Moderation</div>
              {reviews.map((r) => (
                <div key={r.id} className="flex items-center justify-between border-b py-2 gap-3">
                  <div><strong>{r.reviewer_name}</strong> on <em>{r.product_name}</em> ({'★'.repeat(r.rating)}) — {r.comment}</div>
                  <button type="button" onClick={async () => { await apiFetch(`/admin/reviews/${r.id}/toggle`, { method: 'PUT' }); loadSection('quotes'); }} className={`px-3 py-1 rounded-full font-bold ${r.is_approved ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>{r.is_approved ? 'Approved' : 'Hidden'}</button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* RETURNS & HELP TICKETS */}
        {section === 'support' && (
          <div className="space-y-6">
            <h1 className="text-2xl font-extrabold text-slate-900">Customer Returns &amp; Help Desk Tickets</h1>
            <div className="bg-white border rounded-2xl p-5 space-y-3 text-xs">
              <div className="font-bold text-sm">Return &amp; Replacement Requests ({supportData.returns.length})</div>
              {supportData.returns.map((r) => (
                <div key={r.id} className="border-b pb-2.5 flex flex-wrap items-center justify-between gap-3">
                  <div><strong className="font-mono text-brand-800">{r.order_number}</strong> · {r.reason} ({r.resolution_type}) — {r.comments}</div>
                  <select value={r.status} onChange={async (e) => { await apiFetch(`/admin/returns/${r.id}`, { method: 'PUT', body: JSON.stringify({ status: e.target.value }) }); showToast('Return updated'); loadSection('support'); }} className="border rounded-lg px-2 py-1 bg-white font-semibold">
                    {['Requested', 'Approved', 'Picked Up', 'Refunded', 'Rejected'].map((s) => <option key={s}>{s}</option>)}
                  </select>
                </div>
              ))}
            </div>
            <div className="bg-white border rounded-2xl p-5 space-y-3 text-xs">
              <div className="font-bold text-sm">Customer Support Tickets ({supportData.tickets.length})</div>
              {supportData.tickets.map((t) => (
                <div key={t.id} className="border-b pb-3 space-y-2">
                  <div className="flex justify-between font-bold"><span><span className="font-mono text-brand-800">{t.ticket_no}</span> · {t.subject} {t.order_number ? `(${t.order_number})` : ''}</span><span className="text-tealx-700">{t.status}</span></div>
                  <div className="text-slate-600">{t.message}</div>
                  <div className="flex gap-2">
                    <input value={t.admin_reply || ''} onChange={(e) => setSupportData({ ...supportData, tickets: supportData.tickets.map((x) => x.id === t.id ? { ...x, admin_reply: e.target.value } : x) })} placeholder="Write reply to customer..." className="flex-1 border rounded-lg px-3 py-1.5" />
                    <button type="button" onClick={async () => { await apiFetch(`/admin/tickets/${t.id}`, { method: 'PUT', body: JSON.stringify({ status: 'Resolved', admin_reply: t.admin_reply || '' }) }); showToast('Ticket replied & resolved!'); loadSection('support'); }} className="bg-brand-800 text-white px-3 py-1.5 rounded-lg font-bold">Reply &amp; Resolve</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* STAFF RBAC (WITH EDIT/DEACTIVATE MODAL) */}
        {section === 'staff' && (
          <div className="space-y-6">
            <h1 className="text-2xl font-extrabold text-slate-900">Staff Accounts &amp; Role Permissions</h1>
            <form onSubmit={async (e) => { e.preventDefault(); await apiFetch('/admin/staff', { method: 'POST', body: JSON.stringify(newStaff) }); showToast('Staff created'); setNewStaff({ name: '', email: '', phone: '', password: '', role: 'sales_ops', permissions: ['dashboard', 'orders', 'leads'] }); loadSection('staff'); }} className="bg-white rounded-2xl border p-5 grid sm:grid-cols-3 gap-3 text-xs">
              <input required placeholder="Name *" value={newStaff.name} onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })} className="border rounded-xl px-3 py-2.5" />
              <input required type="email" placeholder="Email *" value={newStaff.email} onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })} className="border rounded-xl px-3 py-2.5" />
              <input required type="password" placeholder="Password *" value={newStaff.password} onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })} className="border rounded-xl px-3 py-2.5" />
              <input placeholder="Phone" value={newStaff.phone} onChange={(e) => setNewStaff({ ...newStaff, phone: e.target.value })} className="border rounded-xl px-3 py-2.5" />
              <select value={newStaff.role} onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value })} className="border rounded-xl px-3 py-2.5 bg-white font-semibold"><option value="sales_ops">Sales Ops</option><option value="category_manager">Category Manager</option><option value="billing_finance">Billing &amp; Finance</option><option value="warehouse_dispatch">Warehouse Dispatch</option><option value="super_admin">Super Admin</option></select>
              <button type="submit" className="bg-brand-800 text-white rounded-xl font-bold py-2.5">+ Add Staff</button>
              <div className="sm:col-span-3 flex flex-wrap gap-3">{ALL_PERMS.map((p) => (<label key={p} className="inline-flex items-center gap-1.5"><input type="checkbox" checked={newStaff.permissions.includes(p)} onChange={(e) => setNewStaff({ ...newStaff, permissions: e.target.checked ? [...newStaff.permissions, p] : newStaff.permissions.filter((x) => x !== p) })} /><span className="capitalize">{p}</span></label>))}</div>
            </form>
            <div className="bg-white rounded-2xl border overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b text-slate-600 uppercase"><tr><th className="p-3">Staff</th><th className="p-3">Role</th><th className="p-3">Permissions</th><th className="p-3">Status</th><th className="p-3 text-right">Manage</th></tr></thead>
                <tbody>
                  {staffList.map((s) => (
                    <tr key={s.id} className="border-b">
                      <td className="p-3"><div className="font-bold">{s.name}</div><div className="text-slate-500">{s.email} · {s.phone}</div></td>
                      <td className="p-3 font-semibold uppercase">{s.role}</td>
                      <td className="p-3 font-mono text-[11px]">{(s.permissions || []).join(', ')}</td>
                      <td className="p-3"><span className={`px-2 py-0.5 rounded-full font-bold ${s.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'}`}>{s.is_active ? 'Active' : 'Inactive'}</span></td>
                      <td className="p-3 text-right"><button type="button" onClick={() => setEditStaffModal({ ...s, password: '' })} className="text-brand-700 font-bold hover:underline">Edit / Reset</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* MARKETING & SUBSCRIBERS */}
        {section === 'marketing' && (
          <div className="space-y-6">
            <h1 className="text-2xl font-extrabold text-slate-900">Marketing Coupons &amp; Subscribers</h1>
            <form onSubmit={async (e) => { e.preventDefault(); await apiFetch('/admin/coupons', { method: 'POST', body: JSON.stringify(newCoupon) }); showToast('Coupon created'); loadSection('marketing'); }} className="bg-white rounded-2xl border p-5 grid sm:grid-cols-3 gap-3 text-xs">
              <input required placeholder="Code *" value={newCoupon.code} onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value })} className="border rounded-xl px-3 py-2.5 font-mono uppercase" />
              <input placeholder="Description" value={newCoupon.description} onChange={(e) => setNewCoupon({ ...newCoupon, description: e.target.value })} className="border rounded-xl px-3 py-2.5 sm:col-span-2" />
              <select value={newCoupon.discount_type} onChange={(e) => setNewCoupon({ ...newCoupon, discount_type: e.target.value })} className="border rounded-xl px-3 py-2.5 bg-white"><option value="percent">%</option><option value="flat">Flat ₹</option></select>
              <input required type="number" placeholder="Value" value={newCoupon.discount_value} onChange={(e) => setNewCoupon({ ...newCoupon, discount_value: e.target.value })} className="border rounded-xl px-3 py-2.5" />
              <input type="number" placeholder="Min ₹" value={newCoupon.min_order_amount} onChange={(e) => setNewCoupon({ ...newCoupon, min_order_amount: e.target.value })} className="border rounded-xl px-3 py-2.5" />
              <button type="submit" className="sm:col-span-3 bg-brand-800 text-white py-2.5 rounded-xl font-bold">+ Create Coupon</button>
            </form>
            <div className="grid sm:grid-cols-3 gap-4">{coupons.map((cp) => (
              <div key={cp.id} className="bg-white rounded-2xl border p-4 space-y-1.5 text-xs">
                <div className="flex justify-between items-center gap-2"><span className="font-mono font-black text-base text-brand-800">{cp.code}</span><div className="flex gap-1.5"><button type="button" onClick={async () => { await apiFetch(`/admin/coupons/${cp.id}/toggle`, { method: 'PUT' }); loadSection('marketing'); }} className={`px-2 py-0.5 rounded-full font-bold ${cp.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200'}`}>{cp.is_active ? 'Active' : 'Paused'}</button><button type="button" onClick={async () => { await apiFetch(`/admin/coupons/${cp.id}`, { method: 'DELETE' }); showToast('Coupon deleted'); loadSection('marketing'); }} className="text-red-600 px-1.5 font-bold">×</button></div></div>
                <div>{cp.description}</div>
              </div>
            ))}</div>
            <div className="bg-white rounded-2xl border p-4 text-xs space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-sm">Newsletter / WhatsApp Alert Subscribers ({subscribers.length})</div>
                <button type="button" onClick={() => downloadAuthCsv('/api/admin/export/subscribers', 'mediverse_subscribers.csv')} className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-xl font-bold inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> Export Subscribers CSV</button>
              </div>
              <div className="grid sm:grid-cols-3 gap-2">{subscribers.map((sb) => <div key={sb.id} className="bg-slate-50 border rounded-xl p-2 font-mono">{sb.contact} ({sb.channel})</div>)}</div>
            </div>
          </div>
        )}

        {/* ALL-INDIA CRM LEADS (9,386+) WITH SOCIAL LINKS */}
        {section === 'leads' && (
          <div className="space-y-4">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <h1 className="text-2xl font-extrabold text-slate-900">All-India Buyers CRM &amp; Socials ({leadTotal.toLocaleString()} Total)</h1>
              <div className="flex gap-2">
                <input value={leadQ} onChange={(e) => setLeadQ(e.target.value)} placeholder="Search city, clinic, college, phone..." className="bg-white border rounded-xl px-3 py-2 text-xs" />
                <button type="button" onClick={() => loadSection('leads')} className="bg-slate-900 text-white px-3.5 py-2 rounded-xl text-xs font-bold">Go</button>
              </div>
            </div>
            <div className="bg-white rounded-2xl border p-3.5 space-y-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-bold text-slate-500 mr-1">Segments:</span>
                {[['clinic', 'Clinics'], ['hospital', 'Hospitals'], ['college', 'Colleges'], ['inquiry', 'Storefront Inquiries']].map(([k, lbl]) => (
                  <button key={k} type="button" onClick={() => toggleArr(setLeadTypes, k)} className={`px-2.5 py-1 rounded-full font-bold border ${leadTypes.includes(k) ? 'bg-brand-800 text-white border-brand-800' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>{lbl}</button>
                ))}
                <span className="font-bold text-slate-500 ml-3 mr-1">Stages:</span>
                {['Prospected', 'Contacted', 'Quoted', 'Active Buyer', 'Closed'].map((s) => (
                  <button key={s} type="button" onClick={() => toggleArr(setLeadStages, s)} className={`px-2.5 py-1 rounded-full font-bold border ${leadStages.includes(s) ? 'bg-tealx-600 text-white border-tealx-600' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>{s}</button>
                ))}
                <button type="button" onClick={() => setLeadSocialOnly(!leadSocialOnly)} className={`px-2.5 py-1 rounded-full font-bold border ml-2 ${leadSocialOnly ? 'bg-amber-600 text-white border-amber-600' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>Has Web / Socials</button>
                {(leadTypes.length > 0 || leadStages.length > 0 || leadSocialOnly) && <button type="button" onClick={() => { setLeadTypes([]); setLeadStages([]); setLeadSocialOnly(false); }} className="text-red-600 font-bold ml-2">Reset</button>}
              </div>
            </div>
            <div className="bg-white rounded-2xl border overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b text-slate-600 uppercase"><tr><th className="p-3">Organization</th><th className="p-3">Segment &amp; Location</th><th className="p-3">Contact &amp; Social Channels</th><th className="p-3">Stage</th><th className="p-3 text-right">Actions</th></tr></thead>
                <tbody>
                  {leads.map((l) => (
                    <tr key={l.id} className="border-b">
                      <td className="p-3"><div className="font-bold">{l.name}</div><div className="text-slate-500 max-w-xs truncate">{l.notes}</div></td>
                      <td className="p-3"><span className="uppercase font-semibold text-brand-800">{l.source_type}</span><div className="text-slate-500">{l.city}, {l.state}</div></td>
                      <td className="p-3 space-y-1">
                        <div className="font-mono">{l.phone || '-'}</div>
                        <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                          {l.website_url && <a href={l.website_url} target="_blank" rel="noreferrer" className="bg-slate-100 text-slate-800 px-1.5 py-0.5 rounded hover:bg-slate-200">Web ↗</a>}
                          {l.instagram_url && <a href={l.instagram_url} target="_blank" rel="noreferrer" className="bg-pink-50 text-pink-700 px-1.5 py-0.5 rounded hover:bg-pink-100">IG ↗</a>}
                          {l.facebook_url && <a href={l.facebook_url} target="_blank" rel="noreferrer" className="bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded hover:bg-blue-100">FB ↗</a>}
                          {l.linkedin_url && <a href={l.linkedin_url} target="_blank" rel="noreferrer" className="bg-sky-50 text-sky-800 px-1.5 py-0.5 rounded hover:bg-sky-100">LI ↗</a>}
                          {l.youtube_url && <a href={l.youtube_url} target="_blank" rel="noreferrer" className="bg-red-50 text-red-700 px-1.5 py-0.5 rounded hover:bg-red-100">YT ↗</a>}
                          {!l.website_url && !l.instagram_url && !l.linkedin_url && (
                            <a href={`https://www.google.com/search?q=${encodeURIComponent(`${l.name} ${l.city} instagram linkedin`)}`} target="_blank" rel="noreferrer" className="text-slate-400 hover:text-brand-700 underline">Find Socials ↗</a>
                          )}
                        </div>
                      </td>
                      <td className="p-3"><select value={l.stage} onChange={async (e) => { await apiFetch(`/admin/leads/${l.id}/stage`, { method: 'PUT', body: JSON.stringify({ stage: e.target.value }) }); loadSection('leads'); }} className="border rounded-lg px-2 py-1 bg-white">{['Prospected', 'Contacted', 'Quoted', 'Active Buyer', 'Closed'].map((s) => <option key={s}>{s}</option>)}</select></td>
                      <td className="p-3 text-right space-x-2 whitespace-nowrap">
                        <button type="button" onClick={() => setLeadModal({ ...l })} className="text-brand-700 font-bold hover:underline">Edit Socials</button>
                        {l.phone && <a href={makeWhatsAppUrl(l.phone, `Hello ${l.name}, greetings from Mediverse Dental Supply.`)} target="_blank" rel="noreferrer" className="text-emerald-700 font-bold hover:underline">WA ↗</a>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* PAN-INDIA MANUFACTURERS (DIRECT & OEM) */}
        {section === 'manufacturers' && (
          <div className="space-y-4">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <div>
                <h1 className="text-2xl font-extrabold text-slate-900">Pan-India Dental &amp; Medical Manufacturers ({manufacturers.length})</h1>
                <p className="text-xs text-slate-500">Direct Indian manufacturers, private-label OEM plants, equipment makers &amp; global India subsidiaries.</p>
              </div>
              <button type="button" onClick={() => setMfgOemOnly(!mfgOemOnly)} className={`px-3.5 py-2 rounded-xl text-xs font-bold border ${mfgOemOnly ? 'bg-amber-600 text-white border-amber-600' : 'bg-white border-slate-200 text-slate-700'}`}>OEM / Private Label Ready Only</button>
            </div>
            <form onSubmit={async (e) => { e.preventDefault(); await apiFetch('/admin/manufacturers', { method: 'POST', body: JSON.stringify(newMfg) }); showToast('Manufacturer added!'); setNewMfg({ name: '', city: '', state: 'Delhi', manufacturer_type: 'Indian Manufacturer', product_lines: '', certifications: 'ISO 13485, CDSCO', oem_available: 1, moq_note: '', phone: '', email: '', website_url: '', instagram_url: '', linkedin_url: '' }); loadSection('manufacturers'); }} className="bg-white border rounded-2xl p-4 grid sm:grid-cols-4 gap-2.5 text-xs">
              <input required placeholder="Manufacturer Name *" value={newMfg.name} onChange={(e) => setNewMfg({ ...newMfg, name: e.target.value })} className="border rounded-xl px-3 py-2 sm:col-span-2" />
              <input placeholder="City" value={newMfg.city} onChange={(e) => setNewMfg({ ...newMfg, city: e.target.value })} className="border rounded-xl px-3 py-2" />
              <input placeholder="State" value={newMfg.state} onChange={(e) => setNewMfg({ ...newMfg, state: e.target.value })} className="border rounded-xl px-3 py-2" />
              <select value={newMfg.manufacturer_type} onChange={(e) => setNewMfg({ ...newMfg, manufacturer_type: e.target.value })} className="border rounded-xl px-3 py-2 bg-white font-semibold"><option>Indian Manufacturer</option><option>OEM &amp; Private Label</option><option>Equipment Manufacturer</option><option>Global Subsidiary</option></select>
              <input placeholder="Product Lines (Composites, Burs, Chairs...)" value={newMfg.product_lines} onChange={(e) => setNewMfg({ ...newMfg, product_lines: e.target.value })} className="border rounded-xl px-3 py-2 sm:col-span-2" />
              <input placeholder="Website URL" value={newMfg.website_url} onChange={(e) => setNewMfg({ ...newMfg, website_url: e.target.value })} className="border rounded-xl px-3 py-2" />
              <input placeholder="Phone" value={newMfg.phone} onChange={(e) => setNewMfg({ ...newMfg, phone: e.target.value })} className="border rounded-xl px-3 py-2" />
              <input placeholder="MOQ / OEM Note" value={newMfg.moq_note} onChange={(e) => setNewMfg({ ...newMfg, moq_note: e.target.value })} className="border rounded-xl px-3 py-2" />
              <input placeholder="Certifications (ISO 13485, CE)" value={newMfg.certifications} onChange={(e) => setNewMfg({ ...newMfg, certifications: e.target.value })} className="border rounded-xl px-3 py-2" />
              <button type="submit" className="bg-brand-800 text-white rounded-xl font-bold py-2">+ Add Manufacturer</button>
            </form>
            <div className="bg-white border rounded-2xl p-4 space-y-2.5 text-xs">
              <div className="flex flex-wrap gap-2">
                <input value={mfgQ} onChange={(e) => setMfgQ(e.target.value)} placeholder="Search manufacturer, product line, certification..." className="flex-1 min-w-[200px] border rounded-xl px-3 py-2" />
                <button type="button" onClick={() => loadSection('manufacturers')} className="bg-slate-900 text-white px-4 py-2 rounded-xl font-bold">Filter</button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-bold text-slate-500 mr-1">Type:</span>
                {['Indian Manufacturer', 'OEM & Private Label', 'Equipment Manufacturer', 'Global Subsidiary'].map((t) => (
                  <button key={t} type="button" onClick={() => toggleArr(setMfgTypes, t)} className={`px-2.5 py-1 rounded-full font-bold border ${mfgTypes.includes(t) ? 'bg-tealx-600 text-white border-tealx-600' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>{t}</button>
                ))}
                <span className="font-bold text-slate-500 ml-2 mr-1">States:</span>
                {mfgStatesList.map((s) => (
                  <button key={s.state} type="button" onClick={() => toggleArr(setMfgStates, s.state)} className={`px-2.5 py-1 rounded-full font-bold border ${mfgStates.includes(s.state) ? 'bg-brand-800 text-white border-brand-800' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>{s.state} ({s.cnt})</button>
                ))}
              </div>
            </div>
            <div className="grid md:grid-cols-2 gap-4 text-xs">
              {manufacturers.map((m) => (
                <div key={m.id} className="bg-white border rounded-2xl p-4 space-y-2">
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <div className="font-extrabold text-sm text-slate-900">{m.name}</div>
                      <div className="text-slate-500">{m.city}, {m.state} · <span className="text-brand-800 font-semibold">{m.manufacturer_type}</span></div>
                    </div>
                    {m.oem_available === 1 && <span className="bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full font-bold text-[10px] shrink-0">OEM Ready</span>}
                  </div>
                  <div className="text-slate-700"><strong>Lines:</strong> {m.product_lines}</div>
                  <div className="flex flex-wrap gap-2 text-[11px] text-slate-500"><span><strong>Certs:</strong> {m.certifications}</span>{m.moq_note && <span>· <strong>MOQ:</strong> {m.moq_note}</span>}</div>
                  {m.notes && <div className="text-slate-500">{m.notes}</div>}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t">
                    <div className="flex flex-wrap gap-2 font-bold text-[11px]">
                      {m.website_url && <a href={m.website_url} target="_blank" rel="noreferrer" className="text-brand-700 hover:underline inline-flex items-center gap-0.5"><Globe className="w-3 h-3" /> Web</a>}
                      {m.instagram_url && <a href={m.instagram_url} target="_blank" rel="noreferrer" className="text-pink-700 hover:underline">IG</a>}
                      {m.linkedin_url && <a href={m.linkedin_url} target="_blank" rel="noreferrer" className="text-sky-800 hover:underline">LI</a>}
                      {m.youtube_url && <a href={m.youtube_url} target="_blank" rel="noreferrer" className="text-red-700 hover:underline">YT</a>}
                    </div>
                    <div className="flex items-center gap-3">
                      {m.phone && <a href={makeWhatsAppUrl(m.phone, `Hello ${m.name}, Mediverse procurement & OEM inquiry.`)} target="_blank" rel="noreferrer" className="text-emerald-700 font-bold">WA RFQ ↗</a>}
                      <button type="button" onClick={async () => { await apiFetch(`/admin/manufacturers/${m.id}`, { method: 'DELETE' }); loadSection('manufacturers'); }} className="text-red-500 font-bold">Delete</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* COMPETITORS INTELLIGENCE */}
        {section === 'competitors' && (
          <div className="space-y-4">
            <h1 className="text-2xl font-extrabold text-slate-900">Medical &amp; Dental E-Commerce Competitors ({competitors.length})</h1>
            <form onSubmit={async (e) => { e.preventDefault(); await apiFetch('/admin/competitors', { method: 'POST', body: JSON.stringify(newComp) }); showToast('Competitor tracked!'); setNewComp({ name: '', segment: 'Full-Line Marketplace', website_url: '', headquarters: '', key_categories: '', private_labels: '', pricing_notes: '', strengths: '', gaps_opportunity: '', instagram_url: '', facebook_url: '', linkedin_url: '', youtube_url: '' }); loadSection('competitors'); }} className="bg-white border rounded-2xl p-4 grid sm:grid-cols-4 gap-2.5 text-xs">
              <input required placeholder="Competitor Name *" value={newComp.name} onChange={(e) => setNewComp({ ...newComp, name: e.target.value })} className="border rounded-xl px-3 py-2" />
              <select value={newComp.segment} onChange={(e) => setNewComp({ ...newComp, segment: e.target.value })} className="border rounded-xl px-3 py-2 bg-white font-semibold"><option>Full-Line Marketplace</option><option>Consumables &amp; Endo</option><option>Instruments &amp; Ortho</option><option>Dental &amp; Medical Equipment</option><option>Hospital &amp; Lab Supply</option></select>
              <input placeholder="Website URL" value={newComp.website_url} onChange={(e) => setNewComp({ ...newComp, website_url: e.target.value })} className="border rounded-xl px-3 py-2" />
              <input placeholder="HQ City" value={newComp.headquarters} onChange={(e) => setNewComp({ ...newComp, headquarters: e.target.value })} className="border rounded-xl px-3 py-2" />
              <input placeholder="Key Categories Sold" value={newComp.key_categories} onChange={(e) => setNewComp({ ...newComp, key_categories: e.target.value })} className="border rounded-xl px-3 py-2 sm:col-span-2" />
              <input placeholder="Private Labels / OEM Lines" value={newComp.private_labels} onChange={(e) => setNewComp({ ...newComp, private_labels: e.target.value })} className="border rounded-xl px-3 py-2" />
              <button type="submit" className="bg-brand-800 text-white rounded-xl font-bold py-2">+ Track Competitor</button>
            </form>
            <div className="bg-white border rounded-2xl p-3.5 space-y-2 text-xs">
              <div className="flex flex-wrap gap-2">
                <input value={compQ} onChange={(e) => setCompQ(e.target.value)} placeholder="Search competitor, private label, category..." className="flex-1 min-w-[200px] border rounded-xl px-3 py-2" />
                <button type="button" onClick={() => loadSection('competitors')} className="bg-slate-900 text-white px-4 py-2 rounded-xl font-bold">Filter</button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['Full-Line Marketplace', 'Consumables & Endo', 'Instruments & Ortho', 'Dental & Medical Equipment', 'Hospital & Lab Supply'].map((seg) => (
                  <button key={seg} type="button" onClick={() => toggleArr(setCompSegs, seg)} className={`px-2.5 py-1 rounded-full font-bold border ${compSegs.includes(seg) ? 'bg-brand-800 text-white border-brand-800' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>{seg}</button>
                ))}
              </div>
            </div>
            <div className="grid md:grid-cols-2 gap-4 text-xs">
              {competitors.map((cp) => (
                <div key={cp.id} className="bg-white border rounded-2xl p-5 space-y-2">
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <div className="font-extrabold text-sm text-slate-900">{cp.name}</div>
                      <div className="text-slate-500">{cp.headquarters} · <span className="text-brand-800 font-bold">{cp.segment}</span></div>
                    </div>
                    {cp.website_url && <a href={cp.website_url} target="_blank" rel="noreferrer" className="bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded-lg font-bold text-slate-800 shrink-0">Visit Site ↗</a>}
                  </div>
                  <div><strong>Categories:</strong> {cp.key_categories}</div>
                  {cp.private_labels && <div><strong>Private Labels:</strong> <span className="text-amber-800 font-semibold">{cp.private_labels}</span></div>}
                  {cp.pricing_notes && <div className="text-slate-600"><strong>Pricing:</strong> {cp.pricing_notes}</div>}
                  {cp.strengths && <div className="text-emerald-800"><strong>Strengths:</strong> {cp.strengths}</div>}
                  {cp.gaps_opportunity && <div className="text-brand-800"><strong>Mediverse Edge:</strong> {cp.gaps_opportunity}</div>}
                  <div className="flex justify-between items-center pt-2 border-t text-[11px]">
                    <div className="flex gap-2 font-bold">
                      {cp.instagram_url && <a href={cp.instagram_url} target="_blank" rel="noreferrer" className="text-pink-700 hover:underline">IG</a>}
                      {cp.facebook_url && <a href={cp.facebook_url} target="_blank" rel="noreferrer" className="text-blue-700 hover:underline">FB</a>}
                      {cp.linkedin_url && <a href={cp.linkedin_url} target="_blank" rel="noreferrer" className="text-sky-800 hover:underline">LI</a>}
                      {cp.youtube_url && <a href={cp.youtube_url} target="_blank" rel="noreferrer" className="text-red-700 hover:underline">YT</a>}
                    </div>
                    <button type="button" onClick={async () => { await apiFetch(`/admin/competitors/${cp.id}`, { method: 'DELETE' }); loadSection('competitors'); }} className="text-red-500 font-bold">Remove</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* PARTNER ADS MANAGER (GLOBAL + PER-SPOT + PER-AD CONTROLS) */}
        {section === 'ads' && (
          <div className="space-y-6">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <div>
                <h1 className="text-2xl font-extrabold text-slate-900">Partner Ads &amp; Visibility Control ({ads.length})</h1>
                <p className="text-xs text-slate-500">Manage partner spotlights &amp; carousels with instant master, per-page spot, and per-ad kill switches.</p>
              </div>
              <button type="button" onClick={() => setAdModal({ partner_name: '', spot: 'home_above_specialty', title: '', subtitle: '', badge_text: 'Partner Spotlight', image_url: '', cta_label: 'Explore Offer', target_url: '/shop', sort_order: 1, is_active: 1 })} className="bg-brand-800 text-white px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5">
                <Plus className="w-4 h-4" /> Create Partner Ad
              </button>
            </div>

            {/* Global Master Switch + Per-Spot Toggles */}
            <div className="bg-white border rounded-2xl p-5 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
                <div>
                  <div className="font-extrabold text-sm text-slate-900">Master Website Ads Switch</div>
                  <div className="text-slate-500">Turn OFF to immediately hide all partner ads across the entire website.</div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const next = { ...adsConfig, enabled: adsConfig.enabled === false };
                    setAdsConfig(next);
                    await apiFetch('/admin/ads-config', { method: 'PUT', body: JSON.stringify(next) });
                    await refreshHome();
                    showToast(next.enabled ? 'Website Partner Ads ENABLED' : 'ALL Website Partner Ads STOPPED');
                  }}
                  className={`px-4 py-2 rounded-xl font-extrabold text-xs ${adsConfig.enabled !== false ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'}`}
                >
                  {adsConfig.enabled !== false ? 'ADS ON (Site-Wide Live)' : 'ADS OFF (All Stopped)'}
                </button>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                {[
                  ['home_above_specialty', 'Homepage (Above Specialty)'],
                  ['product_below_image', 'Product Page (Below Image)'],
                  ['cart_below_items', 'Cart Page (Bottom)'],
                  ['orders_tracking', 'Orders & Tracking Pages'],
                  ['account_profile', 'Account Profile Pages'],
                ].map(([spotKey, spotLabel]) => {
                  const isOn = adsConfig.spots?.[spotKey] !== false;
                  return (
                    <button
                      key={spotKey}
                      type="button"
                      onClick={async () => {
                        const next = { ...adsConfig, spots: { ...(adsConfig.spots || {}), [spotKey]: !isOn } };
                        setAdsConfig(next);
                        await apiFetch('/admin/ads-config', { method: 'PUT', body: JSON.stringify(next) });
                        await refreshHome();
                        showToast(`${spotLabel}: ${!isOn ? 'Visible' : 'Hidden'}`);
                      }}
                      className={`p-3 rounded-xl border text-left transition ${isOn ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-slate-100 border-slate-200 text-slate-500'}`}
                    >
                      <div className="font-bold">{spotLabel}</div>
                      <div className="text-[11px] mt-0.5 font-extrabold">{isOn ? 'Spot Visible ✓' : 'Spot Paused'}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4 text-xs">
              {ads.map((a) => (
                <div key={a.id} className="bg-white border rounded-2xl p-4 space-y-2.5">
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase bg-brand-50 text-brand-800 px-2 py-0.5 rounded-full">{a.spot.replace(/_/g, ' ')}</span>
                      <div className="font-extrabold text-sm text-slate-900 mt-1">{a.partner_name} — {a.title}</div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => { await apiFetch(`/admin/ads/${a.id}/toggle`, { method: 'PUT' }); await refreshHome(); loadSection('ads'); }}
                      className={`px-2.5 py-1 rounded-full font-bold shrink-0 ${a.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}
                    >
                      {a.is_active ? 'Active' : 'Paused'}
                    </button>
                  </div>
                  <div className="text-slate-600">{a.subtitle}</div>
                  <div className="flex flex-wrap justify-between items-center gap-2 pt-2 border-t text-[11px] text-slate-500">
                    <span>Priority #{a.sort_order} · {a.impressions} views · {a.clicks} clicks</span>
                    <div className="space-x-3">
                      <button type="button" onClick={() => setAdModal({ ...a })} className="text-brand-700 font-bold">Edit</button>
                      <button type="button" onClick={async () => { await apiFetch(`/admin/ads/${a.id}`, { method: 'DELETE' }); await refreshHome(); loadSection('ads'); }} className="text-red-600 font-bold">Delete</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* DYNAMIC SETTINGS */}
        {section === 'settings' && settings && (
          <div className="space-y-6 max-w-4xl">
            <h1 className="text-2xl font-extrabold text-slate-900">Dynamic CMS, Kits Page, Membership, FAQs, SEO &amp; GEO</h1>
            {['site_config', 'hero_banner', 'kits_page', 'membership_config', 'payment_config', 'seo_geo', 'marketing'].map((groupKey) => (
              <div key={groupKey} className="bg-white rounded-2xl border p-6 space-y-3">
                <div className="flex justify-between items-center border-b pb-2">
                  <h2 className="font-extrabold text-sm uppercase tracking-wider text-brand-900">{groupKey.replace(/_/g, ' ')}</h2>
                  <button type="button" onClick={async () => { await apiFetch(`/admin/settings/${groupKey}`, { method: 'PUT', body: JSON.stringify(settings[groupKey]) }); await refreshHome(); showToast(`Published ${groupKey} live!`); }} className="bg-brand-800 text-white px-4 py-1.5 rounded-xl text-xs font-bold">Save &amp; Publish</button>
                </div>
                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  {Object.entries(settings[groupKey] || {}).map(([field, val]) => (
                    <div key={field} className={String(val).length > 60 ? 'sm:col-span-2' : ''}>
                      <label className="block font-bold text-slate-600 mb-1 capitalize">{field.replace(/_/g, ' ')}</label>
                      {typeof val === 'boolean' ? (
                        <input type="checkbox" checked={val} onChange={(e) => setSettings({ ...settings, [groupKey]: { ...settings[groupKey], [field]: e.target.checked } })} />
                      ) : (
                        <input value={val} onChange={(e) => setSettings({ ...settings, [groupKey]: { ...settings[groupKey], [field]: e.target.value } })} className="w-full border rounded-xl px-3 py-2" />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}

            {/* Homepage FAQs Dynamic Manager */}
            <div className="bg-white rounded-2xl border p-6 space-y-4">
              <div className="flex justify-between items-center border-b pb-2">
                <h2 className="font-extrabold text-sm uppercase tracking-wider text-brand-900">Homepage FAQs (SEO Schema + Storefront)</h2>
                <button type="button" onClick={async () => { await apiFetch('/admin/settings/home_faqs', { method: 'PUT', body: JSON.stringify(settings.home_faqs || { heading: '', items: [] }) }); await refreshHome(); showToast('Published Homepage FAQs live!'); }} className="bg-brand-800 text-white px-4 py-1.5 rounded-xl text-xs font-bold">Save &amp; Publish FAQs</button>
              </div>
              <div className="text-xs space-y-3">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">FAQ Section Heading</label>
                  <input value={settings.home_faqs?.heading || ''} onChange={(e) => setSettings({ ...settings, home_faqs: { ...(settings.home_faqs || { items: [] }), heading: e.target.value } })} className="w-full border rounded-xl px-3 py-2" />
                </div>
                {(settings.home_faqs?.items || []).map((faq, idx) => (
                  <div key={idx} className="bg-slate-50 border rounded-xl p-3 space-y-2">
                    <div className="flex justify-between items-center gap-2">
                      <span className="font-bold text-brand-800">FAQ #{idx + 1}</span>
                      <button type="button" onClick={() => setSettings({ ...settings, home_faqs: { ...settings.home_faqs, items: settings.home_faqs.items.filter((_, i) => i !== idx) } })} className="text-red-600 font-bold">Remove</button>
                    </div>
                    <input placeholder="Question" value={faq.q} onChange={(e) => setSettings({ ...settings, home_faqs: { ...settings.home_faqs, items: settings.home_faqs.items.map((x, i) => i === idx ? { ...x, q: e.target.value } : x) } })} className="w-full border rounded-lg px-3 py-1.5 font-semibold bg-white" />
                    <textarea rows={2} placeholder="Answer" value={faq.a} onChange={(e) => setSettings({ ...settings, home_faqs: { ...settings.home_faqs, items: settings.home_faqs.items.map((x, i) => i === idx ? { ...x, a: e.target.value } : x) } })} className="w-full border rounded-lg px-3 py-1.5 bg-white" />
                  </div>
                ))}
                <button type="button" onClick={() => setSettings({ ...settings, home_faqs: { ...(settings.home_faqs || { heading: '' }), items: [...(settings.home_faqs?.items || []), { q: '', a: '' }] } })} className="px-3.5 py-2 rounded-xl border border-brand-200 bg-brand-50 text-brand-800 font-bold">+ Add FAQ Item</button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* POS Manual Order Modal */}
      {posModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={createPosOrder} className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-3 text-xs">
            <div className="flex justify-between items-center"><h2 className="text-base font-extrabold">Create Phone / WhatsApp B2B Order</h2><button type="button" onClick={() => setPosModal(false)}><X className="w-5 h-5" /></button></div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              <input required placeholder="Buyer Name *" value={posForm.customer_name} onChange={(e) => setPosForm({ ...posForm, customer_name: e.target.value })} className="border rounded-xl px-3 py-2.5" />
              <input placeholder="Clinic / Hospital Name" value={posForm.clinic_name} onChange={(e) => setPosForm({ ...posForm, clinic_name: e.target.value })} className="border rounded-xl px-3 py-2.5" />
              <input required placeholder="Phone *" value={posForm.phone} onChange={(e) => setPosForm({ ...posForm, phone: e.target.value })} className="border rounded-xl px-3 py-2.5" />
              <input placeholder="Buyer GSTIN" value={posForm.gstin} onChange={(e) => setPosForm({ ...posForm, gstin: e.target.value })} className="border rounded-xl px-3 py-2.5 font-mono uppercase" />
              <input required placeholder="SKU or Product ID *" value={posForm.sku_or_id} onChange={(e) => setPosForm({ ...posForm, sku_or_id: e.target.value })} className="border rounded-xl px-3 py-2.5 font-mono" />
              <input required type="number" min={1} placeholder="Qty *" value={posForm.qty} onChange={(e) => setPosForm({ ...posForm, qty: e.target.value })} className="border rounded-xl px-3 py-2.5" />
              <input placeholder="City" value={posForm.city} onChange={(e) => setPosForm({ ...posForm, city: e.target.value })} className="border rounded-xl px-3 py-2.5" />
              <input placeholder="State" value={posForm.state} onChange={(e) => setPosForm({ ...posForm, state: e.target.value })} className="border rounded-xl px-3 py-2.5" />
            </div>
            <button type="submit" className="w-full py-3 rounded-xl bg-brand-800 text-white font-bold">Generate Order, GST Invoice &amp; Dispatch</button>
          </form>
        </div>
      )}

      {/* Product Edit Modal */}
      {prodModal && (() => {
        const tiers = parseJsonSafe(prodModal.tier_prices_json, []);
        const updateTiers = (next) => setProdModal({ ...prodModal, tier_prices_json: JSON.stringify(next) });
        return (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <form onSubmit={saveProduct} className="bg-white rounded-3xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto text-xs">
              <div className="flex justify-between items-center border-b pb-3"><h2 className="text-lg font-extrabold">{prodModal.product_id ? 'Edit Product & Bulk Slabs' : 'Add New Product'}</h2><button type="button" onClick={() => setProdModal(null)}><X className="w-5 h-5" /></button></div>
              <div className="grid sm:grid-cols-2 gap-3">
                <input required placeholder="SKU *" value={prodModal.sku} onChange={(e) => setProdModal({ ...prodModal, sku: e.target.value })} className="border rounded-xl px-3 py-2 font-mono" />
                <input placeholder="Brand" value={prodModal.brand_name} onChange={(e) => setProdModal({ ...prodModal, brand_name: e.target.value })} className="border rounded-xl px-3 py-2" />
                <input required placeholder="Product Name *" value={prodModal.name} onChange={(e) => setProdModal({ ...prodModal, name: e.target.value })} className="border rounded-xl px-3 py-2 sm:col-span-2 font-bold" />
                <input placeholder="Category L1" value={prodModal.l1_category} onChange={(e) => setProdModal({ ...prodModal, l1_category: e.target.value })} className="border rounded-xl px-3 py-2" />
                <input placeholder="Clinical Specialty (e.g. Endodontics)" value={prodModal.clinical_activity || ''} onChange={(e) => setProdModal({ ...prodModal, clinical_activity: e.target.value })} className="border rounded-xl px-3 py-2" />
                <input type="number" placeholder="MRP ₹" value={prodModal.mrp} onChange={(e) => setProdModal({ ...prodModal, mrp: e.target.value })} className="border rounded-xl px-3 py-2" />
                <input type="number" required placeholder="Selling Price ₹ *" value={prodModal.selling_price} onChange={(e) => setProdModal({ ...prodModal, selling_price: e.target.value })} className="border rounded-xl px-3 py-2" />
                <input type="number" placeholder="GST %" value={prodModal.gst_pct} onChange={(e) => setProdModal({ ...prodModal, gst_pct: e.target.value })} className="border rounded-xl px-3 py-2" />
                <input type="number" placeholder="Stock Qty" value={prodModal.stock_qty} onChange={(e) => setProdModal({ ...prodModal, stock_qty: e.target.value })} className="border rounded-xl px-3 py-2" />
                <div className="sm:col-span-2 flex items-center gap-2">
                  <input placeholder="Product Image URL" value={prodModal.image_url || ''} onChange={(e) => setProdModal({ ...prodModal, image_url: e.target.value })} className="flex-1 border rounded-xl px-3 py-2" />
                  {prodModal.image_url && <img src={prodModal.image_url} alt="" className="w-10 h-10 object-contain border rounded-lg bg-slate-50 p-0.5 shrink-0" />}
                </div>
                <textarea rows={2} placeholder="Short clinical description" value={prodModal.short_description || ''} onChange={(e) => setProdModal({ ...prodModal, short_description: e.target.value })} className="border rounded-xl px-3 py-2 sm:col-span-2" />
                <input placeholder="SEO Meta Title" value={prodModal.meta_title || ''} onChange={(e) => setProdModal({ ...prodModal, meta_title: e.target.value })} className="border rounded-xl px-3 py-2 sm:col-span-2" />
                <input placeholder="SEO Meta Description" value={prodModal.meta_description || ''} onChange={(e) => setProdModal({ ...prodModal, meta_description: e.target.value })} className="border rounded-xl px-3 py-2 sm:col-span-2" />
                <div className="sm:col-span-2 flex flex-wrap gap-4">
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={Boolean(prodModal.is_in_stock)} onChange={(e) => setProdModal({ ...prodModal, is_in_stock: e.target.checked ? 1 : 0 })} /> In Stock</label>
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={Boolean(prodModal.is_anchor)} onChange={(e) => setProdModal({ ...prodModal, is_anchor: e.target.checked ? 1 : 0 })} /> Anchor 1,500</label>
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={Boolean(prodModal.is_oem_target)} onChange={(e) => setProdModal({ ...prodModal, is_oem_target: e.target.checked ? 1 : 0 })} /> OEM Top 100</label>
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={prodModal.is_active !== 0} onChange={(e) => setProdModal({ ...prodModal, is_active: e.target.checked ? 1 : 0 })} /> Active Listing</label>
                </div>
              </div>

              <div className="border-t pt-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">Wholesale Bulk Tier Slabs ({Array.isArray(tiers) ? tiers.length : 0})</span>
                  <button type="button" onClick={() => updateTiers([...(Array.isArray(tiers) ? tiers : []), { qty: 5, price: Math.max(1, Math.round(Number(prodModal.selling_price || 100) * 0.9)) }])} className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 font-bold">+ Add Bulk Slab</button>
                </div>
                {Array.isArray(tiers) && tiers.map((t, idx) => (
                  <div key={idx} className="flex items-center gap-2 bg-slate-50 border rounded-xl p-2">
                    <span className="text-slate-500">Min Qty:</span>
                    <input type="number" min={2} value={t.qty || t.min_qty || 2} onChange={(e) => updateTiers(tiers.map((x, i) => i === idx ? { qty: Number(e.target.value), price: Number(x.price || x.tier_price || 0) } : x))} className="w-20 border rounded-lg px-2 py-1 bg-white font-bold" />
                    <span className="text-slate-500">Unit ₹:</span>
                    <input type="number" min={1} value={t.price || t.tier_price || 0} onChange={(e) => updateTiers(tiers.map((x, i) => i === idx ? { qty: Number(x.qty || x.min_qty || 2), price: Number(e.target.value) } : x))} className="w-24 border rounded-lg px-2 py-1 bg-white font-bold" />
                    <button type="button" onClick={() => updateTiers(tiers.filter((_, i) => i !== idx))} className="ml-auto text-red-600 font-bold px-2">Remove</button>
                  </div>
                ))}
              </div>
              <button type="submit" className="w-full py-3 rounded-xl bg-brand-800 hover:bg-brand-900 text-white font-bold">Save Product</button>
            </form>
          </div>
        );
      })()}

      {/* Staff Edit / Reset Password Modal */}
      {editStaffModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={saveEditedStaff} className="bg-white rounded-3xl max-w-md w-full p-6 space-y-3 text-xs">
            <div className="flex justify-between items-center"><h2 className="text-base font-extrabold">Edit Staff: {editStaffModal.email}</h2><button type="button" onClick={() => setEditStaffModal(null)}><X className="w-5 h-5" /></button></div>
            <input required value={editStaffModal.name} onChange={(e) => setEditStaffModal({ ...editStaffModal, name: e.target.value })} className="w-full border rounded-xl px-3 py-2" />
            <input value={editStaffModal.phone} onChange={(e) => setEditStaffModal({ ...editStaffModal, phone: e.target.value })} placeholder="Phone" className="w-full border rounded-xl px-3 py-2" />
            <select value={editStaffModal.role} onChange={(e) => setEditStaffModal({ ...editStaffModal, role: e.target.value })} className="w-full border rounded-xl px-3 py-2 bg-white font-semibold"><option value="sales_ops">Sales Ops</option><option value="category_manager">Category Manager</option><option value="billing_finance">Billing &amp; Finance</option><option value="warehouse_dispatch">Warehouse Dispatch</option><option value="super_admin">Super Admin</option></select>
            <input type="password" value={editStaffModal.password} onChange={(e) => setEditStaffModal({ ...editStaffModal, password: e.target.value })} placeholder="New Password (leave blank to keep current)" className="w-full border rounded-xl px-3 py-2" />
            <div className="flex flex-wrap gap-2.5">{ALL_PERMS.map((p) => (<label key={p} className="inline-flex items-center gap-1"><input type="checkbox" checked={(editStaffModal.permissions || []).includes(p)} onChange={(e) => setEditStaffModal({ ...editStaffModal, permissions: e.target.checked ? [...(editStaffModal.permissions || []), p] : editStaffModal.permissions.filter((x) => x !== p) })} /><span className="capitalize">{p}</span></label>))}</div>
            <label className="flex items-center gap-2 font-bold"><input type="checkbox" checked={Boolean(editStaffModal.is_active)} onChange={(e) => setEditStaffModal({ ...editStaffModal, is_active: e.target.checked ? 1 : 0 })} /> Account Active</label>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-brand-800 text-white font-bold">Save Staff Changes</button>
          </form>
        </div>
      )}

      <InvoiceModal data={invModal} onClose={() => setInvModal(null)} />

      {/* Edit CRM Lead Contact & Social Media Links Modal */}
      {leadModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiFetch(`/admin/leads/${leadModal.id}`, { method: 'PUT', body: JSON.stringify(leadModal) });
              showToast('Updated organization contact & social links!');
              setLeadModal(null);
              loadSection('leads');
            }}
            className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-3 text-xs"
          >
            <div className="flex justify-between items-center border-b pb-2">
              <h2 className="text-base font-extrabold truncate">{leadModal.name}</h2>
              <button type="button" onClick={() => setLeadModal(null)}><X className="w-5 h-5" /></button>
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              <input placeholder="Phone" value={leadModal.phone || ''} onChange={(e) => setLeadModal({ ...leadModal, phone: e.target.value })} className="border rounded-xl px-3 py-2" />
              <input placeholder="Email" value={leadModal.email || ''} onChange={(e) => setLeadModal({ ...leadModal, email: e.target.value })} className="border rounded-xl px-3 py-2" />
              <input placeholder="Website URL" value={leadModal.website_url || ''} onChange={(e) => setLeadModal({ ...leadModal, website_url: e.target.value })} className="border rounded-xl px-3 py-2 sm:col-span-2" />
              <input placeholder="Instagram URL" value={leadModal.instagram_url || ''} onChange={(e) => setLeadModal({ ...leadModal, instagram_url: e.target.value })} className="border rounded-xl px-3 py-2" />
              <input placeholder="Facebook URL" value={leadModal.facebook_url || ''} onChange={(e) => setLeadModal({ ...leadModal, facebook_url: e.target.value })} className="border rounded-xl px-3 py-2" />
              <input placeholder="LinkedIn URL" value={leadModal.linkedin_url || ''} onChange={(e) => setLeadModal({ ...leadModal, linkedin_url: e.target.value })} className="border rounded-xl px-3 py-2" />
              <input placeholder="YouTube URL" value={leadModal.youtube_url || ''} onChange={(e) => setLeadModal({ ...leadModal, youtube_url: e.target.value })} className="border rounded-xl px-3 py-2" />
            </div>
            <textarea rows={2} placeholder="Notes" value={leadModal.notes || ''} onChange={(e) => setLeadModal({ ...leadModal, notes: e.target.value })} className="w-full border rounded-xl px-3 py-2" />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-brand-800 text-white font-bold">Save Social &amp; Contact Info</button>
          </form>
        </div>
      )}

      {/* Create / Edit Partner Ad Modal */}
      {adModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (adModal.id) await apiFetch(`/admin/ads/${adModal.id}`, { method: 'PUT', body: JSON.stringify(adModal) });
              else await apiFetch('/admin/ads', { method: 'POST', body: JSON.stringify(adModal) });
              showToast('Partner ad saved & published!');
              setAdModal(null);
              await refreshHome();
              loadSection('ads');
            }}
            className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-3 text-xs"
          >
            <div className="flex justify-between items-center border-b pb-2">
              <h2 className="text-base font-extrabold">{adModal.id ? 'Edit Partner Ad' : 'Create Partner Ad'}</h2>
              <button type="button" onClick={() => setAdModal(null)}><X className="w-5 h-5" /></button>
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              <input required placeholder="Partner / Brand Name *" value={adModal.partner_name} onChange={(e) => setAdModal({ ...adModal, partner_name: e.target.value })} className="border rounded-xl px-3 py-2 font-bold" />
              <select value={adModal.spot} onChange={(e) => setAdModal({ ...adModal, spot: e.target.value })} className="border rounded-xl px-3 py-2 bg-white font-semibold">
                <option value="home_above_specialty">Homepage (Above Specialty)</option>
                <option value="product_below_image">Product Page (Below Image)</option>
                <option value="cart_below_items">Cart Page (Bottom)</option>
                <option value="orders_tracking">Orders &amp; Tracking Pages</option>
                <option value="account_profile">Account Profile Pages</option>
              </select>
              <input required placeholder="Headline Title *" value={adModal.title} onChange={(e) => setAdModal({ ...adModal, title: e.target.value })} className="border rounded-xl px-3 py-2 sm:col-span-2 font-bold" />
              <input placeholder="Subtitle / Offer Copy" value={adModal.subtitle || ''} onChange={(e) => setAdModal({ ...adModal, subtitle: e.target.value })} className="border rounded-xl px-3 py-2 sm:col-span-2" />
              <input placeholder="Badge (e.g. Partner Spotlight)" value={adModal.badge_text || ''} onChange={(e) => setAdModal({ ...adModal, badge_text: e.target.value })} className="border rounded-xl px-3 py-2" />
              <input placeholder="CTA Label (e.g. Explore Offer)" value={adModal.cta_label || ''} onChange={(e) => setAdModal({ ...adModal, cta_label: e.target.value })} className="border rounded-xl px-3 py-2" />
              <input placeholder="Target URL (/shop?brand=...)" value={adModal.target_url || ''} onChange={(e) => setAdModal({ ...adModal, target_url: e.target.value })} className="border rounded-xl px-3 py-2" />
              <input type="number" placeholder="Sort Priority" value={adModal.sort_order ?? 1} onChange={(e) => setAdModal({ ...adModal, sort_order: e.target.value })} className="border rounded-xl px-3 py-2" />
              <input placeholder="Banner Image URL (optional)" value={adModal.image_url || ''} onChange={(e) => setAdModal({ ...adModal, image_url: e.target.value })} className="border rounded-xl px-3 py-2 sm:col-span-2" />
              <label className="flex items-center gap-2 font-bold sm:col-span-2"><input type="checkbox" checked={Boolean(adModal.is_active)} onChange={(e) => setAdModal({ ...adModal, is_active: e.target.checked ? 1 : 0 })} /> Ad Active</label>
            </div>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-brand-800 text-white font-bold">Save Partner Ad</button>
          </form>
        </div>
      )}

      {/* Bulk Price / Stock Updater Modal */}
      {bulkModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const rows = bulkText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
                const [sku, sp, qty] = l.split(',').map((s) => s.trim());
                return { sku, selling_price: sp, stock_qty: qty };
              }).filter((r) => r.sku);
              const res = await apiFetch('/admin/products/bulk-update', { method: 'POST', body: JSON.stringify({ rows }) });
              showToast(`Updated ${res.updated} SKU(s)${res.notFound?.length ? ` · Not found: ${res.notFound.join(', ')}` : ''}`);
              setBulkModal(false);
              setBulkText('');
              loadSection('products');
            }}
            className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-3 text-xs"
          >
            <div className="flex justify-between items-center border-b pb-2"><h2 className="text-base font-extrabold">Bulk Stock &amp; Price CSV Updater</h2><button type="button" onClick={() => setBulkModal(false)}><X className="w-5 h-5" /></button></div>
            <p className="text-slate-500">Paste one SKU per line as <span className="font-mono font-bold">SKU, SellingPrice, StockQty</span> (leave price or qty blank to keep unchanged):</p>
            <textarea required rows={6} value={bulkText} onChange={(e) => setBulkText(e.target.value)} placeholder={'ZHEXX00108, 380, 120\nMANI00012, 165, 500'} className="w-full border rounded-xl p-3 font-mono" />
            <button type="submit" className="w-full py-3 rounded-xl bg-brand-800 hover:bg-brand-900 text-white font-bold">Apply Bulk Update</button>
          </form>
        </div>
      )}

      {/* Student Kit / Bundle Builder Modal */}
      {kitModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={saveKitModal} className="bg-white rounded-3xl max-w-3xl w-full p-6 space-y-4 max-h-[92vh] overflow-y-auto text-xs">
            <div className="flex justify-between items-center border-b pb-3">
              <h2 className="text-lg font-extrabold text-slate-900">{kitModal.id ? `Edit Kit: ${kitModal.title}` : 'Create Student Kit / Clinic Bundle'}</h2>
              <button type="button" onClick={() => setKitModal(null)}><X className="w-5 h-5" /></button>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <input required placeholder="Kit Title *" value={kitModal.title} onChange={(e) => setKitModal({ ...kitModal, title: e.target.value })} className="border rounded-xl px-3 py-2 sm:col-span-2 font-bold" />
              <select value={kitModal.audience} onChange={(e) => setKitModal({ ...kitModal, audience: e.target.value })} className="border rounded-xl px-3 py-2 bg-white font-semibold">
                <option value="bds_1">BDS 1st Year Student</option>
                <option value="bds_2">BDS 2nd Year Student</option>
                <option value="bds_3">BDS 3rd Year Student</option>
                <option value="bds_4">BDS Final Year Student</option>
                <option value="mds_endo">MDS / Endodontics Resident</option>
                <option value="new_clinic">New Clinic Turnkey Setup</option>
                <option value="hospital_dept">Hospital Department Pack</option>
                <option value="individual">Individual / Home Oral Care</option>
              </select>
              <input placeholder="Badge Text (e.g. BDS Year 1 Pack)" value={kitModal.badge_text} onChange={(e) => setKitModal({ ...kitModal, badge_text: e.target.value })} className="border rounded-xl px-3 py-2" />
              <input placeholder="Subtitle / Description" value={kitModal.subtitle} onChange={(e) => setKitModal({ ...kitModal, subtitle: e.target.value })} className="border rounded-xl px-3 py-2 sm:col-span-2" />
              <label className="flex items-center gap-2 font-bold">Discount % <input type="number" min={0} max={75} step="0.5" value={kitModal.discount_pct} onChange={(e) => setKitModal({ ...kitModal, discount_pct: e.target.value })} className="border rounded-xl px-3 py-2 w-24" /></label>
              <label className="flex items-center gap-2 font-bold">Sort Order <input type="number" value={kitModal.sort_order ?? 0} onChange={(e) => setKitModal({ ...kitModal, sort_order: e.target.value })} className="border rounded-xl px-3 py-2 w-24" /></label>
              <input placeholder="Cover Image URL (optional)" value={kitModal.image_url || ''} onChange={(e) => setKitModal({ ...kitModal, image_url: e.target.value })} className="border rounded-xl px-3 py-2 sm:col-span-2" />
              <label className="flex items-center gap-2 font-bold sm:col-span-2"><input type="checkbox" checked={Boolean(kitModal.is_active)} onChange={(e) => setKitModal({ ...kitModal, is_active: e.target.checked ? 1 : 0 })} /> Live on Storefront &amp; /student-kits</label>
            </div>

            {/* Search & Add Products to Kit */}
            <div className="border-t pt-3 space-y-2.5">
              <div className="font-extrabold text-slate-900">Included Kit SKUs ({(kitModal.items || []).length})</div>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input value={kitSkuQ} onChange={(e) => searchKitSkus(e.target.value)} placeholder="Search 16,820+ products by name, brand or SKU to add into this kit..." className="w-full border rounded-xl pl-9 pr-3 py-2" />
              </div>
              {kitSkuResults.length > 0 && (
                <div className="border rounded-xl divide-y max-h-40 overflow-y-auto bg-slate-50">
                  {kitSkuResults.map((p) => (
                    <div key={p.product_id} className="p-2 flex items-center justify-between gap-2 hover:bg-white">
                      <div className="min-w-0">
                        <div className="font-bold truncate">{p.name}</div>
                        <div className="text-[11px] text-slate-500 font-mono">{p.sku} · {p.brand_name} · {formatINR(p.selling_price)}</div>
                      </div>
                      <button type="button" onClick={() => addSkuToKit(p)} className="shrink-0 bg-tealx-600 text-white px-3 py-1 rounded-lg font-bold">+ Add SKU</button>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2 max-h-48 overflow-y-auto">
                {(kitModal.items || []).map((it) => (
                  <div key={it.product_id} className="flex items-center justify-between gap-2 bg-slate-50 border rounded-xl p-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="font-bold truncate">{it.name}</div>
                      <div className="text-[11px] text-slate-500 font-mono">{it.sku} · Unit: {formatINR(it.selling_price)}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <input type="number" min={1} value={it.kit_qty} onChange={(e) => setKitModal({ ...kitModal, items: kitModal.items.map((x) => Number(x.product_id) === Number(it.product_id) ? { ...x, kit_qty: Math.max(1, Number(e.target.value || 1)) } : x) })} className="w-16 border rounded-lg px-2 py-1 text-center font-bold bg-white" />
                      <button type="button" onClick={() => setKitModal({ ...kitModal, items: kitModal.items.filter((x) => Number(x.product_id) !== Number(it.product_id)) })} className="text-red-600 hover:bg-red-50 p-1.5 rounded-lg"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </div>
                ))}
              </div>
              {(() => {
                const reg = (kitModal.items || []).reduce((s, it) => s + Number(it.selling_price || 0) * Math.max(1, Number(it.kit_qty || 1)), 0);
                const bun = reg * (1 - Number(kitModal.discount_pct || 0) / 100);
                return (
                  <div className="bg-brand-50 border border-brand-200 rounded-xl p-3 flex justify-between items-center font-bold text-brand-900">
                    <span>Regular SKU Total: {formatINR(reg)}</span>
                    <span className="text-sm">Live Bundle Price ({Number(kitModal.discount_pct || 0)}% Off): {formatINR(bun)}</span>
                  </div>
                );
              })()}
            </div>

            <button type="submit" className="w-full py-3 rounded-xl bg-brand-800 hover:bg-brand-900 text-white font-bold">Save Kit Bundle to Database</button>
          </form>
        </div>
      )}
    </div>
  );
}
