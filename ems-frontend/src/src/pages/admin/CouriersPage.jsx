import { useState, useEffect, useCallback, useRef } from 'react';
import api from '../../services/api';
import toast from 'react-hot-toast';
import Modal from '../../components/common/Modal';
import ProofMediaViewerModal from '../../components/ProofMediaViewerModal';
import InvoiceA4Template, { buildInvoiceTemplateProps } from '../../components/InvoiceA4Template';
import { companies as staticCompanies } from '../../data/companyConfig';
import { useCompany } from '../../store/CompanyContext';
import { Truck, RefreshCw, CheckCircle2, ExternalLink, Search, Loader2, PackageCheck, UploadCloud, X, FileText, Plus } from 'lucide-react';

const COURIER_PARTNERS = ['EKart', 'Delhivery', 'BlueDart', 'DTDC', 'ST Courier', 'Professional Courier', 'Shiprocket', 'Other'];

const getBackendBaseUrl = () => {
  if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
    return 'http://localhost:5006';
  }
  return import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, '') || 'https://api.thesmgroups.com';
};

const CouriersPage = () => {
  const { companies: contextCompanies } = useCompany();
  const [orders, setOrders] = useState([]);
  const [invoicesList, setInvoicesList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('ready'); // 'ready' | 'transit' | 'delivered'
  const [search, setSearch] = useState('');

  // In-Tab Invoice Preview Modal
  const [previewInvoice, setPreviewInvoice] = useState(null);
  const [loadingInvoice, setLoadingInvoice] = useState(false);
  const [modalScale, setModalScale] = useState(1);
  const modalPreviewRef = useRef(null);

  // Add Shipment / Upload Multiple Labels Modal
  const [shipOrder, setShipOrder] = useState(null);
  const [courierPartner, setCourierPartner] = useState('EKart');
  const [awbNumber, setAwbNumber] = useState('');
  const [remarks, setRemarks] = useState('');
  const [labelItems, setLabelItems] = useState([]); // [{ file, previewUrl, id }]
  const [isDraggingLabel, setIsDraggingLabel] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [viewProofOrder, setViewProofOrder] = useState(null);
  const [previewLabel, setPreviewLabel] = useState(null); // { url, title }

  const allCompaniesList = (contextCompanies && contextCompanies.length > 0) ? contextCompanies : Object.values(staticCompanies);
  const getCompanyConfig = (companyObjOrId) => {
    const fallback = allCompaniesList[0] || staticCompanies.smgroups || {};
    if (!companyObjOrId) return fallback;
    const compName = typeof companyObjOrId === 'object' ? (companyObjOrId.name || '') : String(companyObjOrId);
    const compId = typeof companyObjOrId === 'object' ? (companyObjOrId._id || companyObjOrId.id || '') : String(companyObjOrId);
    const byName = allCompaniesList.find((c) => c.name?.toLowerCase() === compName.toLowerCase());
    if (byName) return typeof companyObjOrId === 'object' ? { ...byName, ...companyObjOrId } : byName;
    const byId = allCompaniesList.find((c) => String(c._id || c.id) === String(compId));
    if (byId) return typeof companyObjOrId === 'object' ? { ...byId, ...companyObjOrId } : byId;
    return typeof companyObjOrId === 'object' && companyObjOrId.name ? companyObjOrId : fallback;
  };

  useEffect(() => {
    if (!previewInvoice) return;
    const updateScale = () => {
      if (!modalPreviewRef.current) return;
      const w = modalPreviewRef.current.clientWidth - 24;
      setModalScale(w > 0 && w < 794 ? w / 794 : 1);
    };
    const t = setTimeout(updateScale, 40);
    window.addEventListener('resize', updateScale);
    return () => {
      clearTimeout(t);
      window.removeEventListener('resize', updateScale);
    };
  }, [previewInvoice]);

  const resolveLinkedInvoice = useCallback((ord) => {
    if (!ord || !invoicesList.length) return null;
    const invNo = String(ord.invoiceNumber || ord.orderNumber || '').trim().toUpperCase();
    if (invNo) {
      const byNo = invoicesList.find(
        (inv) => String(inv.invoiceNumber || '').trim().toUpperCase() === invNo
      );
      if (byNo) return byNo;
    }
    const ordPhone = String(ord.phone || '').replace(/\D/g, '').slice(-10);
    const ordName = String(ord.customerName || '').trim().toLowerCase();
    if (ordPhone && ordName) {
      const byCust = invoicesList.find((inv) => {
        const p = String(inv.customerPhone || '').replace(/\D/g, '').slice(-10);
        const n = String(inv.customerName || '').trim().toLowerCase();
        return p === ordPhone && (n === ordName || n.includes(ordName) || ordName.includes(n));
      });
      if (byCust) return byCust;
    }
    return null;
  }, [invoicesList]);

  const handleOpenInvoicePreview = async (ord) => {
    const directMatch = resolveLinkedInvoice(ord);
    if (directMatch) {
      setPreviewInvoice(directMatch);
      return;
    }
    const invNo = String(ord?.invoiceNumber || ord?.orderNumber || '').trim();
    if (!invNo) {
      toast.error('No invoice number linked to this order');
      return;
    }
    try {
      setLoadingInvoice(true);
      const res = await api.get('/invoices?type=invoice');
      const list = Array.isArray(res.data) ? res.data : res.data?.data || [];
      setInvoicesList(list);
      const byNo = list.find((inv) => String(inv.invoiceNumber || '').trim().toUpperCase() === invNo.toUpperCase());
      const ordPhone = String(ord?.phone || '').replace(/\D/g, '').slice(-10);
      const ordName = String(ord?.customerName || '').trim().toLowerCase();
      const match = byNo || (ordPhone && ordName ? list.find((inv) => {
        const p = String(inv.customerPhone || '').replace(/\D/g, '').slice(-10);
        const n = String(inv.customerName || '').trim().toLowerCase();
        return p === ordPhone && (n === ordName || n.includes(ordName) || ordName.includes(n));
      }) : null);
      if (!match) {
        toast.error(`Invoice ${invNo} not found in Invoices`);
        return;
      }
      setPreviewInvoice(match);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load invoice preview');
    } finally {
      setLoadingInvoice(false);
    }
  };

  const handleAddLabelFiles = (fileList) => {
    const incoming = Array.from(fileList || []).map((file) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      previewUrl: file.type?.startsWith('image/') ? URL.createObjectURL(file) : ''
    }));
    if (incoming.length === 0) return;
    setLabelItems((prev) => {
      const merged = [...prev, ...incoming];
      if (merged.length > 10) {
        toast.error('Maximum 10 shipping photos allowed');
        merged.slice(10).forEach((item) => item.previewUrl && URL.revokeObjectURL(item.previewUrl));
      }
      return merged.slice(0, 10);
    });
  };

  const removeLabelItem = (id) => {
    setLabelItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const clearAllLabelFiles = () => {
    setLabelItems((prev) => {
      prev.forEach((item) => item.previewUrl && URL.revokeObjectURL(item.previewUrl));
      return [];
    });
  };

  const backendBase = getBackendBaseUrl();

  const fetchCouriers = useCallback(async () => {
    try {
      setLoading(true);
      const [courierRes, invRes] = await Promise.all([
        api.get('/commerce/couriers'),
        api.get('/invoices?type=invoice').catch(() => ({ data: [] }))
      ]);
      setOrders(courierRes.data?.orders || []);
      const invList = Array.isArray(invRes.data) ? invRes.data : invRes.data?.data || [];
      setInvoicesList(invList.filter((d) => (d.type || 'invoice') !== 'quotation'));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load couriers queue');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCouriers();
  }, [fetchCouriers]);

  const readyOrders = orders.filter((o) => o.fulfillmentStage === 'ProofUploaded');
  const transitOrders = orders.filter((o) => o.fulfillmentStage === 'InTransit' || o.orderStatus === 'Dispatched');
  const deliveredOrders = orders.filter((o) => o.fulfillmentStage === 'Delivered' || o.orderStatus === 'Delivered');

  const activeList = (tab === 'ready' ? readyOrders : tab === 'transit' ? transitOrders : deliveredOrders).filter((o) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (o.invoiceNumber || '').toLowerCase().includes(q) ||
      (o.orderNumber || '').toLowerCase().includes(q) ||
      (o.customerName || '').toLowerCase().includes(q) ||
      (o.phone || '').toLowerCase().includes(q) ||
      (o.invoiceNumber || '').toLowerCase().includes(q) ||
      (o.packingDetails?.awbNumber || '').toLowerCase().includes(q) ||
      (o.packingDetails?.courierPartner || '').toLowerCase().includes(q)
    );
  });

  const handlePlaceCourierShipment = async (e) => {
    e.preventDefault();
    if (!shipOrder || labelItems.length === 0) {
      toast.error('Please upload at least one shipping / product label photo');
      return;
    }
    try {
      setSubmitting(true);
      const fd = new FormData();
      labelItems.forEach((item) => fd.append('shippingLabels', item.file));
      fd.append('courierPartner', courierPartner);
      fd.append('awbNumber', awbNumber.trim());
      fd.append('remarks', remarks.trim());
      await api.post(`/commerce/orders/${shipOrder._id}/shipping-label`, fd);
      toast.success(`Shipment added via ${courierPartner} (${labelItems.length} file${labelItems.length > 1 ? 's' : ''})! Moved to In Transit.`);
      clearAllLabelFiles();
      setShipOrder(null);
      fetchCouriers();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to add shipment');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkDelivered = async (ord) => {
    try {
      await api.post(`/commerce/orders/${ord._id}/deliver`);
      toast.success('Order marked Delivered! Stock moved to Sales.');
      fetchCouriers();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to mark delivered');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black text-slate-900 flex items-center gap-2">
              <Truck className="w-6 h-6 text-slate-900" />
              <span>Couriers &amp; Shipments (EKart / Courier Dispatch)</span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Orders with Inventory Proof Photo appear here. Add shipment via EKart / Courier &amp; upload label to move to Transit.
            </p>
          </div>
          <button
            type="button"
            onClick={fetchCouriers}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer self-start"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setTab('ready')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              tab === 'ready' ? 'bg-slate-900 text-white' : 'bg-amber-50 text-amber-800 border border-amber-200'
            }`}
          >
            Ready for Courier ({readyOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('transit')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              tab === 'transit' ? 'bg-slate-900 text-white' : 'bg-purple-50 text-purple-800 border border-purple-200'
            }`}
          >
            In Transit ({transitOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('delivered')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              tab === 'delivered' ? 'bg-slate-900 text-white' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
            }`}
          >
            Delivered ({deliveredOrders.length})
          </button>
        </div>
      </div>

      <div className="bg-white p-3 rounded-xl border border-slate-200">
        <div className="relative">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order #, customer, phone, AWB, courier (EKart)..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg outline-none focus:border-slate-400"
          />
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase">
              <tr>
                <th className="p-3.5 font-bold">Order &amp; Invoice</th>
                <th className="p-3.5 font-bold">Customer &amp; Address</th>
                <th className="p-3.5 font-bold">Stove &amp; Proof Photo</th>
                <th className="p-3.5 font-bold">Courier &amp; Label</th>
                <th className="p-3.5 font-bold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan="5" className="p-10 text-center"><Loader2 className="w-6 h-6 animate-spin inline text-slate-500" /></td></tr>
              ) : activeList.length === 0 ? (
                <tr><td colSpan="5" className="p-10 text-center text-slate-500">No orders in this courier stage.</td></tr>
              ) : activeList.map((ord) => {
                const proofSrc = ord.proofStockPhoto
                  ? (ord.proofStockPhoto.startsWith('http') ? ord.proofStockPhoto : `${backendBase}${ord.proofStockPhoto}`)
                  : '';
                const rawLabels = Array.isArray(ord.shippingLabelUrls) && ord.shippingLabelUrls.length > 0
                  ? ord.shippingLabelUrls
                  : (ord.shippingLabelUrl ? [ord.shippingLabelUrl] : []);
                const labelUrls = rawLabels
                  .filter(Boolean)
                  .map((u) => (u.startsWith('http') ? u : `${backendBase}${u}`));
                const linkedInv = resolveLinkedInvoice(ord);
                const displayInvNo = ord.invoiceNumber || linkedInv?.invoiceNumber || '';
                return (
                  <tr key={ord._id} className="hover:bg-slate-50/70">
                    <td className="p-3.5">
                      <button
                        type="button"
                        onClick={() => handleOpenInvoicePreview(ord)}
                        className="font-extrabold text-slate-900 hover:text-[#DC2C2B] hover:underline text-left cursor-pointer block"
                        title="Click to preview invoice in same tab"
                      >
                        {displayInvNo || ord.orderNumber}
                      </button>
                      {displayInvNo && (
                        <button
                          type="button"
                          onClick={() => handleOpenInvoicePreview(ord)}
                          className="text-blue-700 font-bold hover:underline cursor-pointer"
                        >
                          Inv: {displayInvNo}
                        </button>
                      )}
                      {ord.assignedStaffName && <p className="text-[11px] text-slate-500 mt-0.5">Staff: {ord.assignedStaffName}</p>}
                    </td>
                    <td className="p-3.5">
                      <p className="font-bold text-slate-800">{ord.customerName} • {ord.phone || '-'}</p>
                      <p className="text-slate-600">{[ord.address, ord.city, ord.placeOfSupply, ord.pincode].filter(Boolean).join(', ') || '-'}</p>
                    </td>
                    <td className="p-3.5">
                      <p className="font-semibold text-slate-800">{(ord.items || []).map((i) => `${i.productName} x${i.qty}`).join(', ')}</p>
                      {((ord.proofMedia && ord.proofMedia.length > 0) || proofSrc) && (
                        <button
                          type="button"
                          onClick={() => setViewProofOrder(ord)}
                          className="inline-flex items-center gap-1.5 text-emerald-800 font-bold bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 rounded-lg text-[11px] mt-1 cursor-pointer"
                        >
                          <PackageCheck size={12} />
                          <span>
                            View Proof ({(ord.proofMedia && ord.proofMedia.length > 0 ? ord.proofMedia : [ord.proofStockPhoto]).filter(Boolean).length})
                          </span>
                        </button>
                      )}
                    </td>
                    <td className="p-3.5">
                      <p className="font-bold text-slate-800">{ord.packingDetails?.courierPartner || 'Pending'}</p>
                      {ord.packingDetails?.awbNumber && /^https?:\/\//i.test(ord.packingDetails.awbNumber) ? (
                        <a href={ord.packingDetails.awbNumber} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-purple-700 font-bold hover:underline">
                          <span>Track Parcel</span>
                          <ExternalLink size={11} />
                        </a>
                      ) : (
                        <p className="font-mono text-slate-500">{ord.packingDetails?.awbNumber || '-'}</p>
                      )}
                      {labelUrls.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {labelUrls.map((url, idx) => (
                            <button
                              key={url}
                              type="button"
                              onClick={() => setPreviewLabel({ url, title: `${displayInvNo || ord.orderNumber} — ${labelUrls.length > 1 ? `Label ${idx + 1}` : 'Shipping Label'}` })}
                              className="inline-flex items-center gap-1 text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded font-bold hover:bg-blue-100 text-[10px] cursor-pointer whitespace-nowrap"
                            >
                              <span>{labelUrls.length > 1 ? `Label ${idx + 1}` : 'View Label'}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="p-3.5 text-right whitespace-nowrap space-x-1.5">
                      {tab === 'ready' && (
                        <button
                          type="button"
                          onClick={() => {
                            setShipOrder(ord);
                            setCourierPartner('EKart');
                            setAwbNumber('');
                            setRemarks('');
                            clearAllLabelFiles();
                          }}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
                        >
                          Add Shipment (EKart)
                        </button>
                      )}
                      {tab === 'transit' && (
                        <button
                          type="button"
                          onClick={() => handleMarkDelivered(ord)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer inline-flex items-center gap-1"
                        >
                          <CheckCircle2 size={13} />
                          <span>Mark Delivered</span>
                        </button>
                      )}
                      {tab === 'delivered' && (
                        <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold">Delivered ✓</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Shipment / Upload Label Modal */}
      <Modal isOpen={Boolean(shipOrder)} onClose={() => setShipOrder(null)} title={`Add Courier Shipment — ${shipOrder?.invoiceNumber || shipOrder?.orderNumber || ''}`}>
        {shipOrder && (
          <form onSubmit={handlePlaceCourierShipment} className="space-y-3.5">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <p className="font-bold text-slate-900">{shipOrder.customerName} • {shipOrder.phone}</p>
              <p className="text-slate-600">{[shipOrder.address, shipOrder.city, shipOrder.placeOfSupply, shipOrder.pincode].filter(Boolean).join(', ')}</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Courier Partner *</label>
                <select value={courierPartner} onChange={(e) => setCourierPartner(e.target.value)} className="w-full p-2 text-sm border border-slate-200 rounded-lg bg-white font-semibold">
                  {COURIER_PARTNERS.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">AWB / Parcel Tracking Link</label>
                <input type="text" value={awbNumber} onChange={(e) => setAwbNumber(e.target.value)} placeholder="Tracking Link or AWB ID" className="w-full p-2 text-sm border border-slate-200 rounded-lg font-mono" />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Upload Shipping / Product Photos * {labelItems.length > 0 && <span className="text-purple-700">({labelItems.length} selected)</span>}
                </label>
                {labelItems.length > 0 && (
                  <button
                    type="button"
                    onClick={clearAllLabelFiles}
                    className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                  >
                    Clear All
                  </button>
                )}
              </div>

              {labelItems.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 mb-2.5">
                  {labelItems.map((item) => (
                    <div key={item.id} className="relative rounded-xl border border-slate-200 bg-slate-50 p-1.5 flex flex-col items-center">
                      {item.previewUrl ? (
                        <img src={item.previewUrl} alt={item.file.name} className="w-full h-16 object-cover rounded-lg border border-slate-200 bg-white" />
                      ) : (
                        <div className="w-full h-16 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-purple-700">
                          <FileText size={22} />
                        </div>
                      )}
                      <p className="text-[10px] font-semibold text-slate-700 truncate w-full text-center mt-1">{item.file.name}</p>
                      <button
                        type="button"
                        onClick={() => removeLabelItem(item.id)}
                        className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-sm hover:bg-rose-700 cursor-pointer"
                        title="Remove file"
                      >
                        <X size={11} />
                      </button>
                    </div>
                  ))}
                  {labelItems.length < 10 && (
                    <label className="rounded-xl border-2 border-dashed border-purple-300 bg-purple-50/50 hover:bg-purple-50 flex flex-col items-center justify-center h-[88px] cursor-pointer text-purple-700">
                      <Plus size={18} />
                      <span className="text-[10px] font-bold mt-0.5">Add More</span>
                      <input
                        type="file"
                        multiple
                        accept="image/*,.pdf"
                        onChange={(e) => {
                          handleAddLabelFiles(e.target.files);
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              )}

              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingLabel(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingLabel(false);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingLabel(false);
                  if (e.dataTransfer?.files?.length) handleAddLabelFiles(e.dataTransfer.files);
                }}
                className={`flex flex-col items-center justify-center p-4 border-2 border-dashed rounded-xl cursor-pointer transition-all ${
                  isDraggingLabel ? 'border-purple-500 bg-purple-50' : 'border-slate-300 bg-slate-50/70 hover:bg-slate-100/70'
                }`}
              >
                <UploadCloud className="w-6 h-6 text-purple-600 mb-1" />
                <p className="text-xs font-bold text-slate-800">
                  Drag &amp; Drop multiple photos here, or <span className="text-purple-700 underline">Choose Files</span>
                </p>
                <p className="text-[10px] text-slate-500 mt-0.5">Supports multiple Images (JPG, PNG) or PDFs (up to 10)</p>
                <input
                  type="file"
                  multiple
                  accept="image/*,.pdf"
                  onChange={(e) => {
                    handleAddLabelFiles(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
            </div>
            <input type="text" value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Dispatch note (optional)" className="w-full p-2 text-sm border border-slate-200 rounded-lg" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShipOrder(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold cursor-pointer">Cancel</button>
              <button type="submit" disabled={submitting || labelItems.length === 0} className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
                {submitting ? 'Saving...' : 'Place Order & Move to Transit'}
              </button>
            </div>
          </form>
        )}
      </Modal>
      <ProofMediaViewerModal
        order={viewProofOrder}
        isOpen={Boolean(viewProofOrder)}
        onClose={() => setViewProofOrder(null)}
        backendBase={backendBase}
      />

      {/* Same-Tab Shipping Label Preview Modal */}
      {previewLabel && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden border border-slate-200 flex flex-col max-h-[92vh]">
            <div className="bg-slate-50 px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
              <h3 className="font-black text-slate-900 text-sm sm:text-base truncate">{previewLabel.title}</h3>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewLabel.url}
                  download
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-black text-white text-xs font-bold"
                >
                  Download
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewLabel(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600 cursor-pointer"
                  title="Close"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-slate-100 p-4 flex items-center justify-center">
              {/\.pdf($|\?)/i.test(previewLabel.url) ? (
                <iframe src={previewLabel.url} title={previewLabel.title} className="w-full h-[70vh] rounded-lg border border-slate-200 bg-white" />
              ) : (
                <img src={previewLabel.url} alt={previewLabel.title} className="max-h-[72vh] max-w-full object-contain rounded-lg border border-slate-200 bg-white shadow-xs" />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Same-Tab Invoice Preview Modal */}
      {loadingInvoice && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex items-center justify-center">
          <div className="bg-white rounded-2xl px-6 py-4 shadow-xl flex items-center gap-3 text-sm font-bold text-slate-800">
            <Loader2 className="w-5 h-5 animate-spin text-[#DC2C2B]" />
            <span>Loading invoice preview...</span>
          </div>
        </div>
      )}

      {previewInvoice && (() => {
        const company = getCompanyConfig(previewInvoice.companyId);
        const templateProps = buildInvoiceTemplateProps(previewInvoice, company);
        return (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-2 sm:p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden border border-slate-200 flex flex-col max-h-[94vh]">
              <div className="bg-slate-50 px-4 sm:px-6 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-black text-slate-900 text-base">Invoice Preview — {previewInvoice.invoiceNumber}</h3>
                  <p className="text-xs text-slate-500">{previewInvoice.customerName} • {previewInvoice.customerPhone}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewInvoice(null)}
                  className="p-2 rounded-xl hover:bg-slate-200 text-slate-600 cursor-pointer"
                  title="Close"
                >
                  <X size={18} />
                </button>
              </div>
              <div ref={modalPreviewRef} className="flex-1 overflow-y-auto bg-slate-100 p-3 flex justify-center">
                <div style={{ width: `${794 * modalScale}px`, height: 'auto', transformOrigin: 'top center' }}>
                  <div style={{ width: '794px', transform: `scale(${modalScale})`, transformOrigin: 'top left' }}>
                    <InvoiceA4Template {...templateProps} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default CouriersPage;
