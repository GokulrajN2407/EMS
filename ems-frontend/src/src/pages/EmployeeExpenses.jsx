import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import API, { clearApiCache } from '../services/api';
import LogoSpinner from '../components/LogoSpinner';
import { 
  Receipt, 
  Plus, 
  Clock, 
  CheckCircle2, 
  XCircle, 
  Banknote, 
  FileText, 
  Calendar, 
  Search, 
  Trash2, 
  Image as ImageIcon, 
  X, 
  AlertCircle,
  Eye
} from 'lucide-react';

const CATEGORIES = [
  'Daily Allowance',
  'Advance',
  'Travel & Commute',
  'Meals & Entertainment',
  'Office Supplies',
  'Client Meeting',
  'Equipment & Hardware',
  'Training & Courses',
  'Internet & Phone',
  'Medical',
  'Other'
];

const getDefaultAdvanceDate = () => {
  const d = new Date();
  d.setDate(d.getDate() + 2);
  return d.toISOString().split('T')[0];
};

const EmployeeExpenses = () => {
  const [expenses, setExpenses] = useState([]);
  const [summary, setSummary] = useState(null);
  const [policy, setPolicy] = useState(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('All');
  const [searchTerm, setSearchTerm] = useState('');
  
  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [previewReceipt, setPreviewReceipt] = useState(null);

  // Form state
  const [formData, setFormData] = useState({
    title: '',
    category: 'Travel & Commute',
    amount: '',
    expenseDate: new Date().toISOString().split('T')[0],
    requiredDate: getDefaultAdvanceDate(),
    description: '',
    receiptUrl: ''
  });
  const [formError, setFormError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const fetchExpenses = async () => {
    try {
      setLoading(true);
      const res = await API.get('/expenses/my', {
        headers: { 'x-skip-cache': 'true' }
      });
      setExpenses(res.data.expenses || []);
      setSummary(res.data.summary || null);
      setPolicy(res.data.policy || null);
    } catch (err) {
      console.error('Failed to fetch expenses', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExpenses();
  }, []);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const processReceiptFile = (file) => {
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setFormError('Receipt must be an image file (PNG, JPG, WebP).');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setFormError('Receipt image must be smaller than 5MB.');
      return;
    }

    setFormError('');
    const reader = new FileReader();
    reader.onloadend = () => {
      setFormData(prev => ({ ...prev, receiptUrl: reader.result }));
    };
    reader.readAsDataURL(file);
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    processReceiptFile(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    processReceiptFile(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!formData.title.trim()) {
      setFormError('Please enter a title or purpose for this expense.');
      return;
    }

    if (!formData.amount || Number(formData.amount) <= 0) {
      setFormError('Please enter a valid expense amount.');
      return;
    }

    if (formData.category === 'Daily Allowance' && Number(formData.amount) > 300) {
      setFormError('Daily Allowance limit is ₹300 per day.');
      return;
    }

    if (formData.category === 'Advance') {
      const amt = Number(formData.amount);
      if (policy && !policy.attendanceEligible) {
        setFormError(`Advance requires attendance above 80%. Your current attendance is ${policy.attendancePercent}% (${policy.presentDays}/${policy.workingDaysSoFar} working days).`);
        return;
      }
      if (policy && policy.monthlyAdvanceCount >= 2) {
        setFormError('Advance can only be claimed 2 times per month. You have already used 2/2.');
        return;
      }
      if (amt > 3000) {
        setFormError('Maximum limit for a single Advance claim is ₹3,000.');
        return;
      }
      if (policy && policy.monthlyAdvanceUsed + amt > 5000) {
        setFormError(`Monthly Advance limit is ₹5,000. You have ₹${policy.monthlyAdvanceRemaining.toLocaleString('en-IN')} remaining this month.`);
        return;
      }
    }

    try {
      setSubmitting(true);
      await API.post('/expenses', formData);
      clearApiCache('/expenses');
      setSuccessMsg(
        formData.category === 'Advance'
          ? 'Advance request submitted! Wait 2 days for approval.'
          : 'Expense claim submitted successfully!'
      );
      setIsModalOpen(false);
      setFormData({
        title: '',
        category: 'Travel & Commute',
        amount: '',
        expenseDate: new Date().toISOString().split('T')[0],
        requiredDate: policy?.minRequiredDate || getDefaultAdvanceDate(),
        description: '',
        receiptUrl: ''
      });
      await fetchExpenses();
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to submit expense. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to cancel this pending expense claim?')) return;
    try {
      await API.delete(`/expenses/${id}`);
      clearApiCache('/expenses');
      fetchExpenses();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete expense');
    }
  };

  const filteredExpenses = expenses.filter(exp => {
    const matchesStatus = statusFilter === 'All' || exp.status === statusFilter;
    const matchesSearch = 
      exp.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      exp.category.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (exp.description && exp.description.toLowerCase().includes(searchTerm.toLowerCase()));
    return matchesStatus && matchesSearch;
  });

  const getStatusBadge = (status) => {
    switch (status) {
      case 'Approved':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            Approved
          </span>
        );
      case 'Paid':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-indigo-50 text-indigo-700 border border-indigo-200">
            <Banknote className="w-3.5 h-3.5 text-indigo-600" />
            Reimbursed
          </span>
        );
      case 'Rejected':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-rose-50 text-rose-700 border border-rose-200">
            <XCircle className="w-3.5 h-3.5 text-rose-600" />
            Rejected
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-amber-50 text-amber-700 border border-amber-200">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
            Pending Review
          </span>
        );
    }
  };

  return (
    <div className="space-y-6 animate-fade-in pb-16">
      {/* Header Container — Clean Executive White Panel */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3 relative overflow-hidden">
        <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-[#DC2C2B]" />
        <div className="space-y-1 z-10 pl-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wider uppercase bg-[#DC2C2B] text-white shadow-2xs">
              <Receipt className="w-3 h-3 text-white" />
              FINANCE & CLAIMS
            </span>
          </div>
          <h1 className="text-lg sm:text-xl font-black text-slate-950 tracking-tight leading-snug">
            My Expense Claims
          </h1>
          <p className="text-xs font-medium text-slate-600 leading-normal max-w-xl">
            Submit business expenses, upload receipts, and track your reimbursement approvals in real time.
          </p>
        </div>

        <button
          onClick={() => {
            setFormError('');
            setIsModalOpen(true);
          }}
          className="bg-[#DC2C2B] hover:bg-[#C52221] text-white font-black text-xs py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 shadow-xs transition-all hover:scale-[1.02] active:scale-95 shrink-0 z-10"
        >
          <Plus className="w-3.5 h-3.5 stroke-[3]" />
          <span>New Expense Claim</span>
        </button>
      </div>

      {/* Success Notification Alert */}
      {successMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-3 animate-fade-in">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span className="text-sm font-bold">{successMsg}</span>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Claimed */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-500 uppercase tracking-wider">Total Claimed</span>
            <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <Receipt className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              ₹{(summary?.totalClaimed || 0).toLocaleString('en-IN')}
            </div>
            <p className="text-xs font-semibold text-slate-500 mt-1">All submitted claims</p>
          </div>
        </div>

        {/* Pending Approval */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-amber-600 uppercase tracking-wider">Pending Review</span>
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-black text-amber-600 tracking-tight">
              ₹{(summary?.pendingAmount || 0).toLocaleString('en-IN')}
            </div>
            <p className="text-xs font-semibold text-slate-500 mt-1">{summary?.pendingCount || 0} claims awaiting review</p>
          </div>
        </div>

        {/* Reimbursed / Paid */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-indigo-600 uppercase tracking-wider">Reimbursed</span>
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Banknote className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-black text-indigo-600 tracking-tight">
              ₹{(summary?.reimbursedAmount || 0).toLocaleString('en-IN')}
            </div>
            <p className="text-xs font-semibold text-slate-500 mt-1">{summary?.paidCount || 0} claims settled</p>
          </div>
        </div>

        {/* Approved Amount */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-emerald-600 uppercase tracking-wider">Approved</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-black text-emerald-600 tracking-tight">
              ₹{(summary?.approvedAmount || 0).toLocaleString('en-IN')}
            </div>
            <p className="text-xs font-semibold text-slate-500 mt-1">{summary?.approvedCount || 0} approved claims</p>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Status Pill Filters */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
          {['All', 'Pending', 'Approved', 'Paid', 'Rejected'].map((status) => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all shrink-0 ${
                statusFilter === status
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
              }`}
            >
              {status === 'Paid' ? 'Reimbursed' : status}
            </button>
          ))}
        </div>

        {/* Search Input */}
        <div className="relative min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search expense, title, category..."
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-[#DC2C2B] transition-all"
          />
        </div>
      </div>

      {/* Expense Items List */}
      {loading ? (
        <div className="py-20 flex justify-center">
          <LogoSpinner label="Loading expense records..." />
        </div>
      ) : filteredExpenses.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-slate-200/80 shadow-xs space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-red-50 text-[#DC2C2B] flex items-center justify-center mx-auto">
            <Receipt className="w-7 h-7" />
          </div>
          <h3 className="text-base font-extrabold text-slate-800">No expense claims found</h3>
          <p className="text-xs font-medium text-slate-500 max-w-sm mx-auto">
            {searchTerm || statusFilter !== 'All' 
              ? 'No expenses matched your search or status filter. Try clearing filters.'
              : 'You have not submitted any expense claims yet. Click the button above to file a claim.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredExpenses.map((exp) => (
            <div
              key={exp._id}
              className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:shadow-md hover:border-slate-300 transition-all flex flex-col justify-between space-y-4"
            >
              {/* Card Header */}
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-extrabold tracking-wide">
                    {exp.category}
                  </span>
                  {getStatusBadge(exp.status)}
                </div>

                <h3 className="text-base font-black text-slate-900 leading-snug line-clamp-2">
                  {exp.title}
                </h3>

                <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  <span>
                    {exp.expenseDate ? new Date(exp.expenseDate).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric'
                    }) : 'N/A'}
                  </span>
                </div>

                {exp.category === 'Advance' && exp.status === 'Pending' && (
                  <div className={`p-2 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                    exp.waitDaysLeft > 0
                      ? 'bg-amber-50 border-amber-200 text-amber-800'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  }`}>
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {exp.waitDaysLeft > 0
                        ? `Wait ${exp.waitDaysLeft} day(s) · Eligible on ${new Date(exp.advanceEligibleDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`
                        : 'Waiting period complete — ready for approval'}
                    </span>
                  </div>
                )}

                {exp.description && (
                  <p className="text-xs font-medium text-slate-600 line-clamp-2 bg-slate-50/80 p-2 rounded-xl border border-slate-100">
                    {exp.description}
                  </p>
                )}

                {/* Admin Remarks / Feedback */}
                {exp.adminRemarks && (
                  <div className={`p-2.5 rounded-xl border text-xs font-bold ${
                    exp.status === 'Rejected' 
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  }`}>
                    <span className="font-black uppercase text-[10px] block mb-0.5">Admin Remark:</span>
                    {exp.adminRemarks}
                  </div>
                )}
              </div>

              {/* Card Footer with Amount & Actions */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Claim Amount</span>
                  <span className="text-xl font-black text-slate-900">
                    ₹{Number(exp.amount).toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {exp.receiptUrl && (
                    <button
                      onClick={() => setPreviewReceipt(exp.receiptUrl)}
                      className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                      title="View Receipt"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  )}

                  {exp.status === 'Pending' && (
                    <button
                      onClick={() => handleDelete(exp._id)}
                      className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 transition-colors"
                      title="Cancel Expense Claim"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Submit New Expense Claim Modal */}
      {isModalOpen && createPortal(
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 max-w-xl w-full max-h-[92vh] sm:max-h-[90vh] flex flex-col relative shadow-xl my-auto animate-fade-in">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 sm:pb-4 border-b border-slate-100 shrink-0 mb-3 sm:mb-4">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Receipt className="w-5 h-5 text-slate-700" />
                  File Expense Claim
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">Provide bill details for prompt reimbursement</p>
              </div>

              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg border border-slate-200/80 transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Form Content */}
            <div className="overflow-y-auto pr-1 space-y-4 flex-1">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <form id="expense-form" onSubmit={handleSubmit} className="space-y-4">
                {/* Title */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Expense Title / Purpose *
                  </label>
                  <input
                    type="text"
                    name="title"
                    required
                    value={formData.title}
                    onChange={handleInputChange}
                    placeholder="e.g. Client Dinner at Marriott, Cab to Client Site"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-[#DC2C2B]"
                  />
                </div>

                {/* Category & Amount in 2 cols */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Category *
                    </label>
                    <select
                      name="category"
                      value={formData.category}
                      onChange={handleInputChange}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-[#DC2C2B]"
                    >
                      {CATEGORIES.map(cat => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Amount (₹) *
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">₹</span>
                      <input
                        type="number"
                        name="amount"
                        required
                        min="1"
                        max={formData.category === 'Daily Allowance' ? 300 : formData.category === 'Advance' ? 3000 : undefined}
                        step="any"
                        value={formData.amount}
                        onChange={handleInputChange}
                        placeholder={formData.category === 'Daily Allowance' ? 'Max 300' : formData.category === 'Advance' ? 'Max 3000' : '0.00'}
                        className="w-full pl-8 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-[#DC2C2B]"
                      />
                    </div>
                  </div>
                </div>

                {/* Daily Allowance Rule Banner */}
                {formData.category === 'Daily Allowance' && (
                  <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 font-semibold">
                    Daily Allowance limit: <strong>₹300 per day</strong> (1 claim per date).
                  </div>
                )}

                {/* Advance Eligibility & Notice Banner */}
                {formData.category === 'Advance' && (
                  <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2 text-xs">
                    <div className="font-bold text-amber-950">Advance Rules & Your Eligibility</div>
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div className={`p-2 rounded-lg border ${policy?.attendanceEligible ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'}`}>
                        <span className="block font-semibold">Attendance (must be &gt; 80%)</span>
                        <span className="font-black text-sm">{policy ? `${policy.attendancePercent}%` : '—'}</span>
                        {policy && <span className="ml-1 text-[10px]">({policy.presentDays}/{policy.workingDaysSoFar} days)</span>}
                      </div>
                      <div className="p-2 rounded-lg bg-white border border-amber-200 text-slate-800">
                        <span className="block font-semibold">Monthly Claims Used</span>
                        <span className="font-black text-sm">{policy ? `${policy.monthlyAdvanceCount} / 2` : '0 / 2'}</span>
                      </div>
                      <div className="p-2 rounded-lg bg-white border border-amber-200 text-slate-800">
                        <span className="block font-semibold">Monthly Limit Remaining</span>
                        <span className="font-black text-sm">₹{policy ? policy.monthlyAdvanceRemaining.toLocaleString('en-IN') : '5,000'} / ₹5,000</span>
                      </div>
                      <div className="p-2 rounded-lg bg-white border border-amber-200 text-slate-800">
                        <span className="block font-semibold">Max Per Request</span>
                        <span className="font-black text-sm">₹3,000</span>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-amber-950 mb-1">
                        Advance Needed Date * (minimum 2 days from today)
                      </label>
                      <input
                        type="date"
                        name="requiredDate"
                        required
                        min={policy?.minRequiredDate || getDefaultAdvanceDate()}
                        value={formData.requiredDate || policy?.minRequiredDate || getDefaultAdvanceDate()}
                        onChange={handleInputChange}
                        className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/30"
                      />
                    </div>
                  </div>
                )}

                {/* Expense Date */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Date of Expense *
                  </label>
                  <input
                    type="date"
                    name="expenseDate"
                    required
                    value={formData.expenseDate}
                    onChange={handleInputChange}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-[#DC2C2B]"
                  />
                </div>

                {/* Description */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Business Justification / Description
                  </label>
                  <textarea
                    name="description"
                    rows="2"
                    value={formData.description}
                    onChange={handleInputChange}
                    placeholder="Provide context, attendees, or trip details..."
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-[#DC2C2B]"
                  />
                </div>

                {/* Receipt Upload */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Receipt / Invoice Proof
                  </label>
                  {formData.receiptUrl ? (
                    <div className="relative rounded-2xl border border-slate-200 overflow-hidden bg-slate-50 p-2 flex items-center justify-between">
                      <img 
                        src={formData.receiptUrl} 
                        alt="Receipt preview" 
                        className="w-16 h-16 object-cover rounded-xl border border-slate-200" 
                      />
                      <span className="text-xs font-medium text-slate-600 truncate flex-1 px-3">Receipt attached</span>
                      <button
                        type="button"
                        onClick={() => setFormData(prev => ({ ...prev, receiptUrl: '' }))}
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <label 
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setIsDragging(true);
                      }}
                      onDragLeave={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setIsDragging(false);
                      }}
                      onDrop={handleDrop}
                      className={`border-2 border-dashed rounded-2xl p-4 flex flex-col items-center justify-center cursor-pointer transition-all ${
                        isDragging 
                          ? 'border-[#DC2C2B] bg-red-50/50 scale-[0.99]' 
                          : 'border-slate-300 hover:border-[#DC2C2B] bg-slate-50/60 hover:bg-red-50/20'
                      }`}
                    >
                      <ImageIcon className={`w-6 h-6 mb-1 transition-transform ${isDragging ? 'text-[#DC2C2B] scale-110' : 'text-slate-400'}`} />
                      <span className="text-xs font-bold text-slate-700">
                        {isDragging ? 'Release to attach receipt' : 'Drag & drop bill here, or click to browse'}
                      </span>
                      <span className="text-[10px] text-slate-400 font-medium mt-0.5">PNG, JPG up to 5MB</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </form>
            </div>

            {/* Modal Actions */}
            <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2.5 shrink-0 mt-4">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="expense-form"
                disabled={submitting}
                className="bg-[#DC2C2B] hover:bg-[#B91C1C] text-white px-5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs transition-all disabled:opacity-50"
              >
                {submitting ? 'Submitting Claim...' : 'Submit Claim'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Full Receipt Image Preview Modal */}
      {previewReceipt && createPortal(
        <div 
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setPreviewReceipt(null)}
        >
          <div className="bg-white border border-slate-200 rounded-2xl p-4 max-w-2xl w-full relative shadow-xl my-auto animate-fade-in" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
              <h4 className="text-sm font-bold text-slate-900">Receipt Attachment</h4>
              <button
                onClick={() => setPreviewReceipt(null)}
                className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg border border-slate-200/80 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img 
              src={previewReceipt} 
              alt="Receipt Preview" 
              className="w-full h-auto max-h-[75vh] object-contain rounded-xl" 
            />
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default EmployeeExpenses;
