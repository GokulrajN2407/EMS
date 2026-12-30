import React, { useEffect, useState, useMemo } from 'react';
import { FileText, Plus, Trash2, Download, Building2, User, Calculator, Eye, Pencil, X, CheckCircle2, XCircle, Clock, Calendar, Lock } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';

const EST_STATUS_META = {
  pending_team_head: { label: 'Pending Team Head', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  pending_accounts: { label: 'Pending Accounts (Sam)', cls: 'bg-blue-50 text-blue-800 border-blue-200' },
  approved: { label: 'Approved', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  rejected: { label: 'Rejected', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  draft: { label: 'Draft', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  sent: { label: 'Sent', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' }
};

const formatShortDate = (d) => {
  if (!d) return '';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const ESTIMATION_CATEGORIES = [
  'Stationery',
  'Material for Stove',
  'Package Boxes',
  'Trainers Salary',
  'Other'
];

const emptyItem = () => ({
  category: 'Stationery',
  description: '',
  hsn: '',
  quantity: 1,
  unitPrice: 0,
  discountPercent: 0,
  taxPercent: 0
});

export default function EstimationPage() {
  const [estimations, setEstimations] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [viewEst, setViewEst] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editingNumber, setEditingNumber] = useState('');
  const [perms, setPerms] = useState({ isAdmin: false, isTeamHead: false, isAccountant: false });
  const [statusFilter, setStatusFilter] = useState('all');

  // Accounts Audit / Remark Modal
  const [auditModalEst, setAuditModalEst] = useState(null);
  const [processWithinDate, setProcessWithinDate] = useState('');
  const [auditRemark, setAuditRemark] = useState('');
  const [savingAudit, setSavingAudit] = useState(false);

  // Team Head Action Modal
  const [headModalEst, setHeadModalEst] = useState(null);
  const [headRemark, setHeadRemark] = useState('');
  const [savingHead, setSavingHead] = useState(false);

  // Same-tab PDF Preview Modal
  const [pdfPreview, setPdfPreview] = useState(null);
  const [loadingPdfId, setLoadingPdfId] = useState(null);

  const [companyId, setCompanyId] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [priority, setPriority] = useState('Normal');
  const [requiredWithinDate, setRequiredWithinDate] = useState('');
  const [notes, setNotes] = useState('');
  const [terms, setTerms] = useState('1. Validity: 15 days from issue.\n2. Taxes as applicable.');
  const [client, setClient] = useState({
    name: '',
    company: '',
    email: '',
    phone: '',
    gst: '',
    address: ''
  });
  const [items, setItems] = useState([emptyItem()]);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [estRes, compRes] = await Promise.all([
        api.get('/estimations'),
        api.get('/companies')
      ]);
      setEstimations(estRes.data?.data || []);
      if (estRes.data?.permissions) setPerms(estRes.data.permissions);
      const compList = compRes.data?.data || compRes.data || [];
      setCompanies(Array.isArray(compList) ? compList : []);
      if (Array.isArray(compList) && compList.length > 0 && !companyId) {
        setCompanyId(compList[0]._id);
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load estimations');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleTeamHeadSubmit = async (action) => {
    if (!headModalEst) return;
    try {
      setSavingHead(true);
      const res = await api.patch(`/estimations/${headModalEst._id}/team-head-action`, {
        action,
        remark: headRemark.trim()
      });
      toast.success(res.data?.message || (action === 'approve' ? 'Forwarded to Accounts Team (Sam)!' : 'Rejected.'));
      setHeadModalEst(null);
      setHeadRemark('');
      fetchData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Team Head action failed');
    } finally {
      setSavingHead(false);
    }
  };

  const handleAccountsSubmit = async (action) => {
    if (!auditModalEst) return;
    if (action === 'approve' && !processWithinDate) {
      toast.error('Please select Process Within Date');
      return;
    }
    try {
      setSavingAudit(true);
      const res = await api.patch(`/estimations/${auditModalEst._id}/accounts-action`, {
        action,
        processWithinDate,
        remark: auditRemark.trim()
      });
      toast.success(res.data?.message || (action === 'approve' ? 'Approved by Accounts!' : 'Rejected.'));
      setAuditModalEst(null);
      setProcessWithinDate('');
      setAuditRemark('');
      fetchData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Accounts action failed');
    } finally {
      setSavingAudit(false);
    }
  };

  const filteredEstimations = useMemo(() => {
    if (statusFilter === 'all') return estimations;
    return estimations.filter((e) => (e.status || 'pending_team_head') === statusFilter);
  }, [estimations, statusFilter]);

  const kpiCounts = useMemo(() => ({
    total: estimations.length,
    head: estimations.filter((e) => e.status === 'pending_team_head').length,
    accounts: estimations.filter((e) => e.status === 'pending_accounts').length,
    approved: estimations.filter((e) => e.status === 'approved').length
  }), [estimations]);

  const totals = useMemo(() => {
    let subtotal = 0;
    let discountTotal = 0;
    let taxTotal = 0;

    items.forEach((it) => {
      const qty = Math.max(0, Number(it.quantity) || 0);
      const price = Math.max(0, Number(it.unitPrice) || 0);
      const discPct = Math.min(100, Math.max(0, Number(it.discountPercent) || 0));
      const taxPct = Math.min(100, Math.max(0, Number(it.taxPercent) || 0));

      const base = qty * price;
      const discAmt = (base * discPct) / 100;
      const taxable = base - discAmt;
      const taxAmt = (taxable * taxPct) / 100;

      subtotal += base;
      discountTotal += discAmt;
      taxTotal += taxAmt;
    });

    return {
      subtotal,
      discountTotal,
      taxTotal,
      grandTotal: subtotal - discountTotal + taxTotal
    };
  }, [items]);

  const handleItemChange = (idx, field, value) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, [field]: value } : it)));
  };

  const resetForm = () => {
    setEditingId(null);
    setEditingNumber('');
    setValidUntil('');
    setPriority('Normal');
    setRequiredWithinDate('');
    setNotes('');
    setTerms('1. Validity: 15 days from issue.\n2. Taxes as applicable.');
    setClient({ name: '', company: '', email: '', phone: '', gst: '', address: '' });
    setItems([emptyItem()]);
    if (companies.length > 0) setCompanyId(companies[0]._id);
  };

  const isEstimationLocked = (est) =>
    est?.teamHeadApproval?.action === 'approved' ||
    ['pending_accounts', 'approved', 'sent'].includes(est?.status);

  const handleEdit = (est) => {
    if (!perms.isAdmin && isEstimationLocked(est)) {
      toast.error('Team Head approved estimations cannot be edited.');
      return;
    }
    setEditingId(est._id);
    setEditingNumber(est.estimationNumber || '');
    setCompanyId(est.company?._id || est.company || '');
    setValidUntil(est.validUntil ? String(est.validUntil).slice(0, 10) : '');
    setPriority(est.priority === 'Urgent' ? 'Urgent' : 'Normal');
    setRequiredWithinDate(est.requiredWithinDate ? String(est.requiredWithinDate).slice(0, 10) : '');
    setNotes(est.notes || '');
    setTerms(est.terms || '1. Validity: 15 days from issue.\n2. Taxes as applicable.');
    setClient({
      name: est.client?.name || '',
      company: est.client?.company || '',
      email: est.client?.email || '',
      phone: est.client?.phone || '',
      gst: est.client?.gst || '',
      address: est.client?.address || ''
    });
    setItems(
      Array.isArray(est.items) && est.items.length > 0
        ? est.items.map((it) => ({
            category: it.category || 'Stationery',
            description: it.description || '',
            hsn: it.hsn || '',
            quantity: it.quantity ?? 1,
            unitPrice: it.unitPrice ?? 0,
            discountPercent: it.discountPercent ?? 0,
            taxPercent: it.taxPercent ?? 0
          }))
        : [emptyItem()]
    );
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!companyId || !client.name.trim()) {
      toast.error('Please select a company and enter client name');
      return;
    }
    if (items.some((it) => !it.description.trim())) {
      toast.error('Please fill description for all line items');
      return;
    }

    try {
      setSubmitting(true);
      const payload = {
        company: companyId,
        client,
        items,
        validUntil: validUntil || undefined,
        priority,
        requiredWithinDate: requiredWithinDate || null,
        notes,
        terms
      };
      if (editingId) {
        await api.put(`/estimations/${editingId}`, payload);
        toast.success(`Updated ${editingNumber || 'estimation'} successfully`);
      } else {
        await api.post('/estimations', payload);
        toast.success('Estimation created successfully');
      }
      setShowForm(false);
      resetForm();
      fetchData();
    } catch (err) {
      toast.error(err?.response?.data?.message || (editingId ? 'Failed to update estimation' : 'Failed to create estimation'));
    } finally {
      setSubmitting(false);
    }
  };

  const closePdfPreview = () => {
    if (pdfPreview?.url) {
      window.URL.revokeObjectURL(pdfPreview.url);
    }
    setPdfPreview(null);
  };

  const handleViewPdf = async (est) => {
    try {
      setLoadingPdfId(est._id);
      const res = await api.get(`/estimations/${est._id}/pdf?inline=1`, { responseType: 'blob' });
      const blob = new Blob([res.data], { type: 'application/pdf' });
      if (!blob || blob.size < 100) {
        toast.error('PDF failed to load (empty file). Please try again.');
        return;
      }
      // Verify valid PDF signature before rendering inside iframe
      const header = await blob.slice(0, 5).text();
      if (!header.startsWith('%PDF')) {
        toast.error('Server did not return a valid PDF.');
        return;
      }
      if (pdfPreview?.url) {
        window.URL.revokeObjectURL(pdfPreview.url);
      }
      const url = window.URL.createObjectURL(blob);
      setPdfPreview({ url, est });
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load PDF preview');
    } finally {
      setLoadingPdfId(null);
    }
  };

  const handleDelete = async (est) => {
    if (!window.confirm(`Delete estimation ${est.estimationNumber} (${est.client?.name || ''}) permanently?`)) {
      return;
    }
    try {
      await api.delete(`/estimations/${est._id}`);
      toast.success(`Deleted ${est.estimationNumber}`);
      fetchData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to delete estimation');
    }
  };

  const handleDownloadPdf = async (est) => {
    try {
      const res = await api.get(`/estimations/${est._id}/pdf`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${est.estimationNumber || 'estimation'}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      toast.error('Failed to download PDF');
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Calculator className="w-6 h-6 text-red-600" />
            Estimations
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Generate logical client estimations and download company-branded PDFs.
          </p>
        </div>
        <button
          onClick={() => {
            if (showForm) {
              setShowForm(false);
              resetForm();
            } else {
              resetForm();
              setShowForm(true);
            }
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-xl transition"
        >
          <Plus className="w-4 h-4" />
          {showForm ? 'Close Form' : 'New Estimation'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-6">
          {editingId && (
            <div className="flex items-center justify-between bg-amber-50 border border-amber-200 text-amber-900 px-4 py-2.5 rounded-xl text-sm font-semibold">
              <span>Editing Estimation: {editingNumber}</span>
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  resetForm();
                }}
                className="text-xs font-bold text-amber-800 hover:underline"
              >
                Cancel Edit
              </button>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-600 uppercase mb-1">
                <Building2 className="w-3.5 h-3.5 inline mr-1" />
                Company *
              </label>
              <select
                value={companyId}
                onChange={(e) => setCompanyId(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white"
                required
              >
                <option value="">Select Company</option>
                {companies.map((c) => (
                  <option key={c._id} value={c._id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 uppercase mb-1">Priority</label>
              <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setPriority('Normal')}
                  className={`py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    priority === 'Normal'
                      ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Normal
                </button>
                <button
                  type="button"
                  onClick={() => setPriority('Urgent')}
                  className={`py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    priority === 'Urgent'
                      ? 'bg-[#DC2C2B] text-white shadow-xs'
                      : 'text-slate-500 hover:text-rose-700'
                  }`}
                >
                  Urgent
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 uppercase mb-1">Required Within Date</label>
              <input
                type="date"
                value={requiredWithinDate}
                onChange={(e) => setRequiredWithinDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 uppercase mb-1">Valid Until</label>
              <input
                type="date"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white"
              />
            </div>
          </div>

          <div className="border-t pt-4">
            <h3 className="text-sm font-bold text-gray-800 mb-3 flex items-center gap-1.5">
              <User className="w-4 h-4 text-red-600" /> Estimation Details (Department / Purpose)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="text"
                placeholder="Department / Requested By *"
                value={client.name}
                onChange={(e) => setClient({ ...client, name: e.target.value })}
                className="px-3 py-2 border border-gray-200 rounded-xl text-sm"
                required
              />
              <input
                type="text"
                placeholder="Vendor / Supplier Name (Optional)"
                value={client.company}
                onChange={(e) => setClient({ ...client, company: e.target.value })}
                className="px-3 py-2 border border-gray-200 rounded-xl text-sm"
              />
              <input
                type="text"
                placeholder="Project / Purpose (Optional)"
                value={client.address}
                onChange={(e) => setClient({ ...client, address: e.target.value })}
                className="px-3 py-2 border border-gray-200 rounded-xl text-sm"
              />
            </div>
          </div>

          <div className="border-t pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-gray-800">Line Items</h3>
              <button
                type="button"
                onClick={() => setItems((prev) => [...prev, emptyItem()])}
                className="text-xs font-semibold text-red-600 hover:underline flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add Item
              </button>
            </div>
            {items.map((item, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-end bg-gray-50 p-3 rounded-xl">
                <div className="col-span-12 md:col-span-2">
                  <label className="block text-[11px] font-semibold text-gray-500 mb-1">Category</label>
                  <select
                    value={item.category || 'Stationery'}
                    onChange={(e) => handleItemChange(idx, 'category', e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-sm bg-white"
                  >
                    {ESTIMATION_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                  {item.category === 'Other' && (
                    <input
                      type="text"
                      placeholder="Type custom category"
                      value={item.customCategory || ''}
                      onChange={(e) => handleItemChange(idx, 'customCategory', e.target.value)}
                      className="w-full mt-1.5 px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs bg-white"
                    />
                  )}
                </div>
                <div className="col-span-12 md:col-span-3">
                  <label className="block text-[11px] font-semibold text-gray-500 mb-1">Item / Description *</label>
                  <input
                    type="text"
                    placeholder="e.g. A4 Paper, Burner Plate, Box..."
                    value={item.description}
                    onChange={(e) => handleItemChange(idx, 'description', e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-sm bg-white"
                    required
                  />
                </div>
                <div className="col-span-3 md:col-span-1">
                  <label className="block text-[11px] font-semibold text-gray-500 mb-1">Qty</label>
                  <input
                    type="number"
                    min="1"
                    value={item.quantity}
                    onChange={(e) => handleItemChange(idx, 'quantity', e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-sm bg-white"
                  />
                </div>
                <div className="col-span-4 md:col-span-2">
                  <label className="block text-[11px] font-semibold text-gray-500 mb-1">Unit Cost (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={item.unitPrice}
                    onChange={(e) => handleItemChange(idx, 'unitPrice', e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-sm bg-white"
                  />
                </div>
                <div className="col-span-2 md:col-span-1">
                  <label className="block text-[11px] font-semibold text-gray-500 mb-1">Disc %</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={item.discountPercent}
                    onChange={(e) => handleItemChange(idx, 'discountPercent', e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-sm bg-white"
                  />
                </div>
                <div className="col-span-2 md:col-span-2">
                  <label className="block text-[11px] font-semibold text-gray-500 mb-1">Tax / GST %</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={item.taxPercent}
                    onChange={(e) => handleItemChange(idx, 'taxPercent', e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-sm bg-white"
                  />
                </div>
                <div className="col-span-1 flex justify-center pb-1.5">
                  <button
                    type="button"
                    disabled={items.length === 1}
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-red-500 hover:text-red-700 disabled:opacity-30"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-col md:flex-row justify-between gap-4 border-t pt-4">
            <div className="flex-1 space-y-2">
              <textarea
                rows={2}
                placeholder="Notes (optional)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
              />
              <textarea
                rows={2}
                placeholder="Terms & Conditions"
                value={terms}
                onChange={(e) => setTerms(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
              />
            </div>
            <div className="w-full md:w-72 bg-gray-50 p-4 rounded-xl space-y-1.5 text-sm">
              <div className="flex justify-between text-gray-600">
                <span>Subtotal:</span>
                <span>₹{totals.subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>Discount:</span>
                <span>- ₹{totals.discountTotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>Tax (GST):</span>
                <span>₹{totals.taxTotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between font-bold text-gray-900 text-base border-t pt-2">
                <span>Grand Total:</span>
                <span>₹{totals.grandTotal.toFixed(2)}</span>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  resetForm();
                }}
                className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-800 font-semibold rounded-xl text-sm"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-xl text-sm disabled:opacity-50"
            >
              {submitting ? (editingId ? 'Updating...' : 'Generating...') : (editingId ? 'Update Estimation' : 'Save & Generate Estimation')}
            </button>
          </div>
        </form>
      )}

      {/* 2-Stage Approval KPI Filter Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { id: 'all', label: 'Total Estimations', value: kpiCounts.total, card: 'bg-white border-slate-200', dot: 'bg-slate-400', valCls: 'text-slate-900', lblCls: 'text-slate-600', ring: 'border-slate-400 ring-2 ring-slate-100' },
          { id: 'pending_team_head', label: 'Pending Team Head', value: kpiCounts.head, card: 'bg-amber-50/45 border-amber-200', dot: 'bg-amber-500', valCls: 'text-amber-800', lblCls: 'text-amber-800', ring: 'border-amber-400 ring-2 ring-amber-100' },
          { id: 'pending_accounts', label: 'Pending Accounts (Sam)', value: kpiCounts.accounts, card: 'bg-blue-50/40 border-blue-200', dot: 'bg-blue-500', valCls: 'text-blue-700', lblCls: 'text-blue-800', ring: 'border-blue-400 ring-2 ring-blue-100' },
          { id: 'approved', label: 'Approved & Ready', value: kpiCounts.approved, card: 'bg-emerald-50/45 border-emerald-200', dot: 'bg-emerald-500', valCls: 'text-emerald-700', lblCls: 'text-emerald-800', ring: 'border-emerald-400 ring-2 ring-emerald-100' }
        ].map((k) => (
          <button
            key={k.id}
            type="button"
            onClick={() => setStatusFilter(k.id)}
            className={`text-left border rounded-2xl p-3.5 shadow-xs hover:shadow-sm transition cursor-pointer ${k.card} ${
              statusFilter === k.id ? k.ring : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className={`text-[11px] font-bold uppercase tracking-wide truncate ${k.lblCls}`}>{k.label}</span>
              <span className={`w-2 h-2 rounded-full shrink-0 ${k.dot}`} />
            </div>
            <p className={`text-2xl font-extrabold tabular-nums mt-1 leading-none ${k.valCls}`}>{k.value}</p>
          </button>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-gray-500 text-sm">Loading estimations...</div>
        ) : filteredEstimations.length === 0 ? (
          <div className="p-10 text-center text-gray-500 text-sm">
            No estimations found for this filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Est. No</th>
                  <th className="px-4 py-3">Company</th>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3">Grand Total</th>
                  <th className="px-4 py-3">Status &amp; Accounts Remark</th>
                  <th className="px-4 py-3">Created By</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEstimations.map((est) => {
                  const meta = EST_STATUS_META[est.status] || EST_STATUS_META.pending_team_head;
                  const canHeadAct = (perms.isTeamHead || perms.isAdmin) && est.status === 'pending_team_head';
                  const canAccAct = (perms.isAccountant || perms.isAdmin) && est.status === 'pending_accounts';
                  const canEditEst = perms.isAdmin || !isEstimationLocked(est);
                  return (
                  <tr key={est._id} className="hover:bg-slate-50/70 align-top">
                    <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        <FileText className="w-4 h-4 text-red-600 shrink-0" />
                        {est.estimationNumber}
                      </span>
                      {(est.priority === 'Urgent' || est.requiredWithinDate) && (
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          {est.priority === 'Urgent' && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-extrabold uppercase tracking-wide">
                              Urgent
                            </span>
                          )}
                          {est.requiredWithinDate && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                              <Calendar className="w-2.5 h-2.5" />
                              Within: {formatShortDate(est.requiredWithinDate)}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{est.company?.name || '-'}</td>
                    <td className="px-4 py-3 text-slate-700">{est.client?.name || '-'}</td>
                    <td className="px-4 py-3 font-bold text-slate-900 tabular-nums whitespace-nowrap">
                      ₹{(Number(est.grandTotal) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="px-4 py-3 min-w-[200px]">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${meta.cls}`}>
                        {meta.label}
                      </span>
                      {est.accountsApproval?.processWithinDate && (
                        <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md ml-0 block w-fit">
                          <Calendar className="w-3 h-3" />
                          Process within: {formatShortDate(est.accountsApproval.processWithinDate)}
                        </div>
                      )}
                      {est.accountsApproval?.remark && (
                        <p className="text-[11px] text-slate-700 mt-1">
                          <strong>Accounts:</strong> {est.accountsApproval.remark}
                        </p>
                      )}
                      {est.teamHeadApproval?.remark && (
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          <strong>Head:</strong> {est.teamHeadApproval.remark}
                        </p>
                      )}
                      {est.status === 'rejected' && est.rejectionReason && (
                        <p className="text-[11px] text-rose-600 font-semibold mt-0.5">
                          Reason: {est.rejectionReason}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{est.createdByName || '-'}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        {canHeadAct && (
                          <button
                            type="button"
                            onClick={() => { setHeadRemark(''); setHeadModalEst(est); }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-lg cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Head Approve
                          </button>
                        )}
                        {canAccAct && (
                          <button
                            type="button"
                            onClick={() => { setProcessWithinDate(''); setAuditRemark(''); setAuditModalEst(est); }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                          >
                            <Clock className="w-3.5 h-3.5" /> Audit / Remark
                          </button>
                        )}
                        {canEditEst ? (
                          <button
                            onClick={() => handleEdit(est)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs font-semibold rounded-lg cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" /> Edit
                          </button>
                        ) : (
                          <span
                            title="Locked after Team Head approval"
                            className="inline-flex items-center gap-1 px-2 py-1.5 bg-slate-50 text-slate-500 border border-slate-200 text-[11px] font-semibold rounded-lg"
                          >
                            <Lock className="w-3 h-3" /> Locked
                          </span>
                        )}
                        <button
                          onClick={() => handleViewPdf(est)}
                          disabled={loadingPdfId === est._id}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60"
                        >
                          <Eye className="w-3.5 h-3.5" /> {loadingPdfId === est._id ? 'Loading...' : 'View'}
                        </button>
                        <button
                          onClick={() => handleDownloadPdf(est)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-900 hover:bg-black text-white text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" /> PDF
                        </button>
                        {perms.isAdmin && (
                          <button
                            onClick={() => handleDelete(est)}
                            title="Delete estimation (Admin only)"
                            className="inline-flex items-center gap-1 px-2 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Team Head Approval Modal */}
      {headModalEst && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={() => setHeadModalEst(null)}>
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Team Head Approval</h3>
                <p className="text-xs text-slate-600">{headModalEst.estimationNumber} · {headModalEst.client?.name}</p>
              </div>
              <button onClick={() => setHeadModalEst(null)} className="p-1 rounded hover:bg-slate-100">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <p className="text-xs text-slate-700 bg-amber-50 border border-amber-200 rounded-xl p-3">
              Approving will forward this estimation to <strong>Auditing / Accounts Team (Sam)</strong> for final processing &amp; remark.
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Team Head Remark (Optional)</label>
              <textarea
                rows={3}
                value={headRemark}
                onChange={(e) => setHeadRemark(e.target.value)}
                placeholder="e.g. Checked rates & quantities, forward to Accounts..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-slate-500"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={savingHead}
                onClick={() => handleTeamHeadSubmit('reject')}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <XCircle className="w-4 h-4" /> Reject
              </button>
              <button
                type="button"
                disabled={savingHead}
                onClick={() => handleTeamHeadSubmit('approve')}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4" /> Approve &amp; Forward
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Auditing / Accounts Team (Sam) Remark & Process Within Date Modal */}
      {auditModalEst && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={() => setAuditModalEst(null)}>
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Auditing / Accounts Review</h3>
                <p className="text-xs text-slate-600">{auditModalEst.estimationNumber} · ₹{(Number(auditModalEst.grandTotal) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
              </div>
              <button onClick={() => setAuditModalEst(null)} className="p-1 rounded hover:bg-slate-100">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Process Within Date <span className="text-rose-600">* (Required for Approve)</span>
              </label>
              <input
                type="date"
                value={processWithinDate}
                onChange={(e) => setProcessWithinDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Accounts / Auditing Remark</label>
              <textarea
                rows={3}
                value={auditRemark}
                onChange={(e) => setAuditRemark(e.target.value)}
                placeholder="e.g. Budget verified. Process within date mentioned."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={savingAudit}
                onClick={() => handleAccountsSubmit('reject')}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <XCircle className="w-4 h-4" /> Reject
              </button>
              <button
                type="button"
                disabled={savingAudit}
                onClick={() => handleAccountsSubmit('approve')}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4" /> Approve &amp; Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Same-tab In-Page PDF Preview Modal */}
      {pdfPreview && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-3 sm:p-5"
          onClick={closePdfPreview}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-5xl h-[90vh] flex flex-col shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-slate-200 bg-slate-50">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                  {pdfPreview.est?.estimationNumber}
                </h3>
                <p className="text-xs text-slate-600 truncate">
                  {pdfPreview.est?.company?.name || '-'} · {pdfPreview.est?.client?.name || '-'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadPdf(pdfPreview.est)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-black text-white text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Download PDF
                </button>
                <button
                  type="button"
                  onClick={closePdfPreview}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-semibold cursor-pointer"
                >
                  <X className="w-4 h-4" /> Close
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-200">
              <iframe
                src={pdfPreview.url}
                title={`Estimation ${pdfPreview.est?.estimationNumber || 'PDF'}`}
                className="w-full h-full border-0"
              />
            </div>
          </div>
        </div>
      )}

      {viewEst && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="text-lg font-bold text-gray-900">{viewEst.estimationNumber}</h3>
                <p className="text-xs text-gray-500">
                  {viewEst.company?.name || '-'} • Prepared for: {viewEst.client?.name || '-'}
                </p>
              </div>
              <button onClick={() => setViewEst(null)} className="text-gray-400 hover:text-gray-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-gray-50 text-gray-500 uppercase">
                  <tr>
                    <th className="px-3 py-2">Description</th>
                    <th className="px-3 py-2 text-right">Qty</th>
                    <th className="px-3 py-2 text-right">Rate</th>
                    <th className="px-3 py-2 text-right">Disc%</th>
                    <th className="px-3 py-2 text-right">Tax%</th>
                    <th className="px-3 py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(viewEst.items || []).map((it, i) => (
                    <tr key={i}>
                      <td className="px-3 py-2 font-medium text-gray-800">{it.description}</td>
                      <td className="px-3 py-2 text-right">{it.quantity}</td>
                      <td className="px-3 py-2 text-right">₹{(Number(it.unitPrice) || 0).toFixed(2)}</td>
                      <td className="px-3 py-2 text-right">{it.discountPercent}%</td>
                      <td className="px-3 py-2 text-right">{it.taxPercent}%</td>
                      <td className="px-3 py-2 text-right font-semibold">₹{(Number(it.lineTotal) || 0).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end border-t pt-3 text-sm font-bold text-gray-900">
              Grand Total: ₹{(Number(viewEst.grandTotal) || 0).toFixed(2)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
