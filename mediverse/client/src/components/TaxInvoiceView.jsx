import { formatINR } from '../lib/api';

export default function TaxInvoiceView({ invoice, order, items = [], site = {} }) {
  if (!invoice || !order) return null;

  const rateSummary = {};
  for (const it of items) {
    const rate = Number(it.gst_pct || 5);
    if (!rateSummary[rate]) rateSummary[rate] = { taxable: 0, tax: 0 };
    rateSummary[rate].taxable += Number(it.unit_price_ex_gst || 0) * Number(it.qty || 1);
    rateSummary[rate].tax += Number(it.tax_amount || 0);
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-300 p-8 text-xs space-y-5">
      <div className="flex justify-between items-start border-b pb-4">
        <div>
          <div className="text-xl font-black text-brand-900">{site.company_name || 'MEDIVERSE'}</div>
          <div className="font-bold text-slate-800">{site.legal_name}</div>
          <div className="text-slate-500">{site.warehouse_address}</div>
          <div className="font-mono mt-1">GSTIN: <strong>{site.gstin}</strong> · Phone: {site.support_phone}</div>
        </div>
        <div className="text-right">
          <div className="text-lg font-extrabold text-slate-900">TAX INVOICE</div>
          <div className="font-mono">Invoice No: <strong>{invoice.invoice_number}</strong></div>
          <div>Date: {String(invoice.invoice_date).slice(0, 10)} · Due: {String(invoice.due_date).slice(0, 10)}</div>
          <div>Order: <strong className="font-mono">{order.order_number}</strong> ({order.payment_method}) · <strong>{invoice.status}</strong></div>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl">
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-500">Billed &amp; Shipped To</div>
          <div className="font-bold text-sm text-slate-900 mt-0.5">{order.clinic_name || order.customer_name}</div>
          <div>Attn: {order.customer_name} · {order.phone}</div>
          <div>{order.shipping_address}, {order.city}, {order.state} - {order.pincode}</div>
          {order.gstin && <div className="font-mono mt-1">Buyer GSTIN: <strong>{order.gstin}</strong></div>}
        </div>
        <div className="sm:text-right">
          <div className="text-[10px] font-bold uppercase text-slate-500">Supply &amp; Bank Details</div>
          <div>Place of Supply: <strong>{invoice.place_of_supply}</strong> ({invoice.is_igst ? 'IGST' : 'CGST + SGST'})</div>
          <div>Bank: {site.bank_name || 'HDFC Bank'} · A/C: <span className="font-mono">{site.bank_account_no}</span></div>
          <div>IFSC: <span className="font-mono">{site.bank_ifsc}</span> · UPI: <span className="font-mono">{site.upi_id}</span></div>
        </div>
      </div>

      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b-2 border-slate-300 text-left text-[11px] uppercase text-slate-600">
            <th className="py-2">Description / SKU / Batch</th>
            <th className="py-2 text-right">Qty</th>
            <th className="py-2 text-right">Rate Ex-GST</th>
            <th className="py-2 text-right">GST %</th>
            <th className="py-2 text-right">Tax ₹</th>
            <th className="py-2 text-right">Amount ₹</th>
          </tr>
        </thead>
        <tbody>
          {items.map((it) => (
            <tr key={it.id} className="border-b border-slate-200">
              <td className="py-2">
                <div className="font-semibold text-slate-900">{it.product_name}</div>
                <div className="font-mono text-[10px] text-slate-500">SKU: {it.sku} · Batch: {it.batch_no} · Exp: {it.expiry_date}</div>
              </td>
              <td className="py-2 text-right font-semibold">{it.qty}</td>
              <td className="py-2 text-right">{formatINR(it.unit_price_ex_gst, 2)}</td>
              <td className="py-2 text-right">{Number(it.gst_pct)}%</td>
              <td className="py-2 text-right">{formatINR(it.tax_amount, 2)}</td>
              <td className="py-2 text-right font-bold">{formatINR(it.line_total, 2)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="bg-slate-50 rounded-xl p-3 border">
        <div className="text-[10px] font-bold uppercase text-slate-500 mb-1.5">HSN / GST Rate-Wise Tax Summary</div>
        <table className="w-full text-[11px]">
          <thead>
            <tr className="border-b text-slate-600 text-left">
              <th className="py-1">GST Rate</th>
              <th className="py-1 text-right">Taxable Value</th>
              {Number(invoice.is_igst) === 1 ? <th className="py-1 text-right">IGST</th> : <><th className="py-1 text-right">CGST</th><th className="py-1 text-right">SGST</th></>}
              <th className="py-1 text-right">Total Tax</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(rateSummary).map(([rate, v]) => (
              <tr key={rate} className="border-b border-slate-200/60">
                <td className="py-1 font-bold">{rate}%</td>
                <td className="py-1 text-right">{formatINR(v.taxable, 2)}</td>
                {Number(invoice.is_igst) === 1 ? (
                  <td className="py-1 text-right">{formatINR(v.tax, 2)}</td>
                ) : (
                  <>
                    <td className="py-1 text-right">{formatINR(v.tax / 2, 2)}</td>
                    <td className="py-1 text-right">{formatINR(v.tax / 2, 2)}</td>
                  </>
                )}
                <td className="py-1 text-right font-bold">{formatINR(v.tax, 2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap justify-between items-end pt-2 border-t gap-4">
        <div className="text-[11px] text-slate-500 max-w-sm">
          <div>Certified that particulars above are true &amp; correct. Subject to Delhi jurisdiction.</div>
          <div className="mt-4 font-bold text-slate-800">For {site.legal_name || 'Mediverse Dental'}</div>
        </div>
        <div className="w-64 space-y-1">
          <div className="flex justify-between"><span>Taxable Value</span><span>{formatINR(invoice.taxable_value, 2)}</span></div>
          {Number(invoice.is_igst) === 1 ? (
            <div className="flex justify-between"><span>IGST Output</span><span>{formatINR(invoice.igst_amount, 2)}</span></div>
          ) : (
            <>
              <div className="flex justify-between"><span>CGST Output</span><span>{formatINR(invoice.cgst_amount, 2)}</span></div>
              <div className="flex justify-between"><span>SGST Output</span><span>{formatINR(invoice.sgst_amount, 2)}</span></div>
            </>
          )}
          {Number(order.shipping_fee) > 0 && <div className="flex justify-between"><span>Shipping</span><span>{formatINR(order.shipping_fee, 2)}</span></div>}
          {Number(order.discount_total) > 0 && <div className="flex justify-between text-emerald-700"><span>Discount</span><span>-{formatINR(order.discount_total, 2)}</span></div>}
          <div className="flex justify-between text-base font-black text-slate-900 border-t pt-1.5">
            <span>Invoice Total</span><span>{formatINR(order.grand_total || invoice.total_amount, 2)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
