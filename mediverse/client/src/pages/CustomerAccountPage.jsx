import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  User, MapPin, Coins, Heart, Package, RotateCcw, TicketPercent, Crown,
  Share2, Headphones, LogOut, Search, Repeat, FileText, XCircle,
  Trash2, Plus, Copy, CheckCircle2, MessageCircle, ShieldCheck
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiFetch, formatINR, makeWhatsAppUrl, FALLBACK_IMG } from '../lib/api';
import SeoHead from '../components/SeoHead';
import InvoiceModal from '../components/InvoiceModal';
import AdSlot from '../components/AdSlot';

const BUYER_TYPES = [
  ['individual', 'Individual Buyer / Home Care'],
  ['student', 'BDS / MDS Dental Student'],
  ['dentist', 'Independent Dentist'],
  ['clinic', 'Dental Clinic / Chain'],
  ['hospital', 'Hospital Dental Dept'],
  ['college', 'Dental College / Institute'],
];

const SIDEBAR_TABS = [
  ['profile', 'Profile', User],
  ['addresses', 'Manage Address', MapPin],
  ['rewards', 'Reward History', Coins],
  ['wishlist', 'Wishlist', Heart],
  ['orders', 'My Orders', Package],
  ['returns', 'Returns', RotateCcw],
  ['coupons', 'My Coupons', TicketPercent],
  ['membership', 'My Membership', Crown],
  ['refer', 'Refer & Earn', Share2],
  ['help', 'Help & Support', Headphones],
];

