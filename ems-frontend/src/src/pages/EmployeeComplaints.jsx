import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import API, { clearApiCache } from '../services/api';
import LogoSpinner from '../components/LogoSpinner';
import { 
  ShieldAlert, 
  Plus, 
  Clock, 
  CheckCircle2, 
  Search, 
  ShieldCheck, 
  Lock, 
  X, 
  AlertCircle, 
  Paperclip, 
  Flame
} from 'lucide-react';

const CATEGORIES = [
  'Workplace Environment',
  'Harassment or Discrimination',
  'Management & Leadership',
  'Payroll & Compensation',
  'Facility & Equipment',
  'Workload & Overtime',
  'Interpersonal Conflict',
  'IT & Systems',
  'Health & Safety',
  'Other'
];

const EmployeeComplaints = () => {
  const [complaints, setComplaints] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('All');
  const [searchTerm, setSearchTerm] = useState('');

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [previewAttachment, setPreviewAttachment] = useState(null);

  // Form state
  const [formData, setFormData] = useState({
    title: '',
    category: 'Workplace Environment',
    priority: 'Medium',
    description: '',
    isAnonymous: false,
    attachmentUrl: ''
  });
  const [formError, setFormError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const fetchComplaints = async () => {
    try {
      setLoading(true);
      const res = await API.get('/complaints/my', {
        headers: { 'x-skip-cache': 'true' }
      });
      setComplaints(res.data.complaints || []);
      setSummary(res.data.summary || null);
    } catch (err) {
      console.error('Failed to fetch complaints', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchComplaints();
  }, []);

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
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
      setFormData(prev => ({ ...prev, attachmentUrl: reader.result }));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!formData.title.trim()) {
      setFormError('Please enter a subject or title for the grievance.');
      return;
    }

    if (!formData.description.trim()) {
      setFormError('Please describe the situation or issue in detail.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await API.post('/complaints', formData);
      clearApiCache('/complaints');
      setSuccessMsg(res.data?.message || 'Complaint submitted successfully!');
      setIsModalOpen(false);
      setFormData({
        title: '',
        category: 'Workplace Environment',
        priority: 'Medium',
        description: '',
        isAnonymous: false,
        attachmentUrl: ''
      });
      await fetchComplaints();
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to submit grievance.');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredComplaints = complaints.filter(c => {
    const matchesStatus = statusFilter === 'All' || c.status === statusFilter;
    const matchesSearch = 
      c.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.ticketId.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.category.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.description.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const getPriorityBadge = (priority) => {
    switch (priority) {
      case 'Urgent':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-500 text-white shadow-xs">
            <Flame className="w-3 h-3 animate-pulse" />
            Urgent
          </span>
        );
      case 'High':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black bg-amber-100 text-amber-800">
            High Priority
          </span>
        );
      case 'Medium':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black bg-blue-50 text-blue-700">
            Medium
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black bg-slate-100 text-slate-600">
            Low
          </span>
        );
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'Resolved':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            Resolved
          </span>
        );
      case 'Under Investigation':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-indigo-50 text-indigo-700 border border-indigo-200">
            <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse" />
            Under Investigation
          </span>
        );
      case 'Closed':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-slate-100 text-slate-700 border border-slate-200">
            Closed
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-blue-50 text-blue-700 border border-blue-200">
            <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
            Open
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
              <ShieldAlert className="w-3 h-3 text-white" />
              EMPLOYEE VOICE & GRIEVANCES
            </span>
          </div>
          <h1 className="text-lg sm:text-xl font-black text-slate-950 tracking-tight leading-snug">
            Workplace Complaints & Support
          </h1>
          <p className="text-xs font-medium text-slate-600 leading-normal max-w-xl">
            A secure and confidential channel for submitting concerns, interpersonal issues, or workplace feedback directly to HR.
          </p>
        </div>

        <button
          onClick={() => {
            setFormError('');
            setIsModalOpen(true);
          }}
          className="bg-[#DC2C2B] hover:bg-[#B91C1C] text-white font-black text-xs py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 shadow-xs transition-all hover:scale-[1.02] active:scale-95 shrink-0 z-10"
        >
          <Plus className="w-3.5 h-3.5 stroke-[3]" />
          <span>Lodge Complaint</span>
        </button>
      </div>

      {/* Non-Retaliation Policy Assurance Card — Clean Light Solid */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-emerald-50/70 border-2 border-emerald-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-white border border-emerald-300 text-emerald-700 flex items-center justify-center shrink-0 shadow-2xs">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-xs sm:text-sm font-black text-emerald-950 flex items-center gap-2">
              Confidentiality & Anti-Retaliation Guarantee
            </h4>
            <p className="text-xs font-medium text-slate-700 mt-0.5">
              Every complaint is treated with utmost discretion. You may choose to file anonymously at any time.
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white text-emerald-900 text-xs font-bold shrink-0 border border-emerald-300 shadow-2xs">
          <Lock className="w-3.5 h-3.5 text-emerald-700" />
          <span>Encrypted Records</span>
        </div>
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
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
          <span className="text-xs font-black text-slate-500 uppercase tracking-wider block">Total Filed</span>
          <div className="text-3xl font-black text-slate-900 mt-2">{summary?.total || 0}</div>
          <p className="text-xs font-semibold text-slate-500 mt-1">All submitted tickets</p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
          <span className="text-xs font-black text-blue-600 uppercase tracking-wider block">Open</span>
          <div className="text-3xl font-black text-blue-600 mt-2">{summary?.openCount || 0}</div>
          <p className="text-xs font-semibold text-slate-500 mt-1">Pending HR assignment</p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
          <span className="text-xs font-black text-indigo-600 uppercase tracking-wider block">Investigating</span>
          <div className="text-3xl font-black text-indigo-600 mt-2">{summary?.investigatingCount || 0}</div>
          <p className="text-xs font-semibold text-slate-500 mt-1">Under HR review</p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
          <span className="text-xs font-black text-emerald-600 uppercase tracking-wider block">Resolved</span>
          <div className="text-3xl font-black text-emerald-600 mt-2">{summary?.resolvedCount || 0}</div>
          <p className="text-xs font-semibold text-slate-500 mt-1">Successfully addressed</p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
          {['All', 'Open', 'Under Investigation', 'Resolved', 'Closed'].map((status) => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all shrink-0 ${
                statusFilter === status
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        <div className="relative min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search ticket #, subject, category..."
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-[#DC2C2B] transition-all"
          />
        </div>
      </div>

      {/* Complaints List */}
      {loading ? (
        <div className="py-20 flex justify-center">
          <LogoSpinner label="Loading grievance records..." />
        </div>
      ) : filteredComplaints.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-slate-200/80 shadow-xs space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-red-50 text-[#DC2C2B] flex items-center justify-center mx-auto">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <h3 className="text-base font-extrabold text-slate-800">No grievances recorded</h3>
          <p className="text-xs font-medium text-slate-500 max-w-sm mx-auto">
            {searchTerm || statusFilter !== 'All'
              ? 'No complaint tickets match your query.'
              : 'You have not submitted any complaints or issues.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredComplaints.map((c) => (
            <div
              key={c._id}
              className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-xs hover:border-slate-300 transition-all space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="font-mono text-xs font-black text-slate-900 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
                    {c.ticketId}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-extrabold">
                    {c.category}
                  </span>
                  {getPriorityBadge(c.priority)}
                  {c.isAnonymous && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black bg-purple-50 text-purple-700 border border-purple-200">
                      <Lock className="w-2.5 h-2.5" />
                      Anonymous
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold text-slate-400">
                    {new Date(c.createdAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric'
                    })}
                  </span>
                  {getStatusBadge(c.status)}
                </div>
              </div>

              {/* Title & Description */}
              <div className="space-y-2">
                <h3 className="text-base sm:text-lg font-black text-slate-900">
                  {c.title}
                </h3>
                <p className="text-xs sm:text-sm font-medium text-slate-700 whitespace-pre-line leading-relaxed bg-slate-50/60 p-3.5 rounded-2xl border border-slate-100">
                  {c.description}
                </p>
              </div>

              {/* Admin Official Resolution Box */}
              {c.adminResponse && (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span className="text-xs font-black uppercase tracking-wider text-emerald-800">
                      Official HR Resolution & Remarks
                    </span>
                  </div>
                  <p className="text-xs font-bold text-emerald-900 whitespace-pre-line leading-relaxed">
                    {c.adminResponse}
                  </p>
                  {c.resolvedAt && (
                    <span className="text-[10px] font-bold text-emerald-600 block">
                      Resolved on {new Date(c.resolvedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </span>
                  )}
                </div>
              )}

              {/* Status Timeline History */}
              {c.statusHistory && c.statusHistory.length > 0 && (
                <div className="pt-2 border-t border-slate-100">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-2">
                    Case Progress Log
                  </span>
                  <div className="space-y-2">
                    {c.statusHistory.map((step, idx) => (
                      <div key={idx} className="flex items-start gap-2.5 text-xs">
                        <div className="w-2 h-2 rounded-full bg-[#DC2C2B] mt-1.5 shrink-0" />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-slate-800">{step.status}</span>
                            <span className="text-[10px] font-semibold text-slate-400">
                              {new Date(step.updatedAt).toLocaleDateString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                            <span className="text-[10px] font-bold text-slate-500">by {step.updatedBy}</span>
                          </div>
                          {step.note && (
                            <p className="text-slate-600 font-medium text-[11px] mt-0.5">{step.note}</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Attachment Preview Button */}
              {c.attachmentUrl && (
                <div className="pt-2 flex justify-end">
                  <button
                    onClick={() => setPreviewAttachment(c.attachmentUrl)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors"
                  >
                    <Paperclip className="w-3.5 h-3.5" />
                    <span>View Evidence / Attachment</span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Lodge New Complaint Modal */}
      {isModalOpen && createPortal(
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 max-w-xl w-full max-h-[92vh] sm:max-h-[90vh] flex flex-col relative shadow-xl my-auto animate-fade-in">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 sm:pb-4 border-b border-slate-100 shrink-0 mb-3 sm:mb-4">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-slate-700" />
                  Submit Workplace Complaint
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">All submissions are reviewed discreetly by HR</p>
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

              <form id="complaint-form" onSubmit={handleSubmit} className="space-y-4">
                {/* Category & Priority */}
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
                      Urgency / Priority *
                    </label>
                    <select
                      name="priority"
                      value={formData.priority}
                      onChange={handleInputChange}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-[#DC2C2B]"
                    >
                      <option value="Low">Low (Informational)</option>
                      <option value="Medium">Medium (Standard)</option>
                      <option value="High">High (Immediate)</option>
                      <option value="Urgent">Urgent (Critical Concern)</option>
                    </select>
                  </div>
                </div>

                {/* Title */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Subject / Summary *
                  </label>
                  <input
                    type="text"
                    name="title"
                    required
                    value={formData.title}
                    onChange={handleInputChange}
                    placeholder="e.g. Issue with air conditioning in 3rd floor / Manager communication"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-[#DC2C2B]"
                  />
                </div>

                {/* Detailed Description */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Detailed Description *
                  </label>
                  <textarea
                    name="description"
                    required
                    rows="4"
                    value={formData.description}
                    onChange={handleInputChange}
                    placeholder="Describe the incident or situation in detail (dates, individuals involved, location, impact)..."
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-[#DC2C2B]"
                  />
                </div>

                {/* Anonymous Submission Toggle */}
                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 flex items-start gap-3">
                  <input
                    type="checkbox"
                    id="isAnonymous"
                    name="isAnonymous"
                    checked={formData.isAnonymous}
                    onChange={handleInputChange}
                    className="w-4 h-4 rounded text-[#DC2C2B] focus:ring-red-500 mt-0.5"
                  />
                  <label htmlFor="isAnonymous" className="text-xs cursor-pointer select-none">
                    <span className="font-bold text-slate-900 block">Submit Anonymously</span>
                    <span className="text-slate-500 font-medium leading-relaxed block mt-0.5">
                      Your name and employee ID will be withheld from the ticket display, ensuring complete privacy.
                    </span>
                  </label>
                </div>

                {/* Attachment */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Screenshot or Evidence (Optional)
                  </label>
                  {formData.attachmentUrl ? (
                    <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-700 truncate">Evidence file attached</span>
                      <button
                        type="button"
                        onClick={() => setFormData(prev => ({ ...prev, attachmentUrl: '' }))}
                        className="p-1 text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <label className="border border-dashed border-slate-200 hover:border-[#DC2C2B] rounded-xl p-3 flex items-center justify-center gap-2 cursor-pointer bg-slate-50/60 hover:bg-red-50/20 transition-colors">
                      <Paperclip className="w-4 h-4 text-slate-400" />
                      <span className="text-xs font-bold text-slate-600">Upload screenshot or document</span>
                      <input
                        type="file"
                        accept="image/*,.pdf"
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
                form="complaint-form"
                disabled={submitting}
                className="bg-[#DC2C2B] hover:bg-[#B91C1C] text-white px-5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs transition-all disabled:opacity-50"
              >
                {submitting ? 'Submitting...' : 'Lodge Grievance'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Attachment Preview Modal */}
      {previewAttachment && createPortal(
        <div 
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setPreviewAttachment(null)}
        >
          <div className="bg-white border border-slate-200 rounded-2xl p-4 max-w-2xl w-full relative shadow-xl my-auto animate-fade-in" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
              <h4 className="text-sm font-bold text-slate-900">Evidence Attachment</h4>
              <button
                onClick={() => setPreviewAttachment(null)}
                className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg border border-slate-200/80 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img 
              src={previewAttachment} 
              alt="Attachment Preview" 
              className="w-full h-auto max-h-[75vh] object-contain rounded-xl" 
            />
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default EmployeeComplaints;
