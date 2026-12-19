import { useState, useEffect, useCallback } from 'react';
import api from '../../services/api';
import toast from 'react-hot-toast';
import Modal from '../../components/common/Modal';
import ProofMediaViewerModal from '../../components/ProofMediaViewerModal';
import { Truck, RefreshCw, CheckCircle2, ExternalLink, Search, Loader2, PackageCheck, UploadCloud, X, FileText } from 'lucide-react';

const COURIER_PARTNERS = ['EKart', 'Delhivery', 'BlueDart', 'DTDC', 'ST Courier', 'Professional Courier', 'Shiprocket', 'Other'];

const getBackendBaseUrl = () => {
  if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
    return 'http://localhost:5004';
  }
  return import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, '') || 'https://api.thesmgroups.com';
};

const CouriersPage = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('ready'); // 'ready' | 'transit' | 'delivered'
  const [search, setSearch] = useState('');

  // Add Shipment / Upload Label Modal
  const [shipOrder, setShipOrder] = useState(null);
  const [courierPartner, setCourierPartner] = useState('EKart');
  const [awbNumber, setAwbNumber] = useState('');
  const [remarks, setRemarks] = useState('');
  const [labelFile, setLabelFile] = useState(null);
  const [labelPreviewUrl, setLabelPreviewUrl] = useState('');
  const [isDraggingLabel, setIsDraggingLabel] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [viewProofOrder, setViewProofOrder] = useState(null);

  const handleSelectLabelFile = (file) => {
    if (!file) return;
    if (labelPreviewUrl) URL.revokeObjectURL(labelPreviewUrl);
    setLabelFile(file);
    setLabelPreviewUrl(file.type.startsWith('image/') ? URL.createObjectURL(file) : '');
  };

  const clearLabelFile = () => {
    if (labelPreviewUrl) URL.revokeObjectURL(labelPreviewUrl);
    setLabelFile(null);
    setLabelPreviewUrl('');
  };

  const backendBase = getBackendBaseUrl();

  const fetchCouriers = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/commerce/couriers');
      setOrders(res.data?.orders || []);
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
    if (!shipOrder || !labelFile) {
      toast.error('Please upload the shipping / product label');
      return;
    }
    try {
      setSubmitting(true);
      const fd = new FormData();
      fd.append('shippingLabel', labelFile);
      fd.append('courierPartner', courierPartner);
      fd.append('awbNumber', awbNumber.trim());
      fd.append('remarks', remarks.trim());
      await api.post(`/commerce/orders/${shipOrder._id}/shipping-label`, fd);
      toast.success(`Shipment added via ${courierPartner}! Moved to In Transit.`);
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
                const labelSrc = ord.shippingLabelUrl
                  ? (ord.shippingLabelUrl.startsWith('http') ? ord.shippingLabelUrl : `${backendBase}${ord.shippingLabelUrl}`)
                  : '';
                return (
                  <tr key={ord._id} className="hover:bg-slate-50/70">
                    <td className="p-3.5">
                      <p className="font-extrabold text-slate-900">{ord.invoiceNumber || ord.orderNumber}</p>
                      {ord.invoiceNumber && <span className="text-blue-700 font-bold">Inv: {ord.invoiceNumber}</span>}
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
                      {labelSrc && (
                        <a href={labelSrc} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-blue-700 font-bold hover:underline mt-0.5">
                          <span>View Label</span>
                          <ExternalLink size={11} />
                        </a>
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
                            clearLabelFile();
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
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Upload Shipping / Product Label *</label>
              {labelFile ? (
                <div className="relative rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center gap-3">
                  {labelPreviewUrl ? (
                    <img src={labelPreviewUrl} alt="Label Preview" className="w-16 h-16 object-cover rounded-lg border border-slate-200 bg-white shrink-0" />
                  ) : (
                    <div className="w-16 h-16 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-purple-700 shrink-0">
                      <FileText size={24} />
                    </div>
                  )}
                  <div className="min-w-0 flex-1 text-xs">
                    <p className="font-bold text-slate-900 truncate">{labelFile.name}</p>
                    <p className="text-slate-500">{(labelFile.size / 1024).toFixed(1)} KB</p>
                  </div>
                  <button
                    type="button"
                    onClick={clearLabelFile}
                    className="p-1.5 rounded-lg bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                    title="Remove file"
                  >
                    <X size={14} />
                  </button>
                </div>
              ) : (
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
                    const file = e.dataTransfer?.files?.[0];
                    if (file) handleSelectLabelFile(file);
                  }}
                  className={`flex flex-col items-center justify-center p-5 border-2 border-dashed rounded-xl cursor-pointer transition-all ${
                    isDraggingLabel ? 'border-purple-500 bg-purple-50' : 'border-slate-300 bg-slate-50/70 hover:bg-slate-100/70'
                  }`}
                >
                  <UploadCloud className="w-7 h-7 text-purple-600 mb-1.5" />
                  <p className="text-xs font-bold text-slate-800">
                    Drag &amp; Drop shipping label here, or <span className="text-purple-700 underline">Choose File</span>
                  </p>
                  <p className="text-[10px] text-slate-500 mt-0.5">Supports Image (JPG, PNG) or PDF</p>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    onChange={(e) => handleSelectLabelFile(e.target.files?.[0])}
                    className="hidden"
                  />
                </label>
              )}
            </div>
            <input type="text" value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Dispatch note (optional)" className="w-full p-2 text-sm border border-slate-200 rounded-lg" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShipOrder(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold cursor-pointer">Cancel</button>
              <button type="submit" disabled={submitting || !labelFile} className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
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
    </div>
  );
};

export default CouriersPage;
