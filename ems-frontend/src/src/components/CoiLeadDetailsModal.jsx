import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import API from '../services/api';
import CoiLeadStatusBadge from './CoiLeadStatusBadge';
import { COI_LEAD_STATUSES } from './CoiLeadModal';
import { formatPhoneNumber } from '../utils/phoneUtils';
import { 
  X, 
  Phone, 
  Mail, 
  MapPin, 
  GraduationCap, 
  DollarSign, 
  Calendar, 
  Clock, 
  History, 
  Send, 
  User, 
  Copy, 
  Check, 
  Edit, 
  CheckCircle2, 
  AlertCircle, 
  Loader2,
  CalendarDays,
  Briefcase
} from 'lucide-react';

const CoiLeadDetailsModal = ({
  isOpen,
  onClose,
  leadId,
  onLeadUpdated,
  onEditClick
}) => {
  const [lead, setLead] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [copiedPhone, setCopiedPhone] = useState(false);

  // New follow-up interaction state
  const [discussionRemarks, setDiscussionRemarks] = useState('');
  const [newStatus, setNewStatus] = useState('');
  const [salaryDiscussed, setSalaryDiscussed] = useState('');
  const [nextFollowUpDate, setNextFollowUpDate] = useState('');
  const [savingInteraction, setSavingInteraction] = useState(false);
  const [interactionSuccess, setInteractionSuccess] = useState(false);

  const fetchLeadDetails = async () => {
    if (!leadId) return;
    try {
      setLoading(true);
      setError(null);
      const res = await API.get(`/coi-leads/${leadId}`);
      setLead(res.data);
      setNewStatus(res.data.status || 'Screening / First Talk');
      setSalaryDiscussed(res.data.salaryRemarks || '');
      setNextFollowUpDate(
        res.data.nextFollowUpDate
          ? new Date(res.data.nextFollowUpDate).toISOString().split('T')[0]
          : ''
      );
    } catch (err) {
      console.error('Fetch COI Lead Details Error:', err);
      setError(err.response?.data?.message || 'Failed to load trainer lead details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && leadId) {
      fetchLeadDetails();
      setDiscussionRemarks('');
      setInteractionSuccess(false);
    }
  }, [isOpen, leadId]);

  const copyPhoneNumber = () => {
    if (!lead?.phoneNumber) return;
    navigator.clipboard.writeText(formatPhoneNumber(lead.phoneNumber));
    setCopiedPhone(true);
    setTimeout(() => setCopiedPhone(false), 2000);
  };

  const handleAddInteraction = async (e) => {
    e.preventDefault();
    if (!discussionRemarks.trim()) {
      alert('Please enter follow-up discussion remarks.');
      return;
    }

    setSavingInteraction(true);
    try {
      const res = await API.post(`/coi-leads/${leadId}/interactions`, {
        discussionRemarks: discussionRemarks.trim(),
        newStatus: newStatus || lead.status,
        salaryDiscussed: salaryDiscussed ? salaryDiscussed.trim() : '',
        nextFollowUpDate: nextFollowUpDate || null
      });

      setLead(res.data.lead);
      setDiscussionRemarks('');
      setInteractionSuccess(true);
      setTimeout(() => setInteractionSuccess(false), 3000);

      if (onLeadUpdated) {
        onLeadUpdated(res.data.lead);
      }
    } catch (err) {
      console.error('Add follow-up interaction error:', err);
      alert(err.response?.data?.message || 'Failed to record discussion follow-up.');
    } finally {
      setSavingInteraction(false);
    }
  };

  const setQuickFollowUp = (daysAhead) => {
    const d = new Date();
    d.setDate(d.getDate() + daysAhead);
    setNextFollowUpDate(d.toISOString().split('T')[0]);
  };

  if (!isOpen) return null;

  const contactDate = lead?.initialContactDate
    ? new Date(lead.initialContactDate)
    : (lead?.createdAt ? new Date(lead.createdAt) : null);

  const formattedContactTimestamp = contactDate
    ? `${contactDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} at ${contactDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}`
    : 'N/A';

  return createPortal(
    <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 md:p-6 overflow-y-auto animate-fade-in">
      <div 
        className="bg-white rounded-2xl shadow-2xl border border-slate-200/90 w-full max-w-4xl lg:max-w-5xl my-auto overflow-hidden transition-all flex flex-col h-[90vh] max-h-[92vh] text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/80 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-100 text-[#DC2C2B] font-bold flex items-center justify-center text-lg">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                  {lead?.trainerName || 'Trainer Discussion History'}
                </h2>
                {lead?.status && <CoiLeadStatusBadge status={lead.status} size="sm" />}
              </div>
              <p className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>
                  First Spoke: <strong className="text-slate-800">{formattedContactTimestamp}</strong>
                </span>
                <span>•</span>
                <span>
                  Assigned Coordinator: <strong className="text-slate-700">
                    {lead?.assignedPersonName || lead?.assignedTo?.name || 'COI Team'}
                  </strong>
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {lead && onEditClick && (
              <button
                onClick={() => {
                  onClose();
                  onEditClick(lead);
                }}
                className="p-2 text-slate-600 hover:text-[#DC2C2B] hover:bg-red-50 rounded-xl transition-colors border border-slate-200 cursor-pointer"
                title="Edit Trainer Information"
              >
                <Edit className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        {loading ? (
          <div className="p-12 text-center text-slate-500 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-7 h-7 animate-spin text-[#DC2C2B]" />
            <p className="text-xs font-semibold">Loading trainer interaction history...</p>
          </div>
        ) : error ? (
          <div className="p-8 text-center text-rose-600 text-sm space-y-3">
            <AlertCircle className="w-8 h-8 mx-auto opacity-80" />
            <p className="font-semibold">{error}</p>
            <button
              onClick={fetchLeadDetails}
              className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-lg transition-colors cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : !lead ? null : (
          <div className="p-6 overflow-y-auto space-y-6 flex-1">
            {/* Trainer Summary Card */}
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
              <div>
                <span className="text-slate-500 font-semibold block text-[11px] uppercase tracking-wider mb-1">
                  Contact Phone
                </span>
                <div className="flex items-center gap-1.5 font-bold text-slate-900 font-mono text-sm">
                  <a
                    href={`tel:${lead.phoneNumber}`}
                    className="hover:text-[#DC2C2B] hover:underline"
                  >
                    {formatPhoneNumber(lead.phoneNumber)}
                  </a>
                  <button
                    onClick={copyPhoneNumber}
                    className="p-0.5 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                    title="Copy phone"
                  >
                    {copiedPhone ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div>
                <span className="text-slate-500 font-semibold block text-[11px] uppercase tracking-wider mb-1">
                  Target Company
                </span>
                <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold ${
                  lead.company === 'Chemy Reach Pvt Ltd'
                    ? 'bg-blue-50 text-blue-700 border border-blue-200'
                    : 'bg-red-50 text-[#DC2C2B] border border-red-200'
                }`}>
                  {lead.company || 'The SM Groups'}
                </span>
              </div>

              <div>
                <span className="text-slate-500 font-semibold block text-[11px] uppercase tracking-wider mb-1">
                  Trainer Category
                </span>
                <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold ${
                  lead.trainerCategory === 'Old Trainer'
                    ? 'bg-purple-50 text-purple-700 border border-purple-200'
                    : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                }`}>
                  {lead.trainerCategory === 'Old Trainer' ? '⭐ Old Trainer' : '🌱 New Trainer'}
                </span>
              </div>

              <div>
                <span className="text-slate-500 font-semibold block text-[11px] uppercase tracking-wider mb-1">
                  TRET Qualification
                </span>
                <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold ${
                  lead.tretQualified === 'Qualified'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-slate-100 text-slate-600 border border-slate-200'
                }`}>
                  {lead.tretQualified === 'Qualified' ? '✅ TRET Qualified' : '❌ Not Qualified'}
                </span>
              </div>

              <div>
                <span className="text-slate-500 font-semibold block text-[11px] uppercase tracking-wider mb-1">
                  Email Address
                </span>
                <span className="font-medium text-slate-900 text-xs sm:text-sm block truncate" title={lead.email}>
                  {lead.email || 'Not Provided'}
                </span>
              </div>

              <div>
                <span className="text-slate-500 font-semibold block text-[11px] uppercase tracking-wider mb-1">
                  Aadhaar Number
                </span>
                <span className="font-mono font-bold text-slate-900 text-xs sm:text-sm block">
                  {lead.aadharNumber || 'Not Provided'}
                </span>
              </div>

              <div>
                <span className="text-slate-500 font-semibold block text-[11px] uppercase tracking-wider mb-1">
                  PAN Number
                </span>
                <span className="font-mono font-bold text-slate-900 text-xs sm:text-sm block">
                  {lead.panNumber || 'Not Provided'}
                </span>
              </div>

              <div>
                <span className="text-slate-500 font-semibold block text-[11px] uppercase tracking-wider mb-1">
                  Salary / Remuneration
                </span>
                <span className="font-bold text-slate-900 text-xs sm:text-sm block">
                  {lead.salaryAmount && Number(lead.salaryAmount) > 0
                    ? `₹${Number(lead.salaryAmount).toLocaleString('en-IN')} / ${lead.salaryType || 'Month'}`
                    : (lead.salaryRemarks || 'Negotiable')}
                </span>
              </div>

              <div>
                <span className="text-slate-500 font-semibold block text-[11px] uppercase tracking-wider mb-1">
                  Location / City
                </span>
                <span className="font-bold text-slate-900 text-xs sm:text-sm block">
                  {lead.location || 'Not specified'}
                </span>
              </div>

              <div>
                <span className="text-slate-500 font-semibold block text-[11px] uppercase tracking-wider mb-1">
                  Assigned Coordinator (Who Spoke)
                </span>
                <span className="font-bold text-slate-900 text-xs sm:text-sm">
                  {lead.assignedPersonName || lead.assignedTo?.name || 'COI Team'}
                  {lead.assignedPersonStaffId ? ` (${lead.assignedPersonStaffId})` : ''}
                </span>
              </div>

              <div>
                <span className="text-slate-500 font-semibold block text-[11px] uppercase tracking-wider mb-1">
                  Next Follow-up Date
                </span>
                <span className="font-bold text-indigo-700 text-xs sm:text-sm">
                  {lead.nextFollowUpDate
                    ? new Date(lead.nextFollowUpDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                    : 'None Scheduled'}
                </span>
              </div>

              <div className="sm:col-span-2">
                <span className="text-slate-500 font-semibold block text-[11px] uppercase tracking-wider mb-1">
                  Experience / Background
                </span>
                <span className="font-bold text-slate-900 text-xs sm:text-sm">
                  {lead.experienceYears || 'Profile under evaluation'}
                </span>
              </div>
            </div>

            {/* Quick Action: Log Follow-up Conversation */}
            <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 space-y-4 shadow-xs">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 leading-tight">
                    Record Follow-up Call & Discussion Notes
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Every follow-up will be automatically timestamped with date, time, and status transition.
                  </p>
                </div>
                {interactionSuccess && (
                  <span className="text-xs font-semibold text-emerald-600 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Follow-up Logged!
                  </span>
                )}
              </div>

              <form onSubmit={handleAddInteraction} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Update Status
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Interview, Demo, Selected, In Negotiation..."
                      value={newStatus}
                      onChange={(e) => setNewStatus(e.target.value)}
                      className="input-saas w-full text-xs sm:text-sm py-2 font-semibold text-slate-800"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Salary Discussed / Offered
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Discussed ₹30k/month"
                      value={salaryDiscussed}
                      onChange={(e) => setSalaryDiscussed(e.target.value)}
                      className="input-saas w-full text-xs sm:text-sm py-2"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-bold text-slate-700">
                        Next Follow-up
                      </label>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => setQuickFollowUp(1)}
                          className="text-[10px] font-semibold text-indigo-700 bg-indigo-50 px-1.5 py-0.2 rounded hover:bg-indigo-100"
                        >
                          Tomorrow
                        </button>
                        <button
                          type="button"
                          onClick={() => setQuickFollowUp(3)}
                          className="text-[10px] font-semibold text-indigo-700 bg-indigo-50 px-1.5 py-0.2 rounded hover:bg-indigo-100"
                        >
                          In 3d
                        </button>
                      </div>
                    </div>
                    <input
                      type="date"
                      value={nextFollowUpDate}
                      onChange={(e) => setNextFollowUpDate(e.target.value)}
                      className="input-saas w-full text-xs sm:text-sm py-2"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Discussion Remarks <span className="text-[#DC2C2B]">*</span>
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Record conversation details (e.g. Conducted technical screening. Candidate has 4 years experience in Python & Django. Agreed for demo session on Saturday 10:30 AM)..."
                    value={discussionRemarks}
                    onChange={(e) => setDiscussionRemarks(e.target.value)}
                    className="input-saas w-full text-xs sm:text-sm py-2 resize-none"
                    required
                  />
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={savingInteraction}
                    className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-white bg-[#DC2C2B] hover:bg-[#B91C1C] transition-all flex items-center gap-2 disabled:opacity-50 cursor-pointer shadow-sm shadow-[#DC2C2B]/20"
                  >
                    {savingInteraction ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Saving Follow-up...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>Record Conversation & Update Status</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>

            {/* Conversation History Timeline with Date & Timestamps */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-slate-500" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Timestamped Conversation History & Follow-ups
                  </h3>
                </div>
                <span className="text-xs text-slate-500 font-medium">
                  {lead.interactionHistory?.length || 0} interaction(s) recorded
                </span>
              </div>

              {!lead.interactionHistory || lead.interactionHistory.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  No interactions recorded yet. Log your first discussion above.
                </div>
              ) : (
                <div className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-slate-200">
                  {lead.interactionHistory.map((item, idx) => {
                    const activityDate = new Date(item.activityDate);
                    const formattedDate = activityDate.toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric'
                    });
                    const formattedTime = activityDate.toLocaleTimeString('en-IN', {
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: true
                    });

                    return (
                      <div key={item._id || idx} className="relative group">
                        {/* Timeline Bullet */}
                        <div className="absolute -left-6 top-1 w-5 h-5 rounded-full bg-white border-2 border-indigo-500 flex items-center justify-center shadow-xs">
                          <div className="w-2 h-2 rounded-full bg-indigo-600" />
                        </div>

                        {/* Card Content */}
                        <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 hover:border-slate-300 transition-all text-xs space-y-1.5">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <span className="font-bold text-slate-800 flex items-center gap-1.5">
                              <User className="w-3.5 h-3.5 text-slate-500" />
                              <span>{item.performedBy || 'COI Representative'}</span>
                            </span>
                            <span className="text-[11px] font-mono text-slate-500 font-medium bg-white px-2 py-0.5 rounded border border-slate-200/60 shadow-2xs">
                              📅 {formattedDate} at ⏰ {formattedTime}
                            </span>
                          </div>

                          {/* Status Transition Badge & Salary */}
                          <div className="flex items-center gap-2 flex-wrap pt-0.5">
                            {item.previousStatus && item.previousStatus !== item.newStatus ? (
                              <div className="flex items-center gap-1.5">
                                <span className="text-slate-400 line-through text-[11px] font-medium">{item.previousStatus}</span>
                                <span className="text-slate-400">➔</span>
                                <CoiLeadStatusBadge status={item.newStatus} size="sm" showIcon={false} />
                              </div>
                            ) : (
                              <CoiLeadStatusBadge status={item.newStatus} size="sm" showIcon={false} />
                            )}

                            {item.salaryDiscussed && (
                              <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                💰 {item.salaryDiscussed}
                              </span>
                            )}

                            {item.nextFollowUpDate && (
                              <span className="text-[11px] text-slate-500 flex items-center gap-1 ml-auto">
                                <CalendarDays className="w-3 h-3 text-slate-400" />
                                <span>Next: {new Date(item.nextFollowUpDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</span>
                              </span>
                            )}
                          </div>

                          {/* Remarks */}
                          <p className="text-slate-700 leading-relaxed font-normal pt-1 whitespace-pre-wrap">
                            {item.discussionRemarks}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between text-xs text-slate-500 shrink-0">
          <span>Candidate ID: <strong className="font-mono text-slate-700">{lead?._id?.slice(-8).toUpperCase()}</strong></span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default CoiLeadDetailsModal;
