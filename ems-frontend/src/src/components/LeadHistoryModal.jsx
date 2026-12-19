import React, { useEffect, useState } from 'react';
import { X, MessageSquare, Clock, Loader2, ArrowRight } from 'lucide-react';
import api from '../services/api';
import LeadStatusBadge from './LeadStatusBadge';

/**
 * Clean, dedicated modal that shows ONLY the customer discussion & status history timeline.
 */
const LeadHistoryModal = ({ isOpen, onClose, lead }) => {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen || !lead?._id) return;
    let active = true;
    const fetchHistory = async () => {
      setLoading(true);
      try {
        const res = await api.get(`/leads/${lead._id}`);
        if (active) {
          const items = res.data?.lead?.interactionHistory || res.data?.interactionHistory || lead.interactionHistory || [];
          setHistory([...items].sort((a, b) => new Date(b.activityDate || b.createdAt) - new Date(a.activityDate || a.createdAt)));
        }
      } catch {
        if (active) {
          const items = lead.interactionHistory || [];
          setHistory([...items].sort((a, b) => new Date(b.activityDate || b.createdAt) - new Date(a.activityDate || a.createdAt)));
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchHistory();
    return () => { active = false; };
  }, [isOpen, lead?._id]);

  if (!isOpen || !lead) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4" onClick={onClose}>
      <div
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 truncate">
                Discussion History — {lead.customerName}
              </h3>
              <p className="text-xs font-medium text-slate-600">
                {lead.phoneNumber} • {history.length} {history.length === 1 ? 'activity' : 'activities'} recorded
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-3">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-12 text-slate-600 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
              <span className="text-xs font-semibold">Loading discussion history...</span>
            </div>
          ) : history.length === 0 ? (
            <div className="text-center py-12 text-slate-500 text-sm font-medium">
              No discussion history recorded yet for this customer.
            </div>
          ) : (
            <div className="relative pl-5 space-y-3 before:content-[''] before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
              {history.map((item, idx) => {
                const rawDate = item.activityDate || item.createdAt;
                const d = rawDate ? new Date(rawDate) : null;
                const isValidDate = d && !isNaN(d.getTime());
                const noteText = item.remarks || item.notes;
                return (
                <div
                  key={item._id || idx}
                  className="relative rounded-xl border border-slate-300 bg-white p-3.5 shadow-2xs"
                >
                  <span className="absolute -left-[19px] top-4 w-3 h-3 rounded-full bg-indigo-600 ring-4 ring-white" />
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-1.5">
                    <span className="text-[13px] font-bold text-slate-900">
                      {item.performedBy || item.updatedByName || 'Representative'}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                      <Clock className="w-3.5 h-3.5 text-slate-600" />
                      {isValidDate
                        ? d.toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: true
                          })
                        : '—'}
                    </span>
                  </div>

                  {(item.previousStatus || item.newStatus) && (
                    <div className="flex items-center gap-1.5 flex-wrap mb-2">
                      {item.previousStatus && item.previousStatus !== 'None' && (
                        <>
                          <span className="text-xs font-semibold text-slate-600 line-through">
                            {item.previousStatus}
                          </span>
                          <ArrowRight className="w-3 h-3 text-slate-500" />
                        </>
                      )}
                      {item.newStatus && <LeadStatusBadge status={item.newStatus} />}
                      {item.nextFollowUpDate && (
                        <span className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded font-bold ml-auto">
                          Follow-up: {new Date(item.nextFollowUpDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </span>
                      )}
                    </div>
                  )}

                  {noteText && (
                    <p className="text-[13px] text-slate-900 font-medium leading-relaxed break-words bg-slate-50 rounded-lg px-3 py-2 border border-slate-200">
                      {noteText}
                    </p>
                  )}
                </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default LeadHistoryModal;
