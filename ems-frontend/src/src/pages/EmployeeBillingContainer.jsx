import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import API from '../services/api';
import LogoSpinner from '../components/LogoSpinner';
import { useAuth } from '../context/AuthContext';
import Modal from '../components/common/Modal';
import ProofMediaViewerModal from '../components/ProofMediaViewerModal';
import toast from 'react-hot-toast';
import { 
  ExternalLink, 
  RefreshCw, 
  AlertCircle,
  ShieldAlert,
  ArrowLeft,
  ClipboardList
} from 'lucide-react';

const EmployeeBillingContainer = ({ type = 'invoices' }) => {
  const { user } = useAuth();
  const [ssoUrl, setSsoUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [iframeLoading, setIframeLoading] = useState(true);
  const [iframeSlow, setIframeSlow] = useState(false);
  const [error, setError] = useState(null);
  const iframeRef = useRef(null);
  const [reqOpen, setReqOpen] = useState(false);
  const [fromInvoice, setFromInvoice] = useState(false);
  const [productsList, setProductsList] = useState([]);
  const [invoicesList, setInvoicesList] = useState([]);
  const [myRequirements, setMyRequirements] = useState([]);
  const [showReqStatus, setShowReqStatus] = useState(false);
  const [viewProofOrder, setViewProofOrder] = useState(null);
  const [savingReq, setSavingReq] = useState(false);
  const [reqForm, setReqForm] = useState({
    customerName: '',
    phone: '',
    address: '',
    placeOfSupply: 'Tamil Nadu',
    invoiceNumber: '',
    productId: '',
    productName: '',
    sku: '',
    qty: 1,
    unitPrice: 0,
    requirementDate: new Date().toISOString().split('T')[0]
  });

  const matchProductFromInvoice = (list, skuVal, nameVal) => {
    if (!Array.isArray(list) || list.length === 0) return null;
    const rawSku = String(skuVal || '').trim().toLowerCase();
    const rawName = String(nameVal || '').trim().toLowerCase();
    const modelMatch =
      rawName.match(/\bm\s*\d+\b/i)?.[0]?.replace(/\s+/g, '') ||
      rawSku.match(/\bm\s*\d+\b/i)?.[0]?.replace(/\s+/g, '');

    return list.find((p) => {
      const pSku = String(p.sku || p.barcode || p.modelCode || '').trim().toLowerCase();
      const pName = String(p.name || '').trim().toLowerCase();
      if (rawSku && pSku && pSku === rawSku) return true;
      if (rawName && pName && (pName === rawName || pName.includes(rawName) || rawName.includes(pName))) return true;
      if (modelMatch && (pSku === modelMatch || pName.includes(modelMatch))) return true;
      return false;
    }) || null;
  };

  const isSalesOrDhanush = 
    user?.role === 'admin' || 
    (user?.department || '').toLowerCase().includes('sales') || 
    (user?.department || '').toLowerCase().includes('marketing') || 
    (user?.department || '').toLowerCase().includes('mechanical') || 
    (user?.department || '').toLowerCase().includes('account') || 
    (user?.designation || '').toLowerCase().includes('mechanical') || 
    (user?.designation || '').toLowerCase().includes('account') || 
    (user?.name || '').toLowerCase().includes('samaraj') || 
    user?.employeeId === 'TSMG006' || 
    user?.staffId === 'TSMG006' ||
    user?.employeeId === 'TSMG018' ||
    user?.staffId === 'TSMG018' ||
    user?.employeeId === 'TSMG025' ||
    user?.staffId === 'TSMG025';

  const isQuotations = type === 'quotations';
  const isPayslips = type === 'payslips';
  const target = isPayslips ? 'payslips' : (isQuotations ? 'quotations' : 'invoices');
  const hasAccess = isPayslips ? Boolean(user) : isSalesOrDhanush;
  const label = isPayslips ? 'Payslips' : (isQuotations ? 'Quotations' : 'Invoices');

  const fetchSsoUrl = async () => {
    if (!hasAccess) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError(null);
      setIframeLoading(true);

      const res = await API.get(`/employees/billing-portal-url?target=${target}`);
      if (res.data?.ssoUrl) {
        setSsoUrl(res.data.ssoUrl);
      } else {
        throw new Error(res.data?.message || 'Billing portal did not return an authenticated session.');
      }
    } catch (err) {
      let errMsg = err.response?.data?.message || err.message || 'Unable to connect to Billing Portal';
      if (typeof errMsg === 'string' && (errMsg.includes('502') || errMsg.includes('Bad Gateway') || errMsg.includes('<html'))) {
        errMsg = 'The Billing System backend is currently offline or unreachable (502 Bad Gateway). Please ensure billing-backend is running.';
      }
      setError(errMsg);
    } finally {
      setLoading(false);
    }
  };

  const fetchMyRequirements = async () => {
    if (type !== 'invoices' || !hasAccess) return;
    try {
      const res = await API.get('/commerce/my-requirements');
      setMyRequirements(res.data?.orders || []);
    } catch {
      try {
        if (user?.role === 'admin') {
          const fallback = await API.get('/commerce/orders');
          setMyRequirements(fallback.data?.orders || []);
        }
      } catch {}
    }
  };

  useEffect(() => {
    fetchSsoUrl();
    if (type === 'invoices' && hasAccess) {
      fetchMyRequirements();
      API.get('/products?limit=1000')
        .then((pRes) => {
          const arr = Array.isArray(pRes.data) ? pRes.data : (Array.isArray(pRes.data?.products) ? pRes.data.products : []);
          setProductsList(arr);
        })
        .catch(() => {});
    }
  }, [type, user?.department, user?.employeeId]);

  useEffect(() => {
    if (!ssoUrl || !iframeLoading) {
      setIframeSlow(false);
      return;
    }
    const timer = setTimeout(() => setIframeSlow(true), 7000);
    return () => clearTimeout(timer);
  }, [ssoUrl, iframeLoading]);

  const postStatusesToIframe = (orders = myRequirements) => {
    try {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      const statuses = {};
      orders.forEach((ord) => {
        const key = String(ord.invoiceNumber || ord.orderNumber || '').trim();
        if (key) {
          statuses[key] = {
            orderId: ord._id,
            stage: ord.fulfillmentStage || 'Requirement',
            proofStockPhoto: ord.proofStockPhoto || '',
            shippingLabelUrl: ord.shippingLabelUrl || '',
            courierPartner: ord.packingDetails?.courierPartner || '',
            awbNumber: ord.packingDetails?.awbNumber || '',
          };
        }
      });
      win.postMessage({ type: 'REQUIREMENT_STATUS_MAP', statuses }, '*');
    } catch {}
  };

  useEffect(() => {
    postStatusesToIframe(myRequirements);
  }, [myRequirements]);

  useEffect(() => {
    if (type !== 'invoices' || !hasAccess) return;
    const onFocus = () => fetchMyRequirements();
    window.addEventListener('focus', onFocus);
    const interval = setInterval(fetchMyRequirements, 15000);
    return () => {
      window.removeEventListener('focus', onFocus);
      clearInterval(interval);
    };
  }, [type, hasAccess]);

  useEffect(() => {
    const handleMessage = (event) => {
      if (!event?.data) return;
      if (event.data.type === 'INVOICE_LIST' && Array.isArray(event.data.invoices)) {
        setInvoicesList(event.data.invoices);
        return;
      }
      if (event.data.type !== 'RAISE_REQUIREMENT') return;
      const inv = event.data.invoice || event.data.payload || {};
      const matchedProduct = matchProductFromInvoice(productsList, inv.sku, inv.productName);
      fetchMyRequirements();
      setReqForm({
        invoiceNumber: inv.invoiceNumber || inv.invoiceNo || '',
        customerName: inv.customerName || '',
        phone: inv.phone || inv.customerPhone || '',
        address: inv.address || inv.customerAddress || '',
        placeOfSupply: inv.placeOfSupply || 'Tamil Nadu',
        productId: matchedProduct?._id || '',
        productName: inv.productName || matchedProduct?.name || '',
        sku: matchedProduct?.sku || inv.sku || '',
        qty: Number(inv.qty) || 1,
        unitPrice: Number(inv.unitPrice) || matchedProduct?.price || 0,
        requirementDate: new Date().toISOString().split('T')[0],
      });
      setFromInvoice(true);
      setReqOpen(true);
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [productsList]);

  useEffect(() => {
    if (!reqOpen || invoicesList.length > 0) return;
    API.get('/invoices')
      .then((res) => {
        const list = Array.isArray(res.data) ? res.data : res.data?.invoices || res.data?.data || [];
        setInvoicesList(list);
      })
      .catch(() => {});
  }, [reqOpen, invoicesList.length]);

  const handleOpenExternal = () => {
    if (ssoUrl) {
      window.open(ssoUrl, '_blank', 'noopener,noreferrer');
    }
  };

  if (!hasAccess) {
    return (
      <div className="max-w-xl mx-auto py-16 px-4 animate-fade-in text-center space-y-6">
        <div className="w-20 h-20 rounded-3xl bg-rose-50 border border-rose-200 flex items-center justify-center mx-auto text-[#DC2C2B] shadow-sm">
          <ShieldAlert className="w-10 h-10" />
        </div>
        <div className="space-y-2">
          <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-rose-100 text-[#DC2C2B]">
            Sales Portal Restricted
          </span>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight">
            Authorized Personnel Only
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed max-w-md mx-auto">
            Invoices and Quotations management is exclusively configured for staff belonging to the 
            <strong className="text-slate-800"> Sales And Marketing </strong> department and authorized executives.
          </p>
        </div>
        <div className="pt-2">
          <Link
            to="/employee"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-sm transition-all hover:scale-105"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to Workspace Dashboard</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full animate-fade-in pb-2">
      {/* Main Embedded Container */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden relative flex flex-col h-[calc(100vh-5.5rem)] min-h-[700px]">
        
        {/* Error State */}
        {error ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 shadow-sm">
              <AlertCircle className="w-8 h-8" />
            </div>
            <div className="max-w-md space-y-1">
              <h3 className="text-base font-bold text-slate-900">Unable to load Billing Portal</h3>
              <p className="text-xs text-slate-600 leading-relaxed">{error}</p>
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={fetchSsoUrl}
                className="btn-primary text-xs flex items-center gap-2"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry Connection</span>
              </button>
              {ssoUrl && (
                <button
                  onClick={handleOpenExternal}
                  className="btn-secondary text-xs flex items-center gap-2"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Try Opening in New Tab</span>
                </button>
              )}
            </div>
          </div>
        ) : loading ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 space-y-3">
            <LogoSpinner label={`Authenticating ${label} Gateway...`} />
            <p className="text-xs text-slate-500 font-medium">Securing session for {user?.name || 'staff member'}...</p>
          </div>
        ) : ssoUrl ? (
          <div className="w-full h-full flex flex-col flex-1">
            <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <span className="text-xs font-bold text-slate-800">
                {label} Portal — Live Sync ({user?.role === 'admin' ? 'Admin' : 'Staff'})
              </span>
              <div className="flex items-center gap-2">
                {type === 'invoices' && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowReqStatus((v) => !v);
                        fetchMyRequirements();
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-lg border transition-colors cursor-pointer ${
                        showReqStatus
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-200'
                      }`}
                    >
                      <span>📦 Raised Requirements ({myRequirements.length})</span>
                    </button>
                )}
                <button
                  type="button"
                  onClick={fetchSsoUrl}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenExternal}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-lg bg-slate-900 hover:bg-slate-800 text-white transition-colors cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open in New Tab</span>
                </button>
              </div>
            </div>
            {type === 'invoices' && showReqStatus && (
              <div className="bg-amber-50/70 border-b border-amber-200 px-4 py-3 max-h-56 overflow-y-auto shrink-0">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-extrabold text-amber-950 uppercase tracking-wide">
                    Raised Inventory Requirements &amp; Courier Dispatch Status ({myRequirements.length})
                  </span>
                  <div className="flex items-center gap-2">
                    <Link to="/employee/couriers" className="text-[11px] font-bold text-indigo-700 hover:underline">
                      Open Couriers Page →
                    </Link>
                    <button type="button" onClick={() => setShowReqStatus(false)} className="text-xs font-bold text-slate-600 hover:text-slate-900">
                      Hide
                    </button>
                  </div>
                </div>
                {myRequirements.length === 0 ? (
                  <p className="text-xs text-slate-600">No requirements raised yet. Click &quot;Raise Req&quot; on any invoice row below.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                    {myRequirements.map((ord) => {
                      const stage = ord.fulfillmentStage || 'Requirement';
                      const item = ord.items?.[0] || {};
                      const badge =
                        stage === 'Delivered'
                          ? { cls: 'bg-emerald-100 text-emerald-900 border-emerald-300', label: '✅ Delivered' }
                          : stage === 'InTransit'
                          ? { cls: 'bg-violet-100 text-violet-900 border-violet-300', label: `🚚 Transit${ord.packingDetails?.awbNumber ? ` (${ord.packingDetails.awbNumber})` : ''}` }
                          : stage === 'ReadyToPickup'
                          ? { cls: 'bg-indigo-100 text-indigo-900 border-indigo-300', label: '📦 Ready to Pickup' }
                          : stage === 'ProofUploaded'
                          ? { cls: 'bg-blue-100 text-blue-900 border-blue-300', label: '📦 Ready for Add Courier' }
                          : { cls: 'bg-amber-100 text-amber-900 border-amber-300', label: '⏳ Pending (Wait for Upload Proof)' };
                      return (
                        <div key={ord._id} className="bg-white rounded-xl border border-slate-200 p-2.5 text-xs space-y-1 shadow-2xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold text-slate-900">{ord.invoiceNumber || ord.orderNumber}</span>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${badge.cls}`}>{badge.label}</span>
                          </div>
                          <p className="font-semibold text-slate-800 truncate">{ord.customerName} {ord.phone ? `(${ord.phone})` : ''}</p>
                          <p className="text-[11px] text-slate-600 truncate">{item.productName || 'Stove'} × {item.qty || 1}</p>
                          <div className="flex items-center gap-2 pt-0.5 flex-wrap">
                            {(ord.proofStockPhoto || (ord.proofMedia && ord.proofMedia.length > 0)) && (
                              <button
                                type="button"
                                onClick={() => setViewProofOrder(ord)}
                                className="text-[10px] font-bold text-blue-700 hover:underline cursor-pointer"
                              >
                                View Proof ({(ord.proofMedia && ord.proofMedia.length > 0 ? ord.proofMedia : [ord.proofStockPhoto]).filter(Boolean).length})
                              </button>
                            )}
                            {ord.shippingLabelUrl && (
                              <a href={`https://api.thesmgroups.com${ord.shippingLabelUrl}`} target="_blank" rel="noopener noreferrer" className="text-[10px] font-bold text-violet-700 hover:underline">
                                View Courier Label
                              </a>
                            )}
                            {ord.packingDetails?.courierPartner && (
                              <span className="text-[10px] text-slate-700 font-semibold">
                                Courier: {ord.packingDetails.courierPartner}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
            <div className="w-full h-full relative flex-1">
              {iframeLoading && (
                <div className="absolute inset-0 z-10 bg-white/95 backdrop-blur-xs flex flex-col items-center justify-center space-y-3 p-6 text-center">
                  <LogoSpinner label={`Loading ${label} Dashboard...`} />
                  <span className="text-xs text-slate-600 font-medium">Rendering documents...</span>
                  {iframeSlow && (
                    <div className="pt-2 space-y-2 max-w-sm">
                      <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 font-medium">
                        Billing portal embedding may be blocked by Hostinger frame headers. You can open it directly in a new tab:
                      </p>
                      <button
                        type="button"
                        onClick={handleOpenExternal}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open {label} in New Tab</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
              <iframe
                ref={iframeRef}
                src={ssoUrl}
                title={`THE SM GROUPS ${label} Portal`}
                className="w-full h-full border-0 bg-white"
                allow="clipboard-write; fullscreen"
                onLoad={() => {
                  setIframeLoading(false);
                  setIframeSlow(false);
                  postStatusesToIframe(myRequirements);
                }}
              />
            </div>
          </div>
        ) : null}
      </div>

      <Modal isOpen={reqOpen} onClose={() => setReqOpen(false)} title="Confirm & Raise Requirement to Inventory">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!reqForm.customerName.trim()) {
              toast.error('Customer Name is required');
              return;
            }
            const finalPayload = {
              ...reqForm,
              productName: reqForm.productName?.trim() || 'Stove Order',
            };
            try {
              setSavingReq(true);
              const postRes = await API.post('/commerce/orders/raise-requirement', finalPayload);
              const createdOrder = postRes?.data?.order;
              if (createdOrder?._id) {
                setMyRequirements((prev) => {
                  const filtered = prev.filter((x) => x._id !== createdOrder._id);
                  const next = [createdOrder, ...filtered];
                  postStatusesToIframe(next);
                  return next;
                });
              }
              toast.success('Requirement raised! Status: Pending (Waiting for Inventory Proof).');
              setReqOpen(false);
              setFromInvoice(false);
              fetchMyRequirements();
              setShowReqStatus(true);
              setReqForm({
                customerName: '', phone: '', address: '', placeOfSupply: 'Tamil Nadu',
                invoiceNumber: '', productId: '', productName: '', sku: '', qty: 1, unitPrice: 0,
                requirementDate: new Date().toISOString().split('T')[0]
              });
            } catch (err) {
              toast.error(err.response?.data?.message || 'Failed to raise requirement');
            } finally {
              setSavingReq(false);
            }
          }}
          className="space-y-3"
        >
          {(() => {
            const invKey = String(reqForm.invoiceNumber || '').trim().toLowerCase();
            const phoneDigits = String(reqForm.phone || '').replace(/\D/g, '').slice(-10);
            const existingReq = myRequirements.find((ord) => {
              const ordInv = String(ord.invoiceNumber || ord.orderNumber || '').trim().toLowerCase();
              if (invKey && ordInv && ordInv === invKey) return true;
              const ordPhone = String(ord.phone || '').replace(/\D/g, '').slice(-10);
              if (phoneDigits.length >= 8 && ordPhone === phoneDigits && ['Requirement', 'ProofUploaded'].includes(ord.fulfillmentStage)) return true;
              return false;
            });
            if (!fromInvoice) return null;
            return (
              <>
                {existingReq && (
                  <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-amber-950">
                        ⏳ Already Raised ({existingReq.invoiceNumber || existingReq.orderNumber})
                      </span>
                      <span className="px-2 py-0.5 rounded bg-amber-200 text-amber-950 font-bold text-[10px]">
                        {existingReq.fulfillmentStage === 'Delivered'
                          ? 'Delivered'
                          : existingReq.fulfillmentStage === 'InTransit'
                          ? 'In Transit'
                          : existingReq.fulfillmentStage === 'ProofUploaded'
                          ? 'Ready for Add Courier'
                          : 'Pending (Waiting for Inventory)'}
                      </span>
                    </div>
                    <p className="text-amber-900">
                      This invoice requirement is already sent to Inventory. Duplicate submission is locked.
                    </p>
                  </div>
                )}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Invoice Summary</span>
                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-extrabold text-[11px]">{reqForm.invoiceNumber || 'Invoice'}</span>
                  </div>
                  <p className="font-extrabold text-slate-900 text-sm">{reqForm.customerName} <span className="font-semibold text-slate-600 text-xs">({reqForm.phone || 'No Phone'})</span></p>
                  <p className="text-slate-700">{reqForm.address}{reqForm.placeOfSupply ? ` — ${reqForm.placeOfSupply}` : ''}</p>
                  <div className="pt-1 border-t border-slate-200 flex items-center justify-between font-bold text-slate-900">
                    <span>{reqForm.productName || 'Stove Model'}</span>
                    <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-800">Qty: {reqForm.qty}</span>
                  </div>
                </div>
                {!existingReq && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Urgency / Required Date *</label>
                    <div className="flex gap-1.5 mb-2 flex-wrap">
                      {[
                        { label: 'Today (Urgent)', days: 0 },
                        { label: '1 Day', days: 1 },
                        { label: '2 Days', days: 2 },
                        { label: '3 Days', days: 3 },
                        { label: '5 Days', days: 5 },
                      ].map((opt) => {
                        const d = new Date();
                        d.setDate(d.getDate() + opt.days);
                        const val = d.toISOString().split('T')[0];
                        return (
                          <button
                            key={opt.label}
                            type="button"
                            onClick={() => setReqForm({ ...reqForm, requirementDate: val })}
                            className={`px-2.5 py-1 text-xs font-bold rounded-lg border cursor-pointer ${
                              reqForm.requirementDate === val
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                    <input type="date" required value={reqForm.requirementDate} onChange={(e) => setReqForm({ ...reqForm, requirementDate: e.target.value })} className="w-full p-2 text-xs border border-slate-200 rounded-lg" />
                  </div>
                )}
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setReqOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold cursor-pointer">
                    {existingReq ? 'Close' : 'Cancel'}
                  </button>
                  {existingReq ? (
                    <button
                      type="button"
                      disabled
                      className="px-4 py-2 rounded-xl bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold cursor-not-allowed"
                    >
                      ⏳ {existingReq.fulfillmentStage === 'Requirement' ? 'Pending (Already Raised)' : existingReq.fulfillmentStage}
                    </button>
                  ) : (
                    <button type="submit" disabled={savingReq} className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
                      {savingReq ? 'Raising...' : 'Confirm & Raise Requirement'}
                    </button>
                  )}
                </div>
              </>
            );
          })()}
          {!fromInvoice && (
            <>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Select Invoice *</label>
                {invoicesList.length > 0 ? (
                  <select
                    value=""
                    onChange={(e) => {
                      const inv = invoicesList.find((x) => (x._id || x.invoiceNumber || x.invoiceNo) === e.target.value);
                      if (!inv) return;
                      const firstItem = inv.items?.[0] || {};
                      const matchedProduct = matchProductFromInvoice(productsList, firstItem.sku, firstItem.name || firstItem.productName);
                      setReqForm((prev) => ({
                        ...prev,
                        invoiceNumber: inv.invoiceNumber || inv.invoiceNo || '',
                        customerName: inv.customerName || inv.customer?.name || '',
                        phone: inv.customerPhone || inv.phone || inv.customer?.phone || '',
                        address: inv.customerAddress || inv.address || inv.customer?.address || '',
                        placeOfSupply: inv.placeOfSupply || 'Tamil Nadu',
                        productId: matchedProduct?._id || '',
                        productName: firstItem.name || firstItem.productName || matchedProduct?.name || '',
                        sku: matchedProduct?.sku || firstItem.sku || '',
                        qty: Number(firstItem.qty || firstItem.quantity || 1),
                        unitPrice: Number(firstItem.rate || firstItem.unitPrice || inv.grandTotal || matchedProduct?.price || 0),
                      }));
                      setFromInvoice(true);
                    }}
                    className="w-full p-2.5 text-xs bg-white border border-slate-300 rounded-xl font-semibold text-slate-800"
                  >
                    <option value="">-- Select Invoice --</option>
                    {invoicesList.map((inv) => {
                      const key = inv._id || inv.invoiceNumber || inv.invoiceNo;
                      return (
                        <option key={key} value={key}>
                          {inv.invoiceNumber || inv.invoiceNo} — {inv.customerName || inv.customer?.name || 'Customer'} ({inv.customerPhone || inv.phone || 'No Phone'})
                        </option>
                      );
                    })}
                  </select>
                ) : (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-950 font-medium">
                    Click the green <strong>Raise Req</strong> button on any invoice row (e.g. <strong>INV129</strong>) in the table below to select that invoice automatically.
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Requirement Date / Urgency *</label>
                <div className="flex gap-1.5 mb-2 flex-wrap">
                  {[
                    { label: 'Today', days: 0 },
                    { label: '1 Day', days: 1 },
                    { label: '2 Days', days: 2 },
                    { label: '3 Days', days: 3 },
                  ].map((opt) => {
                    const d = new Date();
                    d.setDate(d.getDate() + opt.days);
                    const val = d.toISOString().split('T')[0];
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setReqForm({ ...reqForm, requirementDate: val })}
                        className={`px-2.5 py-1 text-xs font-bold rounded-lg border cursor-pointer ${
                          reqForm.requirementDate === val
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <input type="date" required value={reqForm.requirementDate} onChange={(e) => setReqForm({ ...reqForm, requirementDate: e.target.value })} className="w-full p-2 text-xs border border-slate-200 rounded-lg" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setReqOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold cursor-pointer">Close</button>
              </div>
            </>
          )}
        </form>
      </Modal>
      <ProofMediaViewerModal
        order={viewProofOrder}
        isOpen={Boolean(viewProofOrder)}
        onClose={() => setViewProofOrder(null)}
        backendBase="https://api.thesmgroups.com"
      />
    </div>
  );
};

export default EmployeeBillingContainer;
