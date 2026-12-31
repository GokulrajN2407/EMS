import { useState, useEffect, useRef, forwardRef } from 'react';
import DynamicInvoiceHeader from './DynamicInvoiceHeader';
import { defaultBankDetails } from '../data/companyConfig';

// ── Number to Words (Indian Rupees) ─────────────────────────────
export const numberToWords = (num) => {
  if (!num || isNaN(num)) return '';
  const ones = ['','One','Two','Three','Four','Five','Six','Seven','Eight','Nine',
    'Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'];
  const tens = ['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];

  const convert = (n) => {
    if (n < 20) return ones[n];
    if (n < 100) return tens[Math.floor(n/10)] + (n%10 ? ' ' + ones[n%10] : '');
    if (n < 1000) return ones[Math.floor(n/100)] + ' Hundred' + (n%100 ? ' and ' + convert(n%100) : '');
    if (n < 100000) return convert(Math.floor(n/1000)) + ' Thousand' + (n%1000 ? ' ' + convert(n%1000) : '');
    if (n < 10000000) return convert(Math.floor(n/100000)) + ' Lakh' + (n%100000 ? ' ' + convert(n%100000) : '');
    return convert(Math.floor(n/10000000)) + ' Crore' + (n%10000000 ? ' ' + convert(n%10000000) : '');
  };

  const rupees = Math.floor(num);
  const paise = Math.round((num - rupees) * 100);
  let result = convert(rupees) + ' Rupees';
  if (paise > 0) result += ' and ' + convert(paise) + ' Paise';
  return result + ' Only';
};

// ── Format Date ─────────────────────────────────────────────────
export const formatDate = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

// ── Image Source Helper ─────────────────────────────────────────
const backendUrl = import.meta.env.VITE_API_URL?.replace('/api', '') || (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') ? 'http://localhost:5006' : 'https://api.thesmgroups.com');
export const getSignatureUrl = (sig, updatedAt) => {
  if (!sig) return '';
  let url = sig;
  if (sig.startsWith('blob:') || sig.startsWith('data:')) {
    return sig;
  }
  if (sig.startsWith('http://') || sig.startsWith('https://')) {
    url = sig;
  } else if (sig.startsWith('/uploads') || sig.startsWith('uploads/')) {
    url = `${backendUrl}${sig.startsWith('/') ? '' : '/'}${sig}`;
  } else {
    url = import.meta.env.BASE_URL + sig.replace(/^\//, '');
  }
  if (updatedAt) {
    const t = new Date(updatedAt).getTime();
    if (!isNaN(t)) {
      url += (url.includes('?') ? '&' : '?') + `t=${t}`;
    }
  }
  return url;
};

// ── Build unified template props from a saved invoice/quotation ─
export const buildInvoiceTemplateProps = (doc, company) => {
  if (!doc) return {};
  const tax = Number(doc.tax) || 0;
  const grandTotal = Number(doc.grandTotal) || 0;
  const totalTaxable = Number(
    doc.taxableValue > 0
      ? doc.taxableValue
      : (doc.subtotal > 0 ? doc.subtotal : Math.max(0, grandTotal - tax))
  ) || 0;
  const halfTax = Number((tax / 2).toFixed(2));
  const fallbackBank =
    company?.bankDetails && company.bankDetails.accountNumber
      ? company.bankDetails
      : defaultBankDetails;

  return {
    company,
    companyPhone: doc.companyPhone || company?.phone || '',
    documentType: doc.type || 'invoice',
    invoiceNumber: doc.invoiceNumber || '',
    invoiceDate: doc.invoiceDate || doc.createdAt,
    createdAtTime: doc.createdAt ? new Date(doc.createdAt) : null,
    challanNumber: doc.challanNumber || '',
    challanDate: doc.challanDate || '',
    courierName: doc.courierName || '',
    trackingId: doc.trackingId || '',
    qtyLabel: doc.qtyLabel || 'Qty',
    customerName: doc.customerName || '',
    customerAddress: doc.customerAddress || '',
    customerPhone: doc.customerPhone || '',
    placeOfSupply: doc.placeOfSupply || 'Tamil Nadu',
    customerIdNumber: doc.customerIdNumber || '',
    items: (doc.items || []).map((i) => {
      const qty = Number(i.qty !== undefined && i.qty !== null ? i.qty : (i.quantity !== undefined && i.quantity !== null ? i.quantity : 1)) || 1;
      const lineTotal = Number(i.total !== undefined && i.total !== null ? i.total : (i.amount !== undefined && i.amount !== null ? i.amount : 0)) || 0;
      let rate = Number(i.price !== undefined && i.price !== null ? i.price : (i.rate !== undefined && i.rate !== null ? i.rate : (i.unitPrice !== undefined ? i.unitPrice : 0))) || 0;
      if (rate === 0 && lineTotal > 0) rate = lineTotal / qty;
      if (rate === 0 && lineTotal === 0 && (doc.items?.length || 1) === 1 && grandTotal > 0) rate = grandTotal / qty;
      return {
        productName: i.name || i.productName || i.description || '',
        hsnCode: i.hsnCode || doc.hsnCode || '7321',
        qty,
        rate,
        gstPercent: Number(
          doc.taxRate !== undefined && doc.taxRate !== null
            ? doc.taxRate
            : (i.gstPercent || 0)
        )
      };
    }),
    totalTaxableAmount: totalTaxable,
    totalGSTAmount: tax,
    halfGST: halfTax,
    discountAmount: Number(doc.discount) || 0,
    grandTotal,
    advanceAmount: Number(doc.advanceAmount) || 0,
    codAmount: Number(doc.codAmount) || 0,
    remainingLabel: doc.remainingLabel || 'Remaining Unpaid',
    displayAmountInWords: doc.amountInWords || (grandTotal > 0 ? numberToWords(grandTotal).toUpperCase() : ''),
    bankDetails:
      doc.bankDetails && doc.bankDetails.accountNumber
        ? doc.bankDetails
        : fallbackBank
  };
};

// ── REUSABLE A4 INVOICE TEMPLATE VIEW ──────────────────────────
const InvoiceA4Template = forwardRef(({
  id,
  company,
  companyPhone,
  documentType = 'invoice',
  invoiceNumber = '',
  invoiceDate = '',
  createdAtTime,
  challanNumber = '',
  challanDate = '',
  courierName = '',
  trackingId = '',
  qtyLabel = 'Qty',
  customerName = '',
  customerAddress = '',
  customerPhone = '',
  placeOfSupply = '',
  customerIdNumber = '',
  items = [],
  totalTaxableAmount = 0,
  totalGSTAmount = 0,
  halfGST = 0,
  discountAmount = 0,
  grandTotal = 0,
  advanceAmount = 0,
  codAmount = 0,
  remainingLabel = 'Remaining Unpaid',
  displayAmountInWords = '',
  bankDetails,
  scale = 1
}, ref) => {
  const isInterState = Boolean(placeOfSupply && placeOfSupply.trim().toLowerCase() !== 'tamil nadu');
  const localDocRef = useRef(null);
  const [docHeight, setDocHeight] = useState(1123);

  const handleAssignRef = (el) => {
    localDocRef.current = el;
    if (typeof ref === 'function') ref(el);
    else if (ref) ref.current = el;
  };

  useEffect(() => {
    const el = localDocRef.current;
    if (!el) return;

    const measure = () => {
      if (el) {
        const h = Math.max(1123, el.scrollHeight || el.offsetHeight || 1123);
        setDocHeight(h);
      }
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [items, company, bankDetails, customerName, documentType, grandTotal, totalTaxableAmount]);

  const content = (
    <div
      id={id}
      ref={handleAssignRef}
      className="w-[794px] h-[1123px] max-h-[1123px] overflow-hidden bg-white border border-black p-4 text-sm flex flex-col justify-between relative"
      style={{
        width: '794px',
        height: '1123px',
        maxHeight: '1123px',
        transform: scale !== 1 ? `scale(${scale})` : 'none',
        transformOrigin: 'top left',
        flexShrink: 0,
        margin: '0',
        boxSizing: 'border-box',
        backgroundColor: '#ffffff',
        color: '#000000',
        fontFamily: "'Inter', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif"
      }}
    >
      <DynamicInvoiceHeader company={company} companyPhone={companyPhone} />

      <div 
        className="border border-black text-center py-2 mb-4 text-white font-bold"
        style={
          company?.name === 'THE SRI TECH ENGINEERING'
            ? { background: 'linear-gradient(to right, #dc2626, #000000)' }
            : company?.name === 'MBK TECHNOLOGY'
            ? { background: 'linear-gradient(to right, #f97316, #dc2626)' }
            : company?.name === 'OPTIME'
            ? { background: 'linear-gradient(to right, #1e3a8a, #3b82f6)' }
            : company?.name === 'WINKBENCH'
            ? { background: 'linear-gradient(to right, #1e3a8a, #6b7280)' }
            : company?.name === 'PAVECH'
            ? { background: 'linear-gradient(to right, #0d9488, #16a34a)' }
            : { backgroundColor: company?.themeColor || '#d60000' }
        }
      >
        <h2 className="text-2xl font-bold tracking-widest uppercase">
          {documentType === 'quotation' ? 'QUOTATION' : 'TAX INVOICE'}
        </h2>
      </div>

      {/* Customer Details */}
      <div className="grid grid-cols-2 border border-black mb-4">
        <div className="border-r border-black">
          <div className="bg-slate-100 p-2 font-bold border-b border-black">
            {documentType === 'quotation' ? 'Quotation For (Bill To):' : 'Invoice On (Bill To):'}
          </div>
          <div className="p-2 space-y-1">
            <p><span className="font-semibold">Name:</span> <span className="font-bold uppercase">{customerName ? customerName.toUpperCase() : '—'}</span></p>
            <p><span className="font-semibold">Address:</span> {customerAddress || '—'}</p>
            <p><span className="font-semibold">Phone:</span> {customerPhone || '—'}</p>
            {Boolean(customerIdNumber && customerIdNumber.trim() && customerIdNumber.trim() !== '—' && customerIdNumber.trim() !== '-') && (
              <p><span className="font-semibold">GSTIN:</span> {customerIdNumber.trim()}</p>
            )}
            <p><span className="font-semibold">Place Of Supply:</span> {placeOfSupply || '—'}</p>
          </div>
        </div>

        <div>
          <div className="bg-slate-100 p-2 font-bold border-b border-black">
            {documentType === 'quotation' ? 'Quotation Details:' : 'Invoice Details:'}
          </div>
          <div className="grid grid-cols-2 p-2 gap-y-2">
            <p className="font-semibold">{documentType === 'quotation' ? 'Quotation' : 'Invoice'} No:</p>
            <p className="font-bold">{invoiceNumber || 'Auto'}</p>

            <p className="font-semibold">Date:</p>
            <p>{formatDate(invoiceDate)}</p>

            <p className="font-semibold">Time:</p>
            <p>{createdAtTime ? createdAtTime.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }) : ''}</p>

            {courierName && (
              <>
                <p className="font-semibold">Courier:</p>
                <p className="font-bold">{courierName}</p>
              </>
            )}
            {trackingId && (
              <>
                <p className="font-semibold">Tracking ID:</p>
                <p className="font-bold">{trackingId}</p>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Items Table */}
      <table className="w-full border-collapse border border-black mb-4">
        <thead>
          <tr 
            className="text-white"
            style={
              company?.name === 'THE SRI TECH ENGINEERING'
                ? { background: 'linear-gradient(to right, #dc2626, #000000)' }
                : company?.name === 'MBK TECHNOLOGY'
                ? { background: 'linear-gradient(to right, #f97316, #dc2626)' }
                : company?.name === 'OPTIME'
                ? { background: 'linear-gradient(to right, #1e3a8a, #3b82f6)' }
                : company?.name === 'WINKBENCH'
                ? { background: 'linear-gradient(to right, #1e3a8a, #6b7280)' }
                : company?.name === 'PAVECH'
                ? { background: 'linear-gradient(to right, #0d9488, #16a34a)' }
                : { backgroundColor: company?.themeColor || '#991b1b' }
            }
          >
            <th className="border border-black p-2 text-center w-10">S.No</th>
            <th className="border border-black p-2 text-center">Product Name</th>
            <th className="border border-black p-2 text-center w-16">HSN Code</th>
            <th className="border border-black p-2 text-center w-10">{qtyLabel || 'Qty'}</th>
            <th className="border border-black p-2 text-center w-24">Taxable Rate</th>
            <th className="border border-black p-2 text-center w-12">GST</th>
            <th className="border border-black p-2 text-center w-24">GST Amount</th>
            <th className="border border-black p-2 text-center w-24">Total Value</th>
          </tr>
        </thead>
        <tbody>
          {(items || []).map((item, index) => {
            const qty = Number(item.qty) || 0;
            const rate = Number(item.rate || item.price) || 0;
            const gstRate = Number(item.gstPercent) || 0;
            const totVal = rate * qty;
            const taxVal = gstRate > 0 ? Number((totVal / (1 + gstRate / 100)).toFixed(2)) : totVal;
            const gstVal = Number((totVal - taxVal).toFixed(2));
            const unitTaxable = qty > 0 ? Number((taxVal / qty).toFixed(2)) : taxVal;
            return (
              <tr key={index} className="h-10">
                <td className="border-l border-r border-black p-2 text-center">{index + 1}</td>
                <td className="border-l border-r border-black p-2 font-medium">{item.productName || item.name || '—'}</td>
                <td className="border-l border-r border-black p-2 text-center">{item.hsnCode || '—'}</td>
                <td className="border-l border-r border-black p-2 text-center">{item.qty}</td>
                <td className="border-l border-r border-black p-2 text-right whitespace-nowrap">₹ {unitTaxable.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td className="border-l border-r border-black p-2 text-center">{gstRate}%</td>
                <td className="border-l border-r border-black p-2 text-right whitespace-nowrap">₹ {gstVal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td className="border-l border-r border-black p-2 text-right font-bold whitespace-nowrap">₹ {taxVal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
              </tr>
            );
          })}
          {Array.from({ length: Math.max(0, Math.min(2, 3 - (items?.length || 0))) }).map((_, idx) => (
            <tr key={`empty-${idx}`} className="h-7">
              <td className="border-l border-r border-black p-2"></td>
              <td className="border-l border-r border-black p-2"></td>
              <td className="border-l border-r border-black p-2"></td>
              <td className="border-l border-r border-black p-2"></td>
              <td className="border-l border-r border-black p-2"></td>
              <td className="border-l border-r border-black p-2"></td>
              <td className="border-l border-r border-black p-2"></td>
              <td className="border-l border-r border-black p-2"></td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Summary Grid */}
      <div className="grid grid-cols-2 border border-black mb-2 flex-grow-0">
        <div className="border-r border-black p-4 flex flex-col justify-between">
          <div>
            <h3 className="font-bold text-gray-700">Amount In Words</h3>
            <p className="font-semibold text-xs leading-relaxed">{displayAmountInWords || (grandTotal > 0 ? numberToWords(grandTotal).toUpperCase() : 'ZERO RUPEES ONLY')}</p>
          </div>
          <div className="mt-6">
            <h3 className="text-base font-bold text-gray-700 mb-2">Bank Details</h3>
            <div className="flex items-center justify-between gap-3">
              <table className="text-xs flex-1" style={{ borderCollapse: 'collapse' }}>
                <tbody>
                  <tr>
                    <td className="font-semibold pr-2 py-0.5 whitespace-nowrap align-top">Account Name</td>
                    <td className="pr-2 py-0.5 align-top">:</td>
                    <td className="py-0.5 align-top">{bankDetails?.accountName || defaultBankDetails.accountName}</td>
                  </tr>
                  <tr>
                    <td className="font-semibold pr-2 py-0.5 whitespace-nowrap align-top">Bank Name</td>
                    <td className="pr-2 py-0.5 align-top">:</td>
                    <td className="py-0.5 align-top">{bankDetails?.bankName || defaultBankDetails.bankName}</td>
                  </tr>
                  <tr>
                    <td className="font-semibold pr-2 py-0.5 whitespace-nowrap align-top">Account Number</td>
                    <td className="pr-2 py-0.5 align-top">:</td>
                    <td className="py-0.5 align-top">{bankDetails?.accountNumber || defaultBankDetails.accountNumber}</td>
                  </tr>
                  <tr>
                    <td className="font-semibold pr-2 py-0.5 whitespace-nowrap align-top">IFSC Code</td>
                    <td className="pr-2 py-0.5 align-top">:</td>
                    <td className="py-0.5 align-top">{bankDetails?.ifscCode || defaultBankDetails.ifscCode}</td>
                  </tr>
                  {(bankDetails?.branchName || defaultBankDetails.branchName) && (
                    <tr>
                      <td className="font-semibold pr-2 py-0.5 whitespace-nowrap align-top">Branch Name</td>
                      <td className="pr-2 py-0.5 align-top">:</td>
                      <td className="py-0.5 align-top">{bankDetails?.branchName || defaultBankDetails.branchName}</td>
                    </tr>
                  )}
                </tbody>
              </table>
              {company?.upiQr && (
                <div className="flex flex-col items-center justify-center p-1.5 bg-white border border-slate-300 rounded shadow-xs flex-shrink-0 self-center">
                  <img 
                    key={`upi-${company._id || company.id || ''}-${company.updatedAt || ''}`}
                    src={getSignatureUrl(company.upiQr, company.updatedAt)} 
                    alt="UPI QR Code" 
                    className="w-20 h-20 object-contain" 
                    crossOrigin="anonymous"
                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                  />
                  <span className="text-[9px] font-bold text-slate-700 tracking-wider uppercase mt-1">Scan & Pay</span>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="p-0">
          {(() => {
            const sumTaxAndBase = Number(totalTaxableAmount || 0) + Number(totalGSTAmount || 0);
            const rawSum = (Number(discountAmount || 0) > 0 && Math.abs(sumTaxAndBase - Number(grandTotal || 0)) > 1)
              ? sumTaxAndBase - Number(discountAmount || 0)
              : sumTaxAndBase;
            const roundedTotal = Math.round(Number(grandTotal || 0));
            const roundOff = Number((roundedTotal - rawSum).toFixed(2));
            return (
              <>
                <div className="flex justify-between p-2 border-b border-black">
                  <span className="font-semibold">Taxable Amount</span>
                  <span>₹ {Number(totalTaxableAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                </div>
                <div className="flex justify-between p-2 border-b border-black">
                  <span className="font-semibold">CGST @ 9%</span>
                  <span>{isInterState ? '-' : `₹ ${Number(halfGST || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</span>
                </div>
                <div className="flex justify-between p-2 border-b border-black">
                  <span className="font-semibold">SGST @ 9%</span>
                  <span>{isInterState ? '-' : `₹ ${Number(halfGST || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</span>
                </div>
                <div className="flex justify-between p-2 border-b border-black">
                  <span className="font-semibold">IGST @ 18%</span>
                  <span>{isInterState ? `₹ ${Number(totalGSTAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '-'}</span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between p-2 border-b border-black text-green-700 font-semibold">
                    <span>Discount</span>
                    <span>-₹ {Number(discountAmount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                  </div>
                )}
                <div className="flex justify-between p-2 border-b border-black">
                  <span className="font-semibold">Total</span>
                  <span>₹ {rawSum.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                </div>
                <div className="flex justify-between p-2 border-b border-black">
                  <span className="font-semibold">Round Off</span>
                  <span>{roundOff >= 0 ? roundOff.toFixed(2) : roundOff.toFixed(2)}</span>
                </div>
                <div className="flex justify-between p-3 bg-slate-100 font-bold text-lg">
                  <span>Grand Total</span>
                  <span className="text-red-700">₹ {roundedTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                </div>
              </>
            );
          })()}
          {advanceAmount > 0 && (
            <>
              <div className="flex justify-between p-2 border-t border-black text-emerald-700 font-semibold">
                <span>Advance Paid</span>
                <span>-₹ {Number(advanceAmount).toFixed(2)}</span>
              </div>
              <div className="flex justify-between p-2.5 border-t border-black bg-amber-50 font-bold text-base">
                <span>{remainingLabel}</span>
                <span className="text-amber-800">₹ {Number(codAmount).toFixed(2)}</span>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Jurisdiction Notice (Right below the container box) */}
      <div className="text-sm text-slate-900 mb-2">
        Subject to <strong className="font-extrabold">SALEM</strong> Jurisdiction only.
      </div>

      <div className="flex-grow"></div>

      {/* Signatures */}
      <div className="flex justify-between items-end mt-2 pt-1">
        {/* Customer Signature Block */}
        <div className="w-48 text-center flex flex-col items-center">
          <div className="h-12 w-full"></div>
          <div className="w-full border-t-2 border-black pt-1.5 font-bold">
            <span className="text-xs uppercase tracking-wider">Customer Signature</span>
          </div>
        </div>

        {/* Authorized Signature Block */}
        <div className="w-48 text-center flex flex-col items-center">
          <div className="h-12 w-full flex items-center justify-center">
            {company?.signature ? (
              <img 
                key={`sig-${company._id || company.id || ''}-${company.updatedAt || ''}`}
                src={getSignatureUrl(company.signature, company.updatedAt)} 
                alt="Authorized Signature" 
                className="h-12 max-h-12 object-contain" 
                crossOrigin="anonymous"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            ) : null}
          </div>
          <div className="w-full border-t-2 border-black pt-1.5 font-bold">
            <span className="text-xs uppercase tracking-wider">Authorized Signature</span>
          </div>
        </div>
      </div>
    </div>
  );

  if (scale !== 1) {
    return (
      <div
        className="invoice-a4-scaled-wrapper"
        style={{
          width: `${Math.round(794 * scale)}px`,
          height: `${Math.round(docHeight * scale) + 2}px`,
          position: 'relative',
          overflow: 'hidden',
          margin: '0 auto',
          boxShadow: '0 4px 20px rgba(0,0,0,0.12)',
          backgroundColor: '#ffffff',
          borderRadius: '2px',
          flexShrink: 0
        }}
      >
        {content}
      </div>
    );
  }

  return content;
});
InvoiceA4Template.displayName = 'InvoiceA4Template';

export default InvoiceA4Template;

