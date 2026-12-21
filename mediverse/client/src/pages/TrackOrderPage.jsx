import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, Truck, Printer, XCircle } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useStore } from '../context/StoreContext';
import SeoHead from '../components/SeoHead';
import TaxInvoiceView from '../components/TaxInvoiceView';
import AdSlot from '../components/AdSlot';

export default function TrackOrderPage() {
  const { showToast } = useStore();
  const [searchParams] = useSearchParams();
  const [orderNumber, setOrderNumber] = useState(searchParams.get('orderNumber') || 'MV-2026-1001');
  const [phone, setPhone] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const cancelTrackedOrder = async () => {
    try {
      const res = await apiFetch(`/orders/${encodeURIComponent(result.order.order_number)}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ phone, reason: 'Cancelled via Track Order page' }),
      });
      showToast(res.message);
      doTrack(result.order.order_number);
    } catch (e) {
      showToast(e.message);
    }
  };

  const doTrack = async (num = orderNumber) => {
    if (!num) return;
    setError('');
    try {
      const res = await apiFetch(`/orders/track?orderNumber=${encodeURIComponent(num)}&phone=${encodeURIComponent(phone)}`);
      setResult(res);
    } catch (err) {
      setResult(null);
      setError(err.message);
    }
  };

  useEffect(() => {
    if (orderNumber) doTrack(orderNumber);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
      <SeoHead title="Track Order & Download GST Invoice | Mediverse" canonicalPath="/track-order" />

      <div className="bg-white rounded-2xl border border-slate-200 p-6 no-print">
        <h1 className="text-2xl font-extrabold text-slate-900 mb-2">Track Delivery &amp; Print GST Tax Invoice</h1>
        <p className="text-xs text-slate-500 mb-4">Enter your Mediverse Order Number (try sample <span className="font-mono font-bold text-brand-800">MV-2026-1001</span>) to inspect live AWB status &amp; tax invoice.</p>
        <div className="flex flex-wrap gap-2">
          <input value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} placeholder="Order Number (e.g. MV-2026-1001)" className="flex-1 min-w-[200px] border rounded-xl px-3.5 py-2.5 text-sm font-mono" />
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone (optional verification)" className="border rounded-xl px-3.5 py-2.5 text-sm" />
          <button type="button" onClick={() => doTrack()} className="bg-brand-800 text-white px-5 py-2.5 rounded-xl text-sm font-bold inline-flex items-center gap-1.5">
            <Search className="w-4 h-4" /> Track
          </button>
        </div>
        {error && <div className="mt-3 text-xs text-red-600 font-semibold">{error}</div>}
      </div>

      {result && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-wrap items-center justify-between gap-4 no-print">
            <div className="flex items-center gap-3">
              <Truck className="w-9 h-9 text-brand-700" />
              <div>
                <div className="text-sm font-extrabold text-slate-900">
                  Delivery Status: <span className="text-tealx-700">{result.delivery?.delivery_status || result.order.order_status}</span>
                </div>
                <div className="text-xs text-slate-500">
                  Courier: {result.delivery?.courier_partner} · AWB: <span className="font-mono font-bold">{result.delivery?.awb_number || 'Pending AWB'}</span>
                </div>
                {result.delivery?.tracking_notes && <div className="text-xs text-slate-600 mt-0.5">{result.delivery.tracking_notes}</div>}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {result.order.payment_status !== 'Paid' && result.site?.upi_id && (
                <a
                  href={`upi://pay?pa=${encodeURIComponent(result.site.upi_id)}&pn=Mediverse&am=${result.order.grand_total}&tr=${encodeURIComponent(result.order.order_number)}&cu=INR`}
                  className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold"
                >
                  Pay Now via UPI ({result.site.upi_id})
                </a>
              )}
              <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 bg-slate-900 text-white px-4 py-2.5 rounded-xl text-xs font-bold">
                <Printer className="w-4 h-4" /> Print / Save GST Tax Invoice
              </button>
              {['Placed', 'Confirmed'].includes(result.order.order_status) && (
                <button type="button" onClick={cancelTrackedOrder} className="inline-flex items-center gap-1.5 border border-red-200 text-red-700 hover:bg-red-50 px-3.5 py-2.5 rounded-xl text-xs font-bold">
                  <XCircle className="w-4 h-4" /> Cancel Order
                </button>
              )}
            </div>
          </div>

          <TaxInvoiceView invoice={result.invoice} order={result.order} items={result.items} site={result.site} />
        </div>
      )}

      <AdSlot spot="orders_tracking" className="no-print" />
    </div>
  );
}