export default function CustomerAccountPage() {
  const { customerUser, loginCustomer, logoutCustomer, addToCart, wishlist, toggleWishlist, showToast } = useStore();
  const [authMode, setAuthMode] = useState('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [reg, setReg] = useState({ name: '', clinic_or_org: '', customer_type: 'individual', phone: '', email: '', password: '', gstin: '', city: '', state: 'Delhi', pincode: '', address: '' });
  const [err, setErr] = useState('');

  const [tab, setTab] = useState('orders');
  const [portal, setPortal] = useState(null);
  const [profile, setProfile] = useState(null);
  const [pwdForm, setPwdForm] = useState({ current_password: '', new_password: '' });

  // Orders filter state
  const [ordQ, setOrdQ] = useState('');
  const [ordSort, setOrdSort] = useState('newest');
  const [ordStatus, setOrdStatus] = useState('');
  const [invModal, setInvModal] = useState(null);

  // Forms
  const [addrForm, setAddrForm] = useState({ label: 'Home', recipient_name: '', phone: '', address_line: '', city: '', state: 'Delhi', pincode: '', is_default: true });
  const [retForm, setRetForm] = useState({ order_number: '', reason: 'Damaged / Defective Item', resolution_type: 'Replacement', comments: '' });
  const [tktForm, setTktForm] = useState({ order_number: '', subject: '', message: '' });

  const navigate = useNavigate();

  const loadPortal = () => {
    apiFetch('/customer/orders')
      .then((res) => {
        setPortal(res);
        setProfile(res.customer);
        setAddrForm((prev) => ({ ...prev, recipient_name: res.customer.name || '', phone: res.customer.phone || '' }));
      })
      .catch(() => {});
  };

  useEffect(() => {
    if (customerUser) loadPortal();
  }, [customerUser]);

  const onLogin = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      const res = await apiFetch('/auth/customer-login', { method: 'POST', body: JSON.stringify({ identifier, password }) });
      loginCustomer(res.token, res.customer);
      showToast(`Welcome back, ${res.customer.name}`);
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const onRegister = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      const res = await apiFetch('/auth/customer-register', { method: 'POST', body: JSON.stringify(reg) });
      loginCustomer(res.token, res.customer);
      showToast('Mediverse account created! +100 Welcome Coins added.');
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    const res = await apiFetch('/customer/profile', { method: 'PUT', body: JSON.stringify(profile) });
    loginCustomer(localStorage.getItem('mv_cust_token'), res.customer);
    showToast('Profile updated cleanly!');
  };

  const changePassword = async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/customer/password', { method: 'PUT', body: JSON.stringify(pwdForm) });
      showToast(res.message);
      setPwdForm({ current_password: '', new_password: '' });
    } catch (e2) {
      showToast(e2.message);
    }
  };

  const addAddress = async (e) => {
    e.preventDefault();
    await apiFetch('/customer/addresses', { method: 'POST', body: JSON.stringify(addrForm) });
    showToast('Address added!');
    setAddrForm({ label: 'Home', recipient_name: profile?.name || '', phone: profile?.phone || '', address_line: '', city: '', state: 'Delhi', pincode: '', is_default: false });
    loadPortal();
  };

  const openInvoice = async (orderId) => {
    const res = await apiFetch(`/customer/invoices/${orderId}`);
    setInvModal(res);
  };

  const cancelOrder = async (orderNumber) => {
    const res = await apiFetch(`/orders/${encodeURIComponent(orderNumber)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ phone: customerUser.phone, reason: 'Cancelled from My Orders' }),
    });
    showToast(res.message);
    loadPortal();
  };

  const reorder = async (orderId) => {
    const res = await apiFetch(`/customer/orders/${orderId}/items`);
    for (const it of res.items || []) addToCart(it, it.qty || 1, true);
    showToast(`Reloaded ${(res.items || []).length} items into Cart!`);
    navigate('/cart');
  };

  if (!customerUser) {
    return (
      <div className="max-w-lg mx-auto px-4 py-10">
        <SeoHead title="Sign In or Create Account | Mediverse" canonicalPath="/account" />
        <div className="bg-white border border-slate-200 rounded-3xl p-8 shadow-sm space-y-5">
          <div className="text-center">
            <h1 className="text-xl font-extrabold text-slate-900">Your Mediverse Account</h1>
            <p className="text-xs text-slate-500 mt-1">Manage orders, tax invoices, addresses, Mediverse Coins &amp; returns</p>
          </div>
          <div className="flex gap-2 bg-slate-100 p-1 rounded-xl text-xs font-bold">
            <button type="button" onClick={() => setAuthMode('login')} className={`flex-1 py-2.5 rounded-lg ${authMode === 'login' ? 'bg-white shadow text-brand-800' : 'text-slate-600'}`}>Sign In</button>
            <button type="button" onClick={() => setAuthMode('register')} className={`flex-1 py-2.5 rounded-lg ${authMode === 'register' ? 'bg-white shadow text-brand-800' : 'text-slate-600'}`}>Create Account</button>
          </div>
          {err && <div className="bg-red-50 border border-red-200 text-red-700 p-3 rounded-xl text-xs font-semibold">{err}</div>}

          {authMode === 'login' ? (
            <form onSubmit={onLogin} className="space-y-3 text-sm">
              <input required placeholder="Phone or Email *" value={identifier} onChange={(e) => setIdentifier(e.target.value)} className="w-full border rounded-xl px-3.5 py-2.5" />
              <input required type="password" placeholder="Password *" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full border rounded-xl px-3.5 py-2.5" />
              <button type="submit" className="w-full bg-brand-800 text-white py-3 rounded-xl font-bold">Sign In</button>
            </form>
          ) : (
            <form onSubmit={onRegister} className="grid sm:grid-cols-2 gap-3 text-xs">
              <select value={reg.customer_type} onChange={(e) => setReg({ ...reg, customer_type: e.target.value })} className="border rounded-xl px-3 py-2.5 sm:col-span-2 bg-slate-50 font-semibold">
                {BUYER_TYPES.map(([val, lbl]) => <option key={val} value={val}>{lbl}</option>)}
              </select>
              <input required placeholder="Full Name *" value={reg.name} onChange={(e) => setReg({ ...reg, name: e.target.value })} className="border rounded-xl px-3 py-2.5" />
              <input placeholder="Clinic / College (Optional)" value={reg.clinic_or_org} onChange={(e) => setReg({ ...reg, clinic_or_org: e.target.value })} className="border rounded-xl px-3 py-2.5" />
              <input required placeholder="Phone / WhatsApp *" value={reg.phone} onChange={(e) => setReg({ ...reg, phone: e.target.value })} className="border rounded-xl px-3 py-2.5" />
              <input type="email" placeholder="Email (Optional)" value={reg.email} onChange={(e) => setReg({ ...reg, email: e.target.value })} className="border rounded-xl px-3 py-2.5" />
              <input required type="password" placeholder="Create Password *" value={reg.password} onChange={(e) => setReg({ ...reg, password: e.target.value })} className="border rounded-xl px-3 py-2.5" />
              <input placeholder="GSTIN (Optional)" value={reg.gstin} onChange={(e) => setReg({ ...reg, gstin: e.target.value })} className="border rounded-xl px-3 py-2.5 uppercase font-mono" />
              <input placeholder="City" value={reg.city} onChange={(e) => setReg({ ...reg, city: e.target.value })} className="border rounded-xl px-3 py-2.5" />
              <input placeholder="PIN Code" value={reg.pincode} onChange={(e) => setReg({ ...reg, pincode: e.target.value })} className="border rounded-xl px-3 py-2.5" />
              <input placeholder="Delivery Address" value={reg.address} onChange={(e) => setReg({ ...reg, address: e.target.value })} className="border rounded-xl px-3 py-2.5 sm:col-span-2" />
              <button type="submit" className="sm:col-span-2 bg-brand-800 text-white py-3 rounded-xl font-bold text-sm">Create Mediverse Account</button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const allOrders = portal?.orders || [];
  const visibleOrders = allOrders
    .filter((o) => {
      if (ordStatus && o.order_status !== ordStatus) return false;
      if (ordQ.trim()) {
        const s = ordQ.toLowerCase();
        return String(o.order_number).toLowerCase().includes(s) || (o.items || []).some((it) => String(it.product_name).toLowerCase().includes(s));
      }
      return true;
    })
    .sort((a, b) => (ordSort === 'oldest' ? a.id - b.id : b.id - a.id));

  const cust = portal?.customer || customerUser;

  return (
    <div className="max-w-7xl mx-auto px-4 py-6">
      <SeoHead title="My Account | Mediverse" canonicalPath="/account" />

      {/* Breadcrumb */}
      <div className="text-xs text-slate-500 mb-4 flex items-center gap-1.5">
        <Link to="/" className="hover:text-brand-700">Home</Link>
        <span>›</span>
        <span className="font-semibold text-slate-800">Account</span>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left Dentalkart-Style Sky Sidebar */}
        <aside className="lg:col-span-3 bg-sky-50/80 border border-sky-100 rounded-2xl p-3 space-y-1">
          <div className="px-3 py-2.5 mb-2 border-b border-sky-200/70">
            <div className="font-extrabold text-sm text-slate-900 truncate">{cust.name}</div>
            <div className="text-[11px] text-slate-500 capitalize">{cust.customer_type} · {cust.membership_tier || 'Standard'}</div>
          </div>
          {SIDEBAR_TABS.map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition ${
                tab === key ? 'bg-white text-brand-900 font-bold shadow-sm border border-sky-200/70' : 'text-slate-700 hover:bg-white/60'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0 text-brand-700" />
              <span>{label}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={logoutCustomer}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50 transition mt-2"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Logout</span>
          </button>
        </aside>

        {/* Right Main Account Panel */}
        <div className="lg:col-span-9 space-y-5">
          {/* 1. MY ORDERS */}
          {tab === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-xl font-extrabold text-slate-900">My Orders ({allOrders.length})</h1>
                <div className="flex flex-wrap gap-2 text-xs">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input value={ordQ} onChange={(e) => setOrdQ(e.target.value)} placeholder="Search by Order ID or Item" className="pl-8 pr-3 py-2 border rounded-xl bg-white w-52" />
                  </div>
                  <select value={ordSort} onChange={(e) => setOrdSort(e.target.value)} className="border rounded-xl px-3 py-2 bg-white font-semibold">
                    <option value="newest">Sort By - Newer to Older</option>
                    <option value="oldest">Sort By - Older to Newer</option>
                  </select>
                  <select value={ordStatus} onChange={(e) => setOrdStatus(e.target.value)} className="border rounded-xl px-3 py-2 bg-white font-semibold">
                    <option value="">All Statuses</option>
                    {['Placed', 'Confirmed', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled'].map((s) => <option key={s}>{s}</option>)}
                  </select>
                </div>
              </div>

              {visibleOrders.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-14 text-center space-y-3">
                  <div className="text-base font-semibold text-slate-500">No matching orders found.</div>
                  <Link to="/shop" className="inline-block bg-brand-800 text-white px-5 py-2.5 rounded-xl text-xs font-bold">Browse Products</Link>
                </div>
              ) : (
                <div className="space-y-4">
                  {visibleOrders.map((o) => (
                    <div key={o.id} className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
                      <div className="bg-slate-50 border-b px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="flex flex-wrap gap-5">
                          <div><span className="text-slate-500">ORDER ID:</span> <strong className="font-mono text-brand-900">{o.order_number}</strong></div>
                          <div><span className="text-slate-500">DATE:</span> <strong>{String(o.created_at).slice(0, 10)}</strong></div>
                          <div><span className="text-slate-500">TOTAL:</span> <strong className="text-slate-900">{formatINR(o.grand_total, 2)}</strong></div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`px-2.5 py-0.5 rounded-full font-bold text-[11px] ${o.order_status === 'Delivered' ? 'bg-emerald-100 text-emerald-800' : o.order_status === 'Cancelled' ? 'bg-red-100 text-red-700' : 'bg-sky-100 text-sky-800'}`}>
                            {o.order_status}
                          </span>
                          <span className="text-slate-500">· {o.delivery_status || o.payment_method}</span>
                        </div>
                      </div>

                      <div className="p-5 space-y-3">
                        {(o.items || []).map((it) => (
                          <div key={it.id} className="flex items-center justify-between gap-3 text-xs">
                            <div className="flex items-center gap-3 min-w-0">
                              <img src={it.image_url || FALLBACK_IMG} onError={(e) => { e.currentTarget.src = FALLBACK_IMG; }} alt="" className="w-12 h-12 object-contain rounded-xl border bg-slate-50 p-1 shrink-0" />
                              <div className="min-w-0">
                                <Link to={it.slug ? `/product/${it.slug}` : '/shop'} className="font-bold text-slate-900 hover:text-brand-700 truncate block">{it.product_name}</Link>
                                <div className="text-slate-500 font-mono">SKU: {it.sku} · Qty: {it.qty} × {formatINR(it.unit_price_incl_gst, 2)}</div>
                              </div>
                            </div>
                            <div className="font-bold shrink-0">{formatINR(it.line_total, 2)}</div>
                          </div>
                        ))}

                        <div className="border-t pt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="text-slate-500">
                            {o.awb_number ? `Tracking (${o.courier_partner}): ${o.awb_number}` : `Ship to: ${o.city}, ${o.state}`}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button type="button" onClick={() => openInvoice(o.id)} className="border border-brand-200 bg-brand-50 text-brand-900 px-3 py-1.5 rounded-xl font-bold inline-flex items-center gap-1">
                              <FileText className="w-3.5 h-3.5" /> Tax Invoice ({o.invoice_number})
                            </button>
                            <Link to={`/track-order?orderNumber=${encodeURIComponent(o.order_number)}`} className="border px-3 py-1.5 rounded-xl font-bold">Track AWB</Link>
                            <button type="button" onClick={() => reorder(o.id)} className="bg-brand-800 text-white px-3 py-1.5 rounded-xl font-bold inline-flex items-center gap-1"><Repeat className="w-3.5 h-3.5" /> Reorder</button>
                            {['Placed', 'Confirmed'].includes(o.order_status) && (
                              <button type="button" onClick={() => cancelOrder(o.order_number)} className="border border-red-200 text-red-700 px-3 py-1.5 rounded-xl font-bold inline-flex items-center gap-1"><XCircle className="w-3.5 h-3.5" /> Cancel</button>
                            )}
                            {o.order_status !== 'Cancelled' && (
                              <button type="button" onClick={() => { setRetForm({ ...retForm, order_number: o.order_number }); setTab('returns'); }} className="border px-3 py-1.5 rounded-xl font-semibold text-slate-600">Return</button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 2. PROFILE */}
          {tab === 'profile' && profile && (
            <div className="space-y-5">
              <h1 className="text-xl font-extrabold text-slate-900">Profile &amp; Account Security</h1>
              <form onSubmit={saveProfile} className="bg-white border rounded-2xl p-6 space-y-4 text-xs">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div><label className="block font-bold text-slate-600 mb-1">Full Name</label><input required value={profile.name || ''} onChange={(e) => setProfile({ ...profile, name: e.target.value })} className="w-full border rounded-xl px-3 py-2" /></div>
                  <div><label className="block font-bold text-slate-600 mb-1">Account Type</label><select value={profile.customer_type || 'individual'} onChange={(e) => setProfile({ ...profile, customer_type: e.target.value })} className="w-full border rounded-xl px-3 py-2 bg-slate-50">{BUYER_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
                  <div><label className="block font-bold text-slate-600 mb-1">Phone</label><input disabled value={profile.phone || ''} className="w-full border rounded-xl px-3 py-2 bg-slate-100 text-slate-500" /></div>
                  <div><label className="block font-bold text-slate-600 mb-1">Email</label><input type="email" value={profile.email || ''} onChange={(e) => setProfile({ ...profile, email: e.target.value })} className="w-full border rounded-xl px-3 py-2" /></div>
                  <div><label className="block font-bold text-slate-600 mb-1">Clinic / College / Org (Optional)</label><input value={profile.clinic_or_org || ''} onChange={(e) => setProfile({ ...profile, clinic_or_org: e.target.value })} className="w-full border rounded-xl px-3 py-2" /></div>
                  <div><label className="block font-bold text-slate-600 mb-1">GSTIN (Optional)</label><input value={profile.gstin || ''} onChange={(e) => setProfile({ ...profile, gstin: e.target.value })} className="w-full border rounded-xl px-3 py-2 font-mono uppercase" /></div>
                </div>
                <button type="submit" className="bg-brand-800 text-white px-5 py-2.5 rounded-xl font-bold">Save Profile Details</button>
              </form>

              <form onSubmit={changePassword} className="bg-white border rounded-2xl p-6 space-y-3 text-xs">
                <div className="font-bold text-sm">Change Password</div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <input required type="password" placeholder="Current Password *" value={pwdForm.current_password} onChange={(e) => setPwdForm({ ...pwdForm, current_password: e.target.value })} className="border rounded-xl px-3 py-2.5" />
                  <input required type="password" placeholder="New Password (min 6 chars) *" value={pwdForm.new_password} onChange={(e) => setPwdForm({ ...pwdForm, new_password: e.target.value })} className="border rounded-xl px-3 py-2.5" />
                </div>
                <button type="submit" className="bg-slate-900 text-white px-5 py-2.5 rounded-xl font-bold">Update Password</button>
              </form>
            </div>
          )}

          {/* 3. MANAGE ADDRESS */}
          {tab === 'addresses' && (
            <div className="space-y-5">
              <h1 className="text-xl font-extrabold text-slate-900">Manage Saved Delivery Addresses</h1>
              <div className="grid sm:grid-cols-2 gap-4 text-xs">
                {(portal?.addresses || []).map((a) => (
                  <div key={a.id} className={`bg-white border rounded-2xl p-4 space-y-1.5 ${a.is_default ? 'border-brand-700 ring-1 ring-brand-600/20' : ''}`}>
                    <div className="flex justify-between items-center">
                      <span className="font-extrabold text-brand-900 uppercase">{a.label}</span>
                      {a.is_default ? <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold text-[10px]">Default</span> : (
                        <button type="button" onClick={async () => { await apiFetch(`/customer/addresses/${a.id}/default`, { method: 'PUT' }); loadPortal(); }} className="text-brand-700 font-bold hover:underline">Set Default</button>
                      )}
                    </div>
                    <div className="font-bold text-slate-900">{a.recipient_name} · {a.phone}</div>
                    <div className="text-slate-600">{a.address_line}, {a.city}, {a.state} - {a.pincode}</div>
                    <div className="pt-1 flex justify-end"><button type="button" onClick={async () => { await apiFetch(`/customer/addresses/${a.id}`, { method: 'DELETE' }); loadPortal(); }} className="text-red-500 inline-flex items-center gap-1"><Trash2 className="w-3.5 h-3.5" /> Remove</button></div>
                  </div>
                ))}
              </div>

              <form onSubmit={addAddress} className="bg-white border rounded-2xl p-5 grid sm:grid-cols-3 gap-3 text-xs">
                <div className="sm:col-span-3 font-bold text-sm inline-flex items-center gap-1.5"><Plus className="w-4 h-4 text-brand-700" /> Add New Address</div>
                <select value={addrForm.label} onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })} className="border rounded-xl px-3 py-2 bg-slate-50"><option>Home</option><option>Clinic</option><option>Hostel</option><option>Office</option></select>
                <input required placeholder="Recipient Name *" value={addrForm.recipient_name} onChange={(e) => setAddrForm({ ...addrForm, recipient_name: e.target.value })} className="border rounded-xl px-3 py-2" />
                <input required placeholder="Phone *" value={addrForm.phone} onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })} className="border rounded-xl px-3 py-2" />
                <input required placeholder="Street / Building / Room *" value={addrForm.address_line} onChange={(e) => setAddrForm({ ...addrForm, address_line: e.target.value })} className="border rounded-xl px-3 py-2 sm:col-span-3" />
                <input required placeholder="City *" value={addrForm.city} onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })} className="border rounded-xl px-3 py-2" />
                <input required placeholder="State *" value={addrForm.state} onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })} className="border rounded-xl px-3 py-2" />
                <input required placeholder="PIN Code *" value={addrForm.pincode} onChange={(e) => setAddrForm({ ...addrForm, pincode: e.target.value })} className="border rounded-xl px-3 py-2" />
                <button type="submit" className="sm:col-span-3 bg-brand-800 text-white py-2.5 rounded-xl font-bold">Save Delivery Address</button>
              </form>
            </div>
          )}

          {/* 4. REWARD HISTORY */}
          {tab === 'rewards' && (
            <div className="space-y-4">
              <div className="bg-gradient-to-r from-brand-900 to-tealx-700 text-white rounded-2xl p-6 flex items-center justify-between">
                <div><div className="text-xs text-sky-200 uppercase font-bold">Available Mediverse Coins</div><div className="text-3xl font-black mt-1">{cust.reward_points ?? 100} Coins</div></div>
                <Coins className="w-12 h-12 text-amber-300" />
              </div>
              <div className="bg-white border rounded-2xl p-5 space-y-2 text-xs">
                <div className="font-bold text-sm border-b pb-2">Reward Points Ledger</div>
                {(portal?.rewards || []).map((r) => (
                  <div key={r.id} className="flex justify-between border-b pb-2">
                    <div><div className="font-semibold">{r.description}</div><div className="text-slate-400">{String(r.created_at).slice(0, 10)}</div></div>
                    <div className="font-extrabold text-emerald-700">+{r.points}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 5. WISHLIST */}
          {tab === 'wishlist' && (
            <div className="space-y-4">
              <h1 className="text-xl font-extrabold text-slate-900">Saved Items ({wishlist.length})</h1>
              {wishlist.length === 0 ? <div className="bg-white border rounded-2xl p-10 text-center text-xs text-slate-500">Your wishlist is empty. Click the heart on any product to save it here.</div> : (
                <div className="space-y-2.5">
                  {wishlist.map((p) => (
                    <div key={p.product_id} className="bg-white border rounded-2xl p-4 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-3 min-w-0">
                        <img src={p.image_url || FALLBACK_IMG} onError={(e) => { e.currentTarget.src = FALLBACK_IMG; }} alt="" className="w-12 h-12 object-contain border rounded-lg p-1" />
                        <div className="min-w-0"><Link to={`/product/${p.slug}`} className="font-bold text-slate-900 truncate block">{p.name}</Link><div className="text-slate-500">{formatINR(p.selling_price)}</div></div>
                      </div>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => addToCart(p, 1)} className="bg-brand-800 text-white px-3 py-1.5 rounded-xl font-bold">Add</button>
                        <button type="button" onClick={() => toggleWishlist(p)} className="text-red-500 px-2">Remove</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 6. RETURNS */}
          {tab === 'returns' && (
            <div className="space-y-5">
              <h1 className="text-xl font-extrabold text-slate-900">Returns &amp; Replacements</h1>
              <form onSubmit={async (e) => { e.preventDefault(); try { const r = await apiFetch('/customer/returns', { method: 'POST', body: JSON.stringify(retForm) }); showToast(r.message); setRetForm({ order_number: '', reason: 'Damaged / Defective Item', resolution_type: 'Replacement', comments: '' }); loadPortal(); } catch (e2) { showToast(e2.message); } }} className="bg-white border rounded-2xl p-5 grid sm:grid-cols-2 gap-3 text-xs">
                <input required placeholder="Order Number (e.g. MV-2026-...) *" value={retForm.order_number} onChange={(e) => setRetForm({ ...retForm, order_number: e.target.value })} className="border rounded-xl px-3 py-2.5 font-mono" />
                <select value={retForm.resolution_type} onChange={(e) => setRetForm({ ...retForm, resolution_type: e.target.value })} className="border rounded-xl px-3 py-2.5 bg-slate-50"><option value="Replacement">Replacement</option><option value="Refund">Refund</option></select>
                <select value={retForm.reason} onChange={(e) => setRetForm({ ...retForm, reason: e.target.value })} className="border rounded-xl px-3 py-2.5 sm:col-span-2 bg-slate-50"><option>Damaged / Defective Item</option><option>Wrong SKU / Size Delivered</option><option>Short Expiry Batch</option><option>Missing Item in Parcel</option></select>
                <textarea rows={2} placeholder="Describe issue..." value={retForm.comments} onChange={(e) => setRetForm({ ...retForm, comments: e.target.value })} className="border rounded-xl px-3 py-2 sm:col-span-2" />
                <button type="submit" className="sm:col-span-2 bg-brand-800 text-white py-2.5 rounded-xl font-bold">Submit Return Request</button>
              </form>
              <div className="bg-white border rounded-2xl p-5 space-y-2 text-xs">
                <div className="font-bold text-sm">Your Return Requests</div>
                {(portal?.returns || []).length === 0 ? <div className="text-slate-500">No active return requests.</div> : portal.returns.map((r) => (
                  <div key={r.id} className="border-b pb-2 flex justify-between"><div><strong className="font-mono">{r.order_number}</strong> · {r.reason} ({r.resolution_type})</div><span className="font-bold text-brand-800">{r.status}</span></div>
                ))}
              </div>
            </div>
          )}

          {/* 7. MY COUPONS */}
          {tab === 'coupons' && (
            <div className="space-y-4">
              <h1 className="text-xl font-extrabold text-slate-900">Available Promo Coupons</h1>
              <div className="grid sm:grid-cols-2 gap-4 text-xs">
                {(portal?.coupons || []).map((c) => (
                  <div key={c.id} className="bg-white border border-dashed border-brand-600 rounded-2xl p-4 flex items-center justify-between gap-3">
                    <div><div className="font-mono font-black text-base text-brand-900">{c.code}</div><div className="text-slate-600 mt-0.5">{c.description}</div></div>
                    <button type="button" onClick={() => { navigator.clipboard?.writeText(c.code); showToast(`Copied ${c.code}`); }} className="bg-brand-50 text-brand-900 px-3 py-2 rounded-xl font-bold inline-flex items-center gap-1 shrink-0"><Copy className="w-3.5 h-3.5" /> Copy</button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 8. MY MEMBERSHIP */}
          {tab === 'membership' && (
            <div className="bg-white border rounded-2xl p-6 space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <div><div className="text-xs font-bold uppercase text-tealx-700">Mediverse Membership</div><h1 className="text-2xl font-black text-slate-900 mt-1">{cust.membership_tier || 'Standard'} Plan</h1></div>
                <Crown className="w-10 h-10 text-amber-500" />
              </div>
              <ul className="space-y-2 text-slate-700">
                <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-600" /> FREE Delivery on ALL orders (zero ₹2,500 threshold!)</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-600" /> Priority Okhla Express Dispatch &amp; Net-15 Eligibility</li>
                {Number(cust.credit_limit || 0) > 0 && <li className="flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-brand-700" /> Approved Credit Limit: <strong>{formatINR(cust.credit_limit)}</strong></li>}
              </ul>
              {cust.membership_tier !== 'Mediverse Plus' && (
                <button type="button" onClick={async () => { const r = await apiFetch('/customer/membership', { method: 'POST' }); showToast(r.message); loadPortal(); }} className="bg-brand-800 text-white px-5 py-3 rounded-xl font-bold text-sm">
                  Activate Mediverse Plus (Free Trial)
                </button>
              )}
            </div>
          )}

          {/* 9. REFER & EARN */}
          {tab === 'refer' && (
            <div className="bg-white border rounded-2xl p-6 space-y-4 text-xs">
              <h1 className="text-xl font-extrabold text-slate-900">Refer Friends, Dentists &amp; Classmates — Earn Coins</h1>
              <p className="text-slate-600">Share your personal referral code. Whenever a classmate, dentist, or clinic orders with Mediverse, you earn Mediverse Coins!</p>
              <div className="flex flex-wrap items-center gap-3">
                <div className="bg-slate-100 border rounded-xl px-4 py-3 font-mono font-black text-base text-brand-900">{cust.referral_code || 'MV-REF-NEW'}</div>
                <button type="button" onClick={() => { navigator.clipboard?.writeText(cust.referral_code); showToast('Referral code copied!'); }} className="border px-4 py-3 rounded-xl font-bold inline-flex items-center gap-1"><Copy className="w-4 h-4" /> Copy Code</button>
                <a href={makeWhatsAppUrl('', `Use my Mediverse code ${cust.referral_code} to shop genuine dental supplies, student kits & oral care on Mediverse!`)} target="_blank" rel="noreferrer" className="bg-emerald-600 text-white px-4 py-3 rounded-xl font-bold inline-flex items-center gap-1.5"><MessageCircle className="w-4 h-4" /> Share via WhatsApp</a>
              </div>
            </div>
          )}

          {/* 10. HELP & SUPPORT */}
          {tab === 'help' && (
            <div className="space-y-5">
              <h1 className="text-xl font-extrabold text-slate-900">Help &amp; Support Desk</h1>
              <form onSubmit={async (e) => { e.preventDefault(); const r = await apiFetch('/customer/tickets', { method: 'POST', body: JSON.stringify(tktForm) }); showToast(r.message); setTktForm({ order_number: '', subject: '', message: '' }); loadPortal(); }} className="bg-white border rounded-2xl p-5 grid sm:grid-cols-2 gap-3 text-xs">
                <input required placeholder="Subject (e.g. Need GST copy / Delivery ETA) *" value={tktForm.subject} onChange={(e) => setTktForm({ ...tktForm, subject: e.target.value })} className="border rounded-xl px-3 py-2.5" />
                <input placeholder="Order Number (Optional)" value={tktForm.order_number} onChange={(e) => setTktForm({ ...tktForm, order_number: e.target.value })} className="border rounded-xl px-3 py-2.5 font-mono" />
                <textarea required rows={3} placeholder="How can our support team help? *" value={tktForm.message} onChange={(e) => setTktForm({ ...tktForm, message: e.target.value })} className="border rounded-xl px-3 py-2 sm:col-span-2" />
                <button type="submit" className="sm:col-span-2 bg-brand-800 text-white py-2.5 rounded-xl font-bold">Submit Support Ticket</button>
              </form>
              <div className="bg-white border rounded-2xl p-5 space-y-2 text-xs">
                <div className="font-bold text-sm">Your Tickets</div>
                {(portal?.tickets || []).length === 0 ? <div className="text-slate-500">No support tickets raised yet.</div> : portal.tickets.map((t) => (
                  <div key={t.id} className="border-b pb-2 space-y-1">
                    <div className="flex justify-between font-bold"><span><span className="font-mono text-brand-800">{t.ticket_no}</span> · {t.subject}</span><span>{t.status}</span></div>
                    <div className="text-slate-600">{t.message}</div>
                    {t.admin_reply && <div className="bg-emerald-50 text-emerald-800 p-2 rounded-lg"><strong>Support Reply:</strong> {t.admin_reply}</div>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'orders' ? (
            <AdSlot spot="orders_tracking" className="mt-5" />
          ) : (
            <AdSlot spot="account_profile" className="mt-5" />
          )}
        </div>
      </div>

      <InvoiceModal data={invModal} onClose={() => setInvModal(null)} />
    </div>
  );
}
