import { Printer, X } from 'lucide-react';
import TaxInvoiceView from './TaxInvoiceView';

export default function InvoiceModal({ data, onClose }) {
  if (!data) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-3xl w-full p-6 max-h-[92vh] overflow-y-auto space-y-4">
        <div className="flex justify-between items-center no-print">
          <button type="button" onClick={() => window.print()} className="bg-slate-900 text-white px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5">
            <Printer className="w-4 h-4" /> Print / Save PDF Tax Invoice
          </button>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg bg-slate-100"><X className="w-5 h-5" /></button>
        </div>
        <TaxInvoiceView invoice={data.invoice} order={data.order} items={data.items} site={data.site} />
      </div>
    </div>
  );
}
