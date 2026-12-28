import React, { useState, useEffect, useMemo, useRef } from 'react';
import API from '../services/api';
import LogoSpinner from '../components/LogoSpinner';
import { useAuth } from '../context/AuthContext';
import {
  FileText,
  Plus,
  Search,
  Filter,
  Download,
  Printer,
  Eye,
  Edit,
  Trash2,
  RefreshCw,
  CheckCircle2,
  Clock,
  AlertCircle,
  Building2,
  DollarSign,
  ArrowRight,
  Send,
  X,
  FileCheck,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';

const AdminInvoices = ({ defaultType = 'invoice' }) => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState(defaultType); // 'invoice' | 'quotation'
  const [invoices, setInvoices] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCompany, setSelectedCompany] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Modals
  const [modalOpen, setModalOpen] = useState(false);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [actionSuccess, setActionSuccess] = useState(null);

  // Form State
  const [formType, setFormType] = useState('invoice');
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({
    invoiceNumber: '',
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    customerAddress: '',
    customerGst: '',
    companyId: '',
    invoiceDate: new Date().toISOString().split('T')[0],
    validUntil: '',
    paymentStatus: 'pending',
    hsnCode: '7321',
    taxRate: 18,
    discount: 0,
    notes: '',
    terms: 'Payment due within 15 days of invoice date.',
    items: [
      { name: 'Commercial Rocket Stove', price: 6500, qty: 1, total: 6500, hsn: '7321', unit: 'pcs' }
    ]
  });

  const printRef = useRef(null);

  // Fetch Invoices and Companies
  const fetchData = async () => {
    try {
      setLoading(true);
      const [invRes, compRes] = await Promise.all([
        API.get(`/invoices?type=${activeTab}`),
        API.get('/companies')
      ]);

      if (invRes.data?.data) {
        setInvoices(invRes.data.data);
      }
      if (compRes.data?.data) {
        setCompanies(compRes.data.data);
      }
    } catch (err) {
      console.error('Error fetching invoices/companies:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [activeTab]);

  // Calculations for Form
  const formCalculations = useMemo(() => {
    const subtotal = formData.items.reduce((sum, item) => sum + (parseFloat(item.total) || 0), 0);
    const discount = parseFloat(formData.discount) || 0;
    const taxableValue = Math.max(0, subtotal - discount);
    const taxRate = parseFloat(formData.taxRate) || 0;
    const tax = Math.round((taxableValue * (taxRate / 100)) * 100) / 100;
    const grandTotal = Math.round((taxableValue + tax) * 100) / 100;
    return { subtotal, discount, taxableValue, tax, grandTotal };
  }, [formData.items, formData.discount, formData.taxRate]);

  // Statistics
  const stats = useMemo(() => {
    const totalCount = invoices.length;
    const totalAmount = invoices.reduce((sum, inv) => sum + (inv.grandTotal || 0), 0);
    const paidCount = invoices.filter(inv => inv.paymentStatus === 'paid').length;
    const pendingCount = invoices.filter(inv => inv.paymentStatus === 'pending').length;
    return { totalCount, totalAmount, paidCount, pendingCount };
  }, [invoices]);

  // Filtered List
  const filteredInvoices = useMemo(() => {
    return invoices.filter(inv => {
      const matchSearch = 
        !search.trim() ||
        inv.invoiceNumber?.toLowerCase().includes(search.toLowerCase()) ||
        inv.customerName?.toLowerCase().includes(search.toLowerCase()) ||
        inv.customerPhone?.includes(search);

      const matchCompany = 
        selectedCompany === 'all' || 
        inv.companyId?._id === selectedCompany || 
        inv.companyId === selectedCompany ||
        inv.company?._id === selectedCompany;

      const matchStatus = 
        statusFilter === 'all' || 
        inv.paymentStatus === statusFilter;

      return matchSearch && matchCompany && matchStatus;
    });
  }, [invoices, search, selectedCompany, statusFilter]);

  // Open Create Modal
  const handleOpenCreate = async () => {
    setEditingId(null);
    setFormType(activeTab);
    const defaultComp = companies.find(c => c.isDefault) || companies[0];

    try {
      const numRes = await API.get(`/invoices/next-number?type=${activeTab}`);
      const autoNum = numRes.data?.nextNumber || '';
      setFormData({
        invoiceNumber: autoNum,
        customerName: '',
        customerPhone: '',
        customerEmail: '',
        customerAddress: '',
        customerGst: '',
        companyId: defaultComp ? defaultComp._id : '',
        invoiceDate: new Date().toISOString().split('T')[0],
        validUntil: '',
        paymentStatus: 'pending',
        hsnCode: defaultComp?.defaultHsn || '7321',
        taxRate: defaultComp?.defaultGstRate || 18,
        discount: 0,
        notes: '',
        terms: 'Payment due within 15 days of invoice date.',
        items: [
          { name: 'Commercial Rocket Stove', price: 6500, qty: 1, total: 6500, hsn: '7321', unit: 'pcs' }
        ]
      });
    } catch {
      setFormData({
        invoiceNumber: '',
        customerName: '',
        customerPhone: '',
        customerEmail: '',
        customerAddress: '',
        customerGst: '',
        companyId: defaultComp ? defaultComp._id : '',
        invoiceDate: new Date().toISOString().split('T')[0],
        validUntil: '',
        paymentStatus: 'pending',
        hsnCode: '7321',
        taxRate: 18,
        discount: 0,
        notes: '',
        terms: 'Payment due within 15 days of invoice date.',
        items: [
          { name: 'Commercial Rocket Stove', price: 6500, qty: 1, total: 6500, hsn: '7321', unit: 'pcs' }
        ]
      });
    }
    setModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (inv) => {
    setEditingId(inv._id);
    setFormType(inv.type || activeTab);
    setFormData({
      invoiceNumber: inv.invoiceNumber || '',
      customerName: inv.customerName || '',
      customerPhone: inv.customerPhone || '',
      customerEmail: inv.customerEmail || '',
      customerAddress: inv.customerAddress || '',
      customerGst: inv.customerGst || '',
      companyId: inv.companyId?._id || inv.companyId || '',
      invoiceDate: inv.invoiceDate ? new Date(inv.invoiceDate).toISOString().split('T')[0] : '',
      validUntil: inv.validUntil ? new Date(inv.validUntil).toISOString().split('T')[0] : '',
      paymentStatus: inv.paymentStatus || 'pending',
      hsnCode: inv.hsnCode || '7321',
      taxRate: inv.taxRate ?? 18,
      discount: inv.discount || 0,
      notes: inv.notes || '',
      terms: inv.terms || '',
      items: inv.items?.length ? inv.items.map(it => ({
        name: it.name,
        price: it.price,
        qty: it.qty,
        total: it.total,
        hsn: it.hsn || inv.hsnCode || '7321',
        unit: it.unit || 'pcs'
      })) : [{ name: 'Commercial Rocket Stove', price: 6500, qty: 1, total: 6500, hsn: '7321', unit: 'pcs' }]
    });
    setModalOpen(true);
  };

  // Line item handlers
  const handleItemChange = (index, field, value) => {
    const updated = [...formData.items];
    updated[index][field] = value;
    if (field === 'price' || field === 'qty') {
      const price = parseFloat(field === 'price' ? value : updated[index].price) || 0;
      const qty = parseFloat(field === 'qty' ? value : updated[index].qty) || 0;
      updated[index].total = Math.round(price * qty * 100) / 100;
    }
    setFormData({ ...formData, items: updated });
  };

  const handleAddItem = () => {
    setFormData({
      ...formData,
      items: [
        ...formData.items,
        { name: '', price: 0, qty: 1, total: 0, hsn: formData.hsnCode || '7321', unit: 'pcs' }
      ]
    });
  };

  const handleRemoveItem = (index) => {
    if (formData.items.length <= 1) return;
    const updated = formData.items.filter((_, i) => i !== index);
    setFormData({ ...formData, items: updated });
  };

  // Submit Invoice / Quotation
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.customerName.trim()) {
      alert('Please enter customer name');
      return;
    }
    try {
      setSubmitting(true);
      const payload = {
        ...formData,
        type: formType
      };

      if (editingId) {
        await API.put(`/invoices/${editingId}`, payload);
        setActionSuccess('Record updated successfully');
      } else {
        await API.post('/invoices', payload);
        setActionSuccess(`${formType === 'quotation' ? 'Quotation' : 'Invoice'} created successfully`);
      }

      setModalOpen(false);
      fetchData();
      setTimeout(() => setActionSuccess(null), 3000);
    } catch (err) {
      console.error('Error saving invoice:', err);
      alert(err.response?.data?.message || 'Error saving invoice');
    } finally {
      setSubmitting(false);
    }
  };

  // Convert Quotation to Invoice
  const handleConvertToInvoice = async (quotation) => {
    if (!window.confirm(`Convert Quotation ${quotation.invoiceNumber} to an official Invoice?`)) {
      return;
    }
    try {
      setLoading(true);
      await API.put(`/invoices/${quotation._id}`, {
        convertQuotationToInvoice: true
      });
      setActionSuccess('Quotation converted to Invoice successfully!');
      fetchData();
      setTimeout(() => setActionSuccess(null), 3000);
    } catch (err) {
      alert(err.response?.data?.message || 'Error converting quotation');
    } finally {
      setLoading(false);
    }
  };

  // Delete Invoice
  const handleDelete = async (id, invNum) => {
    if (!window.confirm(`Permanently delete ${invNum}? This action cannot be undone.`)) {
      return;
    }
    try {
      await API.delete(`/invoices/${id}`);
      setActionSuccess('Record deleted');
      fetchData();
      setTimeout(() => setActionSuccess(null), 3000);
    } catch (err) {
      alert(err.response?.data?.message || 'Error deleting invoice');
    }
  };

  // Trigger Print
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Top Banner & Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-4 sm:p-6 rounded-2xl border border-slate-200 shadow-xs">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-red-50 text-[#DC2C2B] border border-red-200">
              Commercial Sales & Billing
            </span>
            <span className="text-xs text-slate-400 font-medium">Single Unified Engine</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
            {activeTab === 'quotation' ? 'Quotations Management' : 'Invoices & Billing'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Create, track, disburse, and export GST-compliant documents across all 9 corporate entities.
          </p>
        </div>

        {/* Tab Selector & Create Action */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              onClick={() => setActiveTab('invoice')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                activeTab === 'invoice'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Invoices
            </button>
            <button
              onClick={() => setActiveTab('quotation')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                activeTab === 'quotation'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Quotations
            </button>
          </div>

          <button
            onClick={handleOpenCreate}
            className="flex items-center gap-2 px-4 py-2.5 bg-[#DC2C2B] hover:bg-[#b82322] text-white rounded-xl text-xs font-bold shadow-sm transition-all hover:scale-102"
          >
            <Plus className="w-4 h-4" />
            <span>Create {activeTab === 'quotation' ? 'Quotation' : 'Invoice'}</span>
          </button>
        </div>
      </div>

      {actionSuccess && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-bold flex items-center gap-2 animate-fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* Stats Summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total {activeTab === 'quotation' ? 'Quotations' : 'Invoices'}</span>
          <div className="text-2xl font-black text-slate-900">{stats.totalCount}</div>
          <span className="text-[11px] text-slate-500 font-medium">Recorded in single EMS database</span>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Value</span>
          <div className="text-2xl font-black text-slate-900">₹{stats.totalAmount.toLocaleString('en-IN')}</div>
          <span className="text-[11px] text-slate-500 font-medium">Cumulative gross turnover</span>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <span className="text-xs font-bold text-emerald-600 uppercase tracking-wider">Paid / Settled</span>
          <div className="text-2xl font-black text-emerald-700">{stats.paidCount}</div>
          <span className="text-[11px] text-emerald-600/80 font-medium">Confirmed receipts</span>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <span className="text-xs font-bold text-amber-600 uppercase tracking-wider">Pending Settlement</span>
          <div className="text-2xl font-black text-amber-700">{stats.pendingCount}</div>
          <span className="text-[11px] text-amber-600/80 font-medium">Awaiting payment</span>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 min-w-[280px]">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by customer, phone, or invoice number..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-[#DC2C2B] transition-colors"
            />
          </div>

          <select
            value={selectedCompany}
            onChange={(e) => setSelectedCompany(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-[#DC2C2B]"
          >
            <option value="all">All Companies (9 Firms)</option>
            {companies.map(c => (
              <option key={c._id} value={c._id}>{c.name}</option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-[#DC2C2B]"
          >
            <option value="all">All Payment Statuses</option>
            <option value="paid">Paid</option>
            <option value="pending">Pending</option>
            <option value="partially_paid">Partially Paid</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>

        <button
          onClick={fetchData}
          className="p-2 text-slate-500 hover:text-slate-800 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200 transition-colors"
          title="Refresh List"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {/* Invoices Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-16 flex flex-col items-center justify-center space-y-3">
            <LogoSpinner label={`Loading ${activeTab === 'quotation' ? 'Quotations' : 'Invoices'}...`} />
          </div>
        ) : filteredInvoices.length === 0 ? (
          <div className="p-16 text-center space-y-3">
            <FileText className="w-12 h-12 text-slate-300 mx-auto" />
            <h3 className="text-base font-bold text-slate-700">No {activeTab}s found</h3>
            <p className="text-xs text-slate-400">Try adjusting your search criteria or create a new one.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Doc #</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Customer Details</th>
                  <th className="py-3 px-4">Company Entity</th>
                  <th className="py-3 px-4 text-center">Items</th>
                  <th className="py-3 px-4 text-right">Grand Total</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredInvoices.map((inv) => {
                  const compName = inv.company?.name || inv.companyId?.name || 'THE SM GROUPS';
                  return (
                    <tr key={inv._id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">
                        {inv.invoiceNumber}
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {inv.invoiceDate ? new Date(inv.invoiceDate).toLocaleDateString('en-GB') : '-'}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{inv.customerName}</div>
                        {inv.customerPhone && (
                          <div className="text-[11px] text-slate-400 font-mono">{inv.customerPhone}</div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                          <Building2 className="w-3 h-3 text-slate-400" />
                          <span className="truncate max-w-[140px]">{compName}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-bold text-[11px]">
                          {inv.items?.length || 1} item{inv.items?.length > 1 ? 's' : ''}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-black text-slate-900 whitespace-nowrap">
                        ₹{(inv.grandTotal || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                          inv.paymentStatus === 'paid'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : inv.paymentStatus === 'pending'
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-slate-100 text-slate-700'
                        }`}>
                          {inv.paymentStatus || 'pending'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {activeTab === 'quotation' && (
                            <button
                              onClick={() => handleConvertToInvoice(inv)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-[11px] border border-emerald-200 transition-colors"
                              title="Convert Quotation to Tax Invoice"
                            >
                              Convert to Invoice
                            </button>
                          )}
                          <button
                            onClick={() => {
                              setSelectedInvoice(inv);
                              setPreviewModalOpen(true);
                            }}
                            className="p-1.5 text-slate-500 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                            title="Preview & Print"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleOpenEdit(inv)}
                            className="p-1.5 text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                            title="Edit"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          {user?.role === 'admin' && (
                            <button
                              onClick={() => handleDelete(inv._id, inv.invoiceNumber)}
                              className="p-1.5 text-rose-600 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 rounded-lg transition-colors"
                              title="Delete"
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

      {/* CREATE / EDIT MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 animate-scale-up">
            <div className="sticky top-0 bg-white/95 backdrop-blur-xs border-b border-slate-200 p-6 flex items-center justify-between z-10">
              <div>
                <span className="text-xs font-bold text-[#DC2C2B] uppercase tracking-wider">
                  {formType === 'quotation' ? 'Quotation Generator' : 'GST Invoice Generator'}
                </span>
                <h2 className="text-xl font-black text-slate-900">
                  {editingId ? 'Edit' : 'Create'} {formType === 'quotation' ? 'Quotation' : 'Invoice'}
                </h2>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-700 bg-slate-100 rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-6">
              {/* Top Row: Doc Number, Company, Date, Status */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Doc Number</label>
                  <input
                    type="text"
                    required
                    value={formData.invoiceNumber}
                    onChange={(e) => setFormData({ ...formData, invoiceNumber: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Entity / Letterhead</label>
                  <select
                    value={formData.companyId}
                    onChange={(e) => setFormData({ ...formData, companyId: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium"
                  >
                    {companies.map(c => (
                      <option key={c._id} value={c._id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={formData.invoiceDate}
                    onChange={(e) => setFormData({ ...formData, invoiceDate: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Payment Status</label>
                  <select
                    value={formData.paymentStatus}
                    onChange={(e) => setFormData({ ...formData, paymentStatus: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium"
                  >
                    <option value="pending">Pending</option>
                    <option value="paid">Paid</option>
                    <option value="partially_paid">Partially Paid</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
              </div>

              {/* Customer Details */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 space-y-4">
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block">Customer Information</span>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">Customer / Firm Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Ramesh Traders"
                      value={formData.customerName}
                      onChange={(e) => setFormData({ ...formData, customerName: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">Phone Number</label>
                    <input
                      type="text"
                      placeholder="e.g. 9876543210"
                      value={formData.customerPhone}
                      onChange={(e) => setFormData({ ...formData, customerPhone: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">Customer GSTIN</label>
                    <input
                      type="text"
                      placeholder="33AAAAA0000A1Z5"
                      value={formData.customerGst}
                      onChange={(e) => setFormData({ ...formData, customerGst: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">Billing & Delivery Address</label>
                  <input
                    type="text"
                    placeholder="Full street address, city, state and pincode"
                    value={formData.customerAddress}
                    onChange={(e) => setFormData({ ...formData, customerAddress: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs"
                  />
                </div>
              </div>

              {/* Line Items */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">Line Items</span>
                  <button
                    type="button"
                    onClick={handleAddItem}
                    className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {formData.items.map((item, index) => (
                    <div key={index} className="grid grid-cols-12 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200 items-center">
                      <div className="col-span-5">
                        <input
                          type="text"
                          required
                          placeholder="Item Description / Model"
                          value={item.name}
                          onChange={(e) => handleItemChange(index, 'name', e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                        />
                      </div>
                      <div className="col-span-2">
                        <input
                          type="text"
                          placeholder="HSN"
                          value={item.hsn}
                          onChange={(e) => handleItemChange(index, 'hsn', e.target.value)}
                          className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                        />
                      </div>
                      <div className="col-span-2">
                        <input
                          type="number"
                          placeholder="Price"
                          value={item.price}
                          onChange={(e) => handleItemChange(index, 'price', e.target.value)}
                          className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                        />
                      </div>
                      <div className="col-span-1">
                        <input
                          type="number"
                          placeholder="Qty"
                          value={item.qty}
                          onChange={(e) => handleItemChange(index, 'qty', e.target.value)}
                          className="w-full px-1.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-center font-bold"
                        />
                      </div>
                      <div className="col-span-1 text-right font-black text-slate-900 text-xs font-mono">
                        ₹{(item.total || 0).toLocaleString('en-IN')}
                      </div>
                      <div className="col-span-1 text-right">
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(index)}
                          className="p-1.5 text-rose-500 hover:text-rose-700 rounded-lg hover:bg-rose-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Financial Calculation Summary */}
              <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-3">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">Discount (₹)</label>
                    <input
                      type="number"
                      value={formData.discount}
                      onChange={(e) => setFormData({ ...formData, discount: e.target.value })}
                      className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">GST Rate (%)</label>
                    <select
                      value={formData.taxRate}
                      onChange={(e) => setFormData({ ...formData, taxRate: e.target.value })}
                      className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs"
                    >
                      <option value="0">0% (Nil)</option>
                      <option value="5">5%</option>
                      <option value="12">12%</option>
                      <option value="18">18% (Standard)</option>
                      <option value="28">28%</option>
                    </select>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] font-bold text-slate-500 uppercase block">Subtotal</span>
                    <span className="text-sm font-bold text-slate-900 font-mono">₹{formCalculations.subtotal.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] font-bold text-[#DC2C2B] uppercase block">Grand Total</span>
                    <span className="text-xl font-black text-[#DC2C2B] font-mono">₹{formCalculations.grandTotal.toLocaleString('en-IN')}</span>
                  </div>
                </div>
              </div>

              {/* Submit Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 rounded-xl bg-[#DC2C2B] hover:bg-[#b82322] text-white text-xs font-bold shadow-sm flex items-center gap-2"
                >
                  {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingId ? 'Update' : 'Generate'} {formType === 'quotation' ? 'Quotation' : 'Invoice'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PREVIEW & PRINT MODAL */}
      {previewModalOpen && selectedInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200 animate-scale-up">
            <div className="sticky top-0 bg-white/95 backdrop-blur-xs border-b border-slate-200 p-4 flex items-center justify-between z-10 print:hidden">
              <span className="text-xs font-bold text-slate-500 uppercase">Document Preview</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={handlePrint}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-2"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / Save PDF</span>
                </button>
                <button
                  onClick={() => setPreviewModalOpen(false)}
                  className="p-2 text-slate-400 hover:text-slate-700 bg-slate-100 rounded-xl"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Printable Invoice Page */}
            <div ref={printRef} className="p-8 space-y-6 text-slate-800">
              {/* Header */}
              <div className="flex justify-between items-start border-b border-slate-200 pb-6">
                <div>
                  <h2 className="text-2xl font-black text-slate-900 uppercase tracking-tight">
                    {selectedInvoice.company?.name || 'THE SM GROUPS'}
                  </h2>
                  <p className="text-xs text-slate-500 max-w-sm mt-1 leading-relaxed">
                    {selectedInvoice.company?.address || '2nd Floor, Om Shiva Towers, 239 Advaitha Ashram Road, Fairlands, Salem, Tamil Nadu - 636004'}
                  </p>
                  <div className="text-xs font-mono mt-1 text-slate-600">
                    GSTIN: <strong>{selectedInvoice.company?.gst || '33CGAPR5799F1Z1'}</strong> | Phone: {selectedInvoice.company?.phone || '+91 9488316728'}
                  </div>
                </div>
                <div className="text-right">
                  <span className="px-3 py-1 rounded-lg text-xs font-black uppercase tracking-wider bg-red-100 text-[#DC2C2B]">
                    {selectedInvoice.type === 'quotation' ? 'OFFICIAL QUOTATION' : 'TAX INVOICE'}
                  </span>
                  <div className="text-lg font-black text-slate-900 font-mono mt-2">
                    {selectedInvoice.invoiceNumber}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Date: {new Date(selectedInvoice.invoiceDate || selectedInvoice.createdAt).toLocaleDateString('en-GB')}
                  </div>
                </div>
              </div>

              {/* Billed To */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">Billed To</span>
                <div className="font-bold text-slate-900 text-sm">{selectedInvoice.customerName}</div>
                {selectedInvoice.customerPhone && <div className="text-xs text-slate-600 font-mono">{selectedInvoice.customerPhone}</div>}
                {selectedInvoice.customerAddress && <div className="text-xs text-slate-600 mt-0.5">{selectedInvoice.customerAddress}</div>}
                {selectedInvoice.customerGst && <div className="text-xs text-slate-600 mt-0.5 font-mono">GSTIN: {selectedInvoice.customerGst}</div>}
              </div>

              {/* Items Table */}
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-300 text-[11px] font-bold text-slate-600 uppercase">
                    <th className="py-2">Item Description</th>
                    <th className="py-2 text-center">HSN</th>
                    <th className="py-2 text-center">Qty</th>
                    <th className="py-2 text-right">Rate</th>
                    <th className="py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {selectedInvoice.items?.map((it, idx) => (
                    <tr key={idx}>
                      <td className="py-2.5 font-medium text-slate-900">{it.name}</td>
                      <td className="py-2.5 text-center text-slate-500 font-mono">{it.hsn || selectedInvoice.hsnCode}</td>
                      <td className="py-2.5 text-center font-bold">{it.qty} {it.unit || 'pcs'}</td>
                      <td className="py-2.5 text-right font-mono">₹{it.price?.toLocaleString('en-IN')}</td>
                      <td className="py-2.5 text-right font-bold font-mono">₹{it.total?.toLocaleString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Totals Summary */}
              <div className="flex justify-end pt-4 border-t border-slate-200">
                <div className="w-64 space-y-2 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal:</span>
                    <span className="font-mono">₹{(selectedInvoice.subtotal || 0).toLocaleString('en-IN')}</span>
                  </div>
                  {selectedInvoice.discount > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>Discount:</span>
                      <span className="font-mono">-₹{selectedInvoice.discount?.toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  {selectedInvoice.taxRate > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>GST ({selectedInvoice.taxRate}%):</span>
                      <span className="font-mono">₹{(selectedInvoice.tax || 0).toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-base font-black text-slate-900 pt-2 border-t border-slate-300">
                    <span>Grand Total:</span>
                    <span className="font-mono text-[#DC2C2B]">₹{(selectedInvoice.grandTotal || 0).toLocaleString('en-IN')}</span>
                  </div>
                </div>
              </div>

              {/* Bank Details & Signature */}
              <div className="grid grid-cols-2 gap-6 pt-6 border-t border-slate-200">
                <div className="text-[11px] space-y-1 text-slate-600">
                  <span className="font-bold text-slate-800 uppercase block mb-1">Bank Payment Details:</span>
                  <div>Account: <strong>{selectedInvoice.company?.bankDetails?.accountName || 'THE SM GROUPS'}</strong></div>
                  <div>Bank: {selectedInvoice.company?.bankDetails?.bankName || 'CITY UNION BANK'}</div>
                  <div>A/C No: <strong className="font-mono">{selectedInvoice.company?.bankDetails?.accountNumber || '510909010317651'}</strong></div>
                  <div>IFSC: <strong className="font-mono">{selectedInvoice.company?.bankDetails?.ifscCode || 'CIUB0000188'}</strong></div>
                  <div>Branch: {selectedInvoice.company?.bankDetails?.branchName || 'FAIRLANDS'}</div>
                </div>
                <div className="text-right flex flex-col justify-end items-end space-y-2">
                  <div className="text-xs font-bold text-slate-700">For {selectedInvoice.company?.name || 'THE SM GROUPS'}</div>
                  <div className="w-32 h-12 border-b border-dashed border-slate-300 flex items-center justify-center text-slate-300 italic text-[11px]">
                    Authorized Signatory
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminInvoices;
