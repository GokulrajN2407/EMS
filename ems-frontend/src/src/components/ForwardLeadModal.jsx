import React, { useState, useEffect, useContext } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ArrowRightLeft,
  Languages,
  UserCheck,
  Loader2,
  Send,
  ShieldAlert,
  CheckCircle2
} from 'lucide-react';
import toast from 'react-hot-toast';
import API from '../services/api';
import { AuthContext } from '../context/AuthContext';

const LANGUAGE_OPTIONS = [
  'Tamil',
  'Kannada',
  'Telugu',
  'Malayalam',
  'Hindi',
  'English',
  'Marathi / Other'
];

const ForwardLeadModal = ({ isOpen, onClose, lead, onForwarded }) => {
  const { user } = useContext(AuthContext);
  const isApprover = user?.role === 'admin' || user?.employeeId === 'TSMG018';

  const [employees, setEmployees] = useState([]);
  const [loadingEmployees, setLoadingEmployees] = useState(false);
  const [language, setLanguage] = useState('');
  const [targetEmployeeId, setTargetEmployeeId] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [requestedDone, setRequestedDone] = useState(false);

  const currentAssignedId = String(lead?.assignedTo?._id || lead?.assignedTo || '');

  useEffect(() => {
    if (!isOpen) return;
    setLanguage(lead?.preferredLanguage || '');
    setTargetEmployeeId('');
    setNote('');
    setRequestedDone(false);

    let active = true;
    const fetchEmployees = async () => {
      setLoadingEmployees(true);
      try {
        const res = await API.get('/leads/marketing-employees');
        if (active && Array.isArray(res.data)) {
          setEmployees(res.data);
        }
      } catch (err) {
        toast.error('Failed to load marketing team members');
      } finally {
        if (active) setLoadingEmployees(false);
      }
    };
    fetchEmployees();
    return () => {
      active = false;
    };
  }, [isOpen, lead]);

  const eligibleEmployees = employees.filter(
    (emp) => String(emp._id) !== currentAssignedId
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!targetEmployeeId) {
      toast.error('Please select a marketing colleague to forward this lead to');
      return;
    }
    if (!language.trim()) {
      toast.error('Please select the customer language');
      return;
    }

    setSubmitting(true);
    try {
      const res = await API.post(`/leads/${lead._id}/forward`, {
        targetEmployeeId,
        language: language.trim(),
        note: note.trim()
      });
      setRequestedDone(true);
      toast.success(res.data?.message || 'Lead forward requested');
      if (onForwarded) {
        onForwarded(res.data?.lead);
      }
      setTimeout(() => {
        if (onClose) onClose();
      }, 1100);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to forward lead');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen || !lead) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[110] bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden my-auto text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#DC2C2B] flex items-center justify-center shrink-0">
              <ArrowRightLeft className="w-4.5 h-4.5 text-white" />
            </div>
            <div>
              <h3 className="text-sm font-bold tracking-tight">Forward Lead / Call</h3>
              <p className="text-[11px] text-slate-300">
                Transfer to a colleague who speaks the customer&apos;s language
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Lead Preview */}
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 truncate">
                {lead.customerName || 'Customer'}
              </div>
              <div className="text-[11px] font-mono font-semibold text-slate-600 mt-0.5">
                {lead.phoneNumber}
                {lead.customerLocation ? ` • ${lead.customerLocation}` : ''}
              </div>
            </div>
            <span className="shrink-0 px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-semibold text-slate-700">
              Now: {lead.assignedTo?.name || 'You'}
            </span>
          </div>

          {/* Step 1: Customer Language */}
          <div>
            <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800 uppercase tracking-wider mb-2">
              <Languages className="w-3.5 h-3.5 text-[#DC2C2B]" />
              <span>1. Customer Language</span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              {LANGUAGE_OPTIONS.map((lang) => {
                const active = language === lang;
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setLanguage(lang)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#DC2C2B] text-white border-[#DC2C2B] shadow-2xs'
                        : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {lang}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Select Target Colleague */}
          <div>
            <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800 uppercase tracking-wider mb-2">
              <UserCheck className="w-3.5 h-3.5 text-[#DC2C2B]" />
              <span>2. Forward To Marketing Colleague</span>
            </label>

            {loadingEmployees ? (
              <div className="py-5 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-[#DC2C2B]" />
                Loading team members...
              </div>
            ) : eligibleEmployees.length === 0 ? (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
                No other active marketing employees available.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                {eligibleEmployees.map((emp) => {
                  const selected = targetEmployeeId === String(emp._id);
                  return (
                    <button
                      key={emp._id}
                      type="button"
                      onClick={() => setTargetEmployeeId(String(emp._id))}
                      className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-red-50 border-[#DC2C2B] ring-1 ring-[#DC2C2B]'
                          : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xs font-bold text-slate-900 truncate">{emp.name}</div>
                      <div className="text-[11px] text-slate-600 font-mono mt-0.5">
                        {emp.employeeId}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Step 3: Optional Note */}
          <div>
            <label className="block text-[11px] font-bold text-slate-800 uppercase tracking-wider mb-1">
              3. Quick Note (Optional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Customer speaks Kannada, asking about M8 stove price..."
              className="w-full px-3 py-2 text-xs text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#DC2C2B]"
            />
          </div>

          {!isApprover && (
            <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 flex items-center gap-2 text-xs text-amber-900">
              <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                This lead will transfer once approved by <strong>Admin / Lead Manager</strong>.
              </span>
            </div>
          )}

          {requestedDone && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-300 flex items-center gap-2 text-xs font-bold text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                {isApprover
                  ? 'Forwarded successfully!'
                  : 'Requested! Sent to Admin / Deepak for approval.'}
              </span>
            </div>
          )}

          {/* Footer */}
          <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || requestedDone || !targetEmployeeId || !language}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-white text-xs font-bold shadow-xs cursor-pointer disabled:cursor-not-allowed ${
                requestedDone
                  ? 'bg-emerald-600'
                  : 'bg-[#DC2C2B] hover:bg-red-700 disabled:bg-slate-300'
              }`}
            >
              {requestedDone ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {isApprover ? 'Forwarded!' : 'Requested!'}
                </>
              ) : submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Sending...
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  {isApprover ? 'Forward Lead Now' : 'Send Forward Request'}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

export default ForwardLeadModal;
