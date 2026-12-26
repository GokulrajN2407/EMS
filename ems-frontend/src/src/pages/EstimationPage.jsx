import React, { useEffect, useState, useMemo } from 'react';
import { FileText, Plus, Trash2, Download, Building2, User, Calculator, Eye, Pencil, X } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';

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

  const [companyId, setCompanyId] = useState('');
  const [validUntil, setValidUntil] = useState('');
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
    setNotes('');
    setTerms('1. Validity: 15 days from issue.\n2. Taxes as applicable.');
    setClient({ name: '', company: '', email: '', phone: '', gst: '', address: '' });
    setItems([emptyItem()]);
    if (companies.length > 0) setCompanyId(companies[0]._id);
  };

  const handleEdit = (est) => {
    setEditingId(est._id);
    setEditingNumber(est.estimationNumber || '');
    setCompanyId(est.company?._id || est.company || '');
    setValidUntil(est.validUntil ? String(est.validUntil).slice(0, 10) : '');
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

  const handleViewPdf = async (est) => {
    try {
      const res = await api.get(`/estimations/${est._id}/pdf`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      window.open(url, '_blank');
    } catch (err) {
      toast.error('Failed to open PDF');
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
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-600 uppercase mb-1">
                <Building2 className="w-3.5 h-3.5 inline mr-1" />
                Company *
              </label>
              <select
                value={companyId}
                onChange={(e) => setCompanyId(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                required
              >
                <option value="">Select Company</option>
                {companies.map((c) => (
                  <option key={c._id} value={c._id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 uppercase mb-1">Valid Until</label>
              <input
                type="date"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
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

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-gray-500 text-sm">Loading estimations...</div>
        ) : estimations.length === 0 ? (
          <div className="p-10 text-center text-gray-500 text-sm">
            No estimations yet. Click <strong>New Estimation</strong> to create one.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-4 py-3">Est. No</th>
                  <th className="px-4 py-3">Company</th>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3">Grand Total</th>
                  <th className="px-4 py-3">Created By</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {estimations.map((est) => (
                  <tr key={est._id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-semibold text-gray-900 flex items-center gap-2">
                      <FileText className="w-4 h-4 text-red-600" />
                      {est.estimationNumber}
                    </td>
                    <td className="px-4 py-3 text-gray-700">{est.company?.name || '-'}</td>
                    <td className="px-4 py-3 text-gray-700">{est.client?.name || '-'}</td>
                    <td className="px-4 py-3 font-semibold text-gray-900">
                      ₹{(Number(est.grandTotal) || 0).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-gray-500">{est.createdByName || '-'}</td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      <button
                        onClick={() => handleEdit(est)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold rounded-lg"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        onClick={() => handleViewPdf(est)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View
                      </button>
                      <button
                        onClick={() => handleDownloadPdf(est)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gray-900 hover:bg-black text-white text-xs font-semibold rounded-lg"
                      >
                        <Download className="w-3.5 h-3.5" />
                        PDF
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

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
