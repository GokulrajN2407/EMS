import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import API, { clearApiCache } from '../services/api';
import LogoSpinner from '../components/LogoSpinner';
import { 
  CalendarDays, 
  Plus, 
  CheckCircle2, 
  XCircle, 
  Calendar, 
  Search, 
  Trash2, 
  AlertCircle, 
  X, 
  Palmtree, 
  Phone,
  Paperclip,
  ShieldAlert,
  FileText,
  AlertTriangle,
  ChevronDown,
  ChevronUp
} from 'lucide-react';

const LEAVE_TYPES = [
  'Paid Leave',
  'Emergency Leave',
  'Half-Day Paid Leave',
  'Loss of Pay (Unpaid)',
  'Compensatory Off'
];

const EmployeeLeaveRequest = () => {
  const [leaves, setLeaves] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [showPolicyModal, setShowPolicyModal] = useState(false);
  const [policyExpanded, setPolicyExpanded] = useState(false);

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [previewDoc, setPreviewDoc] = useState(null);

  // Form state
  const today = new Date().toISOString().split('T')[0];
  const [formData, setFormData] = useState({
    leaveType: 'Paid Leave',
    startDate: today,
    endDate: today,
    isHalfDay: false,
    halfDayPeriod: 'First Half',
    reason: '',
    emergencyContact: '',
    documentUrl: ''
  });
  const [formError, setFormError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const fetchLeaves = async () => {
    try {
      setLoading(true);
      const res = await API.get('/leaves/my', {
        headers: { 'x-skip-cache': 'true' }
      });
      setLeaves(res.data.leaves || []);
      setSummary(res.data.summary || null);
    } catch (err) {
      console.error('Failed to fetch leaves', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeaves();
  }, []);

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  // Calculate duration in days dynamically
  const calculateDays = () => {
    if (formData.isHalfDay) return 0.5;
    if (!formData.startDate || !formData.endDate) return 1;
    const s = new Date(formData.startDate);
    const e = new Date(formData.endDate);
    if (e < s) return 0;
    const diff = Math.ceil(Math.abs(e - s) / (1000 * 60 * 60 * 24)) + 1;
    return diff;
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setFormError('Attachment must be smaller than 5MB.');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setFormData(prev => ({ ...prev, documentUrl: reader.result }));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!formData.startDate || !formData.endDate) {
      setFormError('Please select both start date and end date.');
      return;
    }

    if (new Date(formData.endDate) < new Date(formData.startDate)) {
      setFormError('End date cannot be earlier than start date.');
      return;
    }

    if (!formData.reason.trim()) {
      setFormError('Please provide a reason for the leave application.');
      return;
    }

    try {
      setSubmitting(true);
      await API.post('/leaves', formData);
      clearApiCache('/leaves');
      setSuccessMsg('Leave application submitted successfully!');
      setIsModalOpen(false);
      setFormData({
        leaveType: 'Paid Leave',
        startDate: today,
        endDate: today,
        isHalfDay: false,
        halfDayPeriod: 'First Half',
        reason: '',
        emergencyContact: '',
        documentUrl: ''
      });
      await fetchLeaves();
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to submit leave application.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to withdraw this pending leave request?')) return;
    try {
      await API.delete(`/leaves/${id}`);
      clearApiCache('/leaves');
      fetchLeaves();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to withdraw leave');
    }
  };

  const filteredLeaves = leaves.filter(l => {
    const matchesStatus = statusFilter === 'All' || l.status === statusFilter;
    const matchesSearch = 
      l.leaveType.toLowerCase().includes(searchTerm.toLowerCase()) ||
      l.reason.toLowerCase().includes(searchTerm.toLowerCase());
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
      case 'Rejected':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-rose-50 text-rose-700 border border-rose-200">
            <XCircle className="w-3.5 h-3.5 text-rose-600" />
            Rejected
          </span>
        );
      case 'Cancelled':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-slate-100 text-slate-600 border border-slate-200">
            Cancelled
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-amber-50 text-amber-700 border border-amber-200">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
            Pending Approval
          </span>
        );
    }
  };

  // Official SM GROUPS Policy: Strictly based on 1 Paid Leave per month rule
  const currentMonthName = new Date().toLocaleString('en-IN', { month: 'short' });
  const quotaCards = summary?.balances || [
    { 
      type: `Paid Leave (${currentMonthName})`, 
      total: 1, 
      used: 0, 
      available: 1, 
      policyNote: '1 paid leave entitled per month' 
    },
    { 
      type: 'Paid Leave (Annual)', 
      total: 12, 
      used: 0, 
      available: 12, 
      policyNote: '12 days total per year (1/month)' 
    },
    { 
      type: 'Emergency Leave', 
      total: null, 
      used: 0, 
      available: 0, 
      policyNote: 'Requires manager notice & proof' 
    },
    { 
      type: 'Loss of Pay (LOP)', 
      total: null, 
      used: 0, 
      available: 0, 
      policyNote: 'Unauthorized / beyond 1 leave/mo' 
    }
  ];

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-in pb-28 md:pb-12">
      {/* Header Container — Clean Executive White Panel */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4 relative overflow-hidden">
        <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-[#DC2C2B]" />
        <div className="space-y-1.5 z-10 pl-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wider uppercase bg-[#DC2C2B] text-white shadow-2xs">
              <Palmtree className="w-3 h-3 text-white" />
              TIME OFF & ATTENDANCE
            </span>
          </div>
          <h1 className="text-lg sm:text-xl font-black text-slate-950 tracking-tight leading-snug">
            Leave Requests & Quotas
          </h1>
          <p className="text-xs font-medium text-slate-600 leading-normal max-w-xl">
            TSMG Services Pvt. Ltd official leave portal: Apply for planned time off and track entitlements.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto z-10 shrink-0">
          <button
            onClick={() => setShowPolicyModal(true)}
            className="bg-white hover:bg-slate-100 text-slate-900 font-black text-xs py-2.5 px-3 rounded-xl flex items-center justify-center gap-1.5 border-2 border-slate-300 shadow-2xs transition-all hover:scale-[1.02] active:scale-95"
          >
            <FileText className="w-3.5 h-3.5 text-amber-600" />
            <span>Policy</span>
          </button>

          <button
            onClick={() => {
              setFormError('');
              setIsModalOpen(true);
            }}
            className="bg-[#DC2C2B] hover:bg-[#B91C1C] text-white font-black text-xs py-2.5 px-3.5 rounded-xl flex items-center justify-center gap-1.5 shadow-xs transition-all hover:scale-[1.02] active:scale-95 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 stroke-[3]" />
            <span>Apply Leave</span>
          </button>
        </div>
      </div>

      {/* Official SM GROUPS Policy Highlights Alert Card */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border-2 border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-red-50 text-[#DC2C2B] flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-black text-slate-900 flex items-center gap-1.5 flex-wrap">
                <span>Attendance & Leave Policy</span>
                <span className="text-[9px] sm:text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded-md font-bold uppercase">Official</span>
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-500 font-semibold mt-0.5">
                Working Hours: <span className="font-bold text-slate-800">9:00 AM – 6:00 PM</span> • 1 paid leave/month entitled
              </p>
            </div>
          </div>

          <button
            onClick={() => setPolicyExpanded(!policyExpanded)}
            className="text-xs font-bold text-slate-600 hover:text-slate-900 py-1.5 px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 flex items-center justify-center gap-1 transition-colors self-end sm:self-auto w-full sm:w-auto"
          >
            <span>{policyExpanded ? 'Hide Policy Rules' : 'View Key Rules'}</span>
            {policyExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>

        {policyExpanded && (
          <div className="pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-3 gap-3 animate-fade-in text-xs">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <div className="font-black text-slate-900 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#DC2C2B]" />
                1 Paid Leave Per Month
              </div>
              <p className="text-slate-600 font-medium text-[11px] leading-relaxed">
                Employees are entitled to 1 paid leave per month (12/yr), subject to prior approval from Reporting Manager/Team Leader.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-200 space-y-1">
              <div className="font-black text-amber-900 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                Sunday Salary Rule
              </div>
              <p className="text-amber-800 font-medium text-[11px] leading-relaxed">
                If an employee avails even one (1) day of leave without permission, salary for the immediately following Sunday will not be processed.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-rose-50/80 border border-rose-200 space-y-1">
              <div className="font-black text-rose-900 flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-rose-700 shrink-0" />
                Emergency & 3-Day Rule
              </div>
              <p className="text-rose-800 font-medium text-[11px] leading-relaxed">
                Continuous absence for 3 consecutive days without communication is treated as job abandonment. Emergency leave requires supporting proof.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Success Notification Alert */}
      {successMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-3 animate-fade-in">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span className="text-sm font-bold">{successMsg}</span>
        </div>
      )}

      {/* Leave Quota Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        {quotaCards.map((quota) => {
          const hasTotal = typeof quota.total === 'number' && quota.total > 0;
          const percentage = hasTotal ? Math.min(100, Math.round((quota.available / quota.total) * 100)) : 0;
          return (
            <div 
              key={quota.type} 
              className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/80 shadow-xs hover:border-slate-300 transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-1 flex-wrap">
                  <span className="text-[11px] sm:text-xs font-black text-slate-800 uppercase tracking-wider">{quota.type}</span>
                  <span className="text-[10px] sm:text-[11px] font-extrabold text-slate-500">
                    {quota.used} {hasTotal ? (quota.total === 1 ? 'used' : 'used this yr') : 'availed'}
                  </span>
                </div>
                
                {/* Metric value display */}
                <div className="mt-2.5 sm:mt-3 flex items-baseline gap-1.5">
                  <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight leading-none">
                    {quota.available}
                  </span>
                  {hasTotal ? (
                    <span className="text-[11px] sm:text-xs font-bold text-slate-400">/ {quota.total} {quota.total === 1 ? 'day' : 'days'}</span>
                  ) : (
                    <span className="text-[11px] sm:text-xs font-bold text-slate-400">days recorded</span>
                  )}
                </div>

                {quota.policyNote && (
                  <p className="text-[9px] sm:text-[10px] font-bold text-slate-500 mt-1 line-clamp-1">
                    {quota.policyNote}
                  </p>
                )}
              </div>

              {/* Progress bar or policy status indicator */}
              <div className="mt-3 sm:mt-4">
                {hasTotal ? (
                  <>
                    <div className="w-full bg-slate-100 rounded-full h-1.5 sm:h-2 overflow-hidden">
                      <div 
                        className="bg-[#DC2C2B] h-1.5 sm:h-2 rounded-full transition-all duration-500" 
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                    <span className="text-[9px] sm:text-[10px] font-bold text-slate-400 mt-1 block truncate">
                      {percentage}% available {quota.total === 1 ? 'this month' : 'this year'}
                    </span>
                  </>
                ) : (
                  <div className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2 py-1 text-[9px] sm:text-[10px] font-bold text-slate-600 flex items-center justify-between">
                    <span>{quota.type.includes('Loss') ? 'Sunday Deduction' : 'Emergency Clause'}</span>
                    <span className={quota.type.includes('Loss') ? 'text-rose-600 font-black' : 'text-amber-600 font-black'}>
                      {quota.type.includes('Loss') ? 'LOP Applied' : 'Proof Required'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none w-full md:w-auto">
          {['All', 'Pending', 'Approved', 'Rejected'].map((status) => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`px-3 sm:px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all shrink-0 ${
                statusFilter === status
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-auto md:min-w-[260px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search reason or leave type..."
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-[#DC2C2B] transition-all"
          />
        </div>
      </div>

      {/* Leave Applications List */}
      {loading ? (
        <div className="py-20 flex justify-center">
          <LogoSpinner label="Loading leave requests..." />
        </div>
      ) : filteredLeaves.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-slate-200/80 shadow-xs space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-red-50 text-[#DC2C2B] flex items-center justify-center mx-auto">
            <CalendarDays className="w-7 h-7" />
          </div>
          <h3 className="text-base font-extrabold text-slate-800">No leave requests found</h3>
          <p className="text-xs font-medium text-slate-500 max-w-sm mx-auto">
            {searchTerm || statusFilter !== 'All'
              ? 'No leave requests matched your current filters.'
              : 'You have not submitted any leave requests yet.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredLeaves.map((l) => (
            <div
              key={l._id}
              className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:shadow-md hover:border-slate-300 transition-all flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-800 text-[11px] font-black">
                    {l.leaveType}
                  </span>
                  {getStatusBadge(l.status)}
                </div>

                {/* Duration & Dates */}
                <div className="bg-slate-50/80 p-3 rounded-2xl border border-slate-100 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-extrabold text-slate-500">Duration</span>
                    <span className="font-black text-slate-900 bg-white px-2 py-0.5 rounded-md border border-slate-200 shadow-2xs">
                      {l.daysCount} {l.daysCount === 1 ? 'Day' : 'Days'} {l.isHalfDay ? `(${l.halfDayPeriod})` : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>
                      {new Date(l.startDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                      {' → '}
                      {new Date(l.endDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </span>
                  </div>
                </div>

                {/* Reason */}
                <div>
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block mb-1">Reason</span>
                  <p className="text-xs font-medium text-slate-700 line-clamp-3 leading-relaxed">
                    {l.reason}
                  </p>
                </div>

                {/* Emergency Contact */}
                {l.emergencyContact && (
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
                    <Phone className="w-3 h-3 text-slate-400" />
                    <span>Emergency Contact: {l.emergencyContact}</span>
                  </div>
                )}

                {/* Admin Remarks */}
                {l.adminRemarks && (
                  <div className={`p-2.5 rounded-xl border text-xs font-bold ${
                    l.status === 'Rejected' 
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  }`}>
                    <span className="font-black uppercase text-[10px] block mb-0.5">Admin Remark:</span>
                    {l.adminRemarks}
                  </div>
                )}
              </div>

              {/* Card Footer */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-400">
                  Applied {new Date(l.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                </span>

                <div className="flex items-center gap-1.5">
                  {l.documentUrl && (
                    <button
                      onClick={() => setPreviewDoc(l.documentUrl)}
                      className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                      title="View Attachment"
                    >
                      <Paperclip className="w-4 h-4" />
                    </button>
                  )}

                  {l.status === 'Pending' && (
                    <button
                      onClick={() => handleDelete(l._id)}
                      className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 transition-colors"
                      title="Withdraw Application"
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

      {/* Apply For Leave Modal */}
      {isModalOpen && createPortal(
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 max-w-xl w-full max-h-[92vh] sm:max-h-[90vh] flex flex-col relative shadow-xl my-auto animate-fade-in">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 sm:pb-4 border-b border-slate-100 shrink-0 mb-3 sm:mb-4">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                  <CalendarDays className="w-5 h-5 text-slate-700" />
                  Apply For Leave
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">TSMG Services Pvt. Ltd Employee Time-off</p>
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

              <form id="leave-form" onSubmit={handleSubmit} className="space-y-4">
                {/* Leave Type */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Leave Type *
                  </label>
                  <select
                    name="leaveType"
                    value={formData.leaveType}
                    onChange={handleInputChange}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-[#DC2C2B]"
                  >
                    {LEAVE_TYPES.map(type => (
                      <option key={type} value={type}>
                        {type === 'Paid Leave' ? 'Paid Leave (1 Day / Month Entitled)' : type}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Policy Hint for Emergency Leave */}
                {formData.leaveType === 'Emergency Leave' && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold block">SM GROUPS Policy Requirement:</span>
                      <span>For emergency leave, you must inform your Reporting Manager immediately and attach supporting documentation below.</span>
                    </div>
                  </div>
                )}

                {/* Date Range in 2 Cols */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Start Date *
                    </label>
                    <input
                      type="date"
                      name="startDate"
                      required
                      value={formData.startDate}
                      onChange={handleInputChange}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-[#DC2C2B]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      End Date *
                    </label>
                    <input
                      type="date"
                      name="endDate"
                      required
                      value={formData.endDate}
                      onChange={handleInputChange}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-[#DC2C2B]"
                    />
                  </div>
                </div>

                {/* Half Day Option */}
                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-2">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      name="isHalfDay"
                      checked={formData.isHalfDay}
                      onChange={handleInputChange}
                      className="w-4 h-4 rounded text-[#DC2C2B] focus:ring-red-500"
                    />
                    <span className="text-xs font-bold text-slate-800">This is a Half-Day Leave</span>
                  </label>

                  {formData.isHalfDay && (
                    <div className="flex items-center gap-4 pl-6 pt-1">
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="radio"
                          name="halfDayPeriod"
                          value="First Half"
                          checked={formData.halfDayPeriod === 'First Half'}
                          onChange={handleInputChange}
                          className="text-[#DC2C2B] focus:ring-red-500"
                        />
                        <span>First Half (Morning)</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="radio"
                          name="halfDayPeriod"
                          value="Second Half"
                          checked={formData.halfDayPeriod === 'Second Half'}
                          onChange={handleInputChange}
                          className="text-[#DC2C2B] focus:ring-red-500"
                        />
                        <span>Second Half (Afternoon)</span>
                      </label>
                    </div>
                  )}
                </div>

                {/* Calculated Duration Display Banner */}
                <div className="px-4 py-2.5 rounded-xl bg-red-50 border border-red-200/60 flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700">Calculated Leave Duration:</span>
                  <span className="font-bold text-[#DC2C2B] text-sm">
                    {calculateDays()} {calculateDays() === 1 ? 'Working Day' : 'Working Days'}
                  </span>
                </div>

                {/* Reason */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Reason for Leave *
                  </label>
                  <textarea
                    name="reason"
                    required
                    rows="3"
                    value={formData.reason}
                    onChange={handleInputChange}
                    placeholder="Explain reason, handovers or planned coverage during absence..."
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-[#DC2C2B]"
                  />
                </div>

                {/* Emergency Contact */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Emergency Contact / Phone
                  </label>
                  <input
                    type="text"
                    name="emergencyContact"
                    value={formData.emergencyContact}
                    onChange={handleInputChange}
                    placeholder="e.g. +91 98765 43210 (Spouse/Relative/Backup)"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-[#DC2C2B]"
                  />
                </div>

                {/* Supporting Document / Medical Certificate */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Supporting Document {formData.leaveType === 'Emergency Leave' ? '(Required for Emergency)' : '(Optional)'}
                  </label>
                  {formData.documentUrl ? (
                    <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-700 truncate">Document attached</span>
                      <button
                        type="button"
                        onClick={() => setFormData(prev => ({ ...prev, documentUrl: '' }))}
                        className="p-1 text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <label className="border border-dashed border-slate-200 hover:border-[#DC2C2B] rounded-xl p-3 flex items-center justify-center gap-2 cursor-pointer bg-slate-50/60 hover:bg-red-50/20 transition-colors">
                      <Paperclip className="w-4 h-4 text-slate-400" />
                      <span className="text-xs font-bold text-slate-600">Attach doctor note or relevant certificate</span>
                      <input
                        type="file"
                        accept="image/*,.pdf"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>

                {/* Policy reminder box */}
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-[11px] text-slate-600 font-medium">
                  <span className="font-bold text-slate-900 block mb-0.5">⚠️ SM GROUPS Policy Reminder:</span>
                  Leaves must be approved in advance. Any unapproved absence will cause salary for the immediately following Sunday to not be processed.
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
                form="leave-form"
                disabled={submitting}
                className="bg-[#DC2C2B] hover:bg-[#B91C1C] text-white px-5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs transition-all disabled:opacity-50"
              >
                {submitting ? 'Submitting...' : 'Apply Leave'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* FULL OFFICIAL POLICY MODAL */}
      {showPolicyModal && createPortal(
        <div 
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          onClick={() => setShowPolicyModal(false)}
        >
          <div 
            className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-4 sm:p-6 max-h-[92vh] sm:max-h-[90vh] flex flex-col relative shadow-xl my-auto animate-fade-in"
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between border-b border-slate-100 pb-3 sm:pb-4 shrink-0 mb-3 sm:mb-4">
              <div>
                <span className="text-[10px] sm:text-xs font-bold tracking-widest text-[#DC2C2B] uppercase block">THE SM GROUPS</span>
                <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">TSMG Services Pvt. Ltd</h3>
                <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">Attendance & Leave Policy Guidelines</p>
              </div>
              <button
                type="button"
                onClick={() => setShowPolicyModal(false)}
                className="p-2 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg border border-slate-200/80 transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Policy Content */}
            <div className="overflow-y-auto pr-1 space-y-4 flex-1">

            {/* Attendance Policy Section */}
            <div className="space-y-3">
              <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider bg-slate-100 px-3 py-1.5 rounded-lg inline-block">
                ATTENDANCE POLICY
              </h3>
              <p className="text-xs font-bold text-slate-700 leading-relaxed">
                Employees are required to adhere to the official working hours of <span className="font-black text-[#DC2C2B]">9:00 AM to 6:00 PM</span> and maintain regular attendance.
              </p>
              <ul className="space-y-2 text-xs text-slate-600 font-medium pl-1">
                <li className="flex items-start gap-2">
                  <span className="text-[#DC2C2B] font-black">•</span>
                  <span>Attendance must be marked daily through the company-approved attendance system.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-[#DC2C2B] font-black">•</span>
                  <span>Attendance records submitted through the approved system shall be considered final for payroll processing.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-[#DC2C2B] font-black">•</span>
                  <span>Employees are expected to report to work on time and remain available during working hours.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-[#DC2C2B] font-black">•</span>
                  <span>Repeated late arrivals, early departures, or unauthorized absences may result in disciplinary action.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-[#DC2C2B] font-black">•</span>
                  <span>Failure to submit attendance regularly may lead to delays in salary processing.</span>
                </li>
              </ul>
            </div>

            {/* Leave Policy Section */}
            <div className="space-y-3 pt-3 border-t border-slate-100">
              <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider bg-slate-100 px-3 py-1.5 rounded-lg inline-block">
                LEAVE POLICY
              </h3>
              <p className="text-xs text-slate-700 font-medium leading-relaxed">
                The Company recognizes the need for planned leave while ensuring uninterrupted business operations.
              </p>
              <ul className="space-y-2.5 text-xs text-slate-700 font-medium pl-1">
                <li className="flex items-start gap-2">
                  <span className="text-[#DC2C2B] font-black shrink-0">•</span>
                  <span><strong>Entitlement:</strong> Employees are entitled to <strong>one (1) paid leave per month</strong>, subject to prior approval from the Reporting Manager/Team Leader.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-[#DC2C2B] font-black shrink-0">•</span>
                  <span><strong>Advance Approval:</strong> Leave requests must be submitted and approved in advance.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-[#DC2C2B] font-black shrink-0">•</span>
                  <span><strong>Salary Processing:</strong> Approved leave shall be considered for salary processing.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-[#DC2C2B] font-black shrink-0">•</span>
                  <span><strong>Unauthorized Absence:</strong> Any leave taken without prior approval shall be treated as unauthorized absence.</span>
                </li>
                <li className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span><strong>Sunday Penalty:</strong> If an employee avails even one (1) day of leave without permission, salary for the immediately following Sunday will not be processed.</span>
                </li>
                <li className="flex items-start gap-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900">
                  <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                  <span><strong>Job Abandonment:</strong> Continuous absence for three (3) consecutive working days without approval or proper communication shall be treated as job abandonment and may result in termination of employment.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-[#DC2C2B] font-black shrink-0">•</span>
                  <span><strong>Emergency Leave:</strong> In case of emergency leave, employees must inform their Reporting Manager at the earliest opportunity and provide supporting information when required.</span>
                </li>
              </ul>
            </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-100 shrink-0">
              <button
                onClick={() => setShowPolicyModal(false)}
                className="btn-primary text-xs w-full sm:w-auto"
              >
                I Understand & Acknowledge
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Preview Document Modal */}
      {previewDoc && createPortal(
        <div 
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          onClick={() => setPreviewDoc(null)}
        >
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 max-w-2xl w-full relative shadow-xl my-auto animate-fade-in" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
              <h4 className="text-sm font-bold text-slate-900">Document Attachment</h4>
              <button
                onClick={() => setPreviewDoc(null)}
                className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg border border-slate-200/80 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img 
              src={previewDoc} 
              alt="Document Preview" 
              className="w-full h-auto max-h-[75vh] object-contain rounded-xl" 
            />
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default EmployeeLeaveRequest;
