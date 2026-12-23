import React, { useContext, useEffect, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  RotateCcw,
  FileText,
  Eye,
  Download,
  Loader2,
  AlertTriangle,
  Calendar,
  ArrowLeft,
  ShieldAlert
} from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import API, { clearApiCache } from '../services/api';
import { downloadFile } from '../utils/downloadFile';

const normalize = (val = '') => String(val || '').trim().toLowerCase();

const isSankarganesh = (user) => {
  if (!user) return false;
  const name = normalize(user.name);
  return name.includes('sankarganesh');
};

const PRIORITY_STYLE = {
  urgent: 'bg-rose-600 text-white',
  high: 'bg-rose-50 text-rose-700 border border-rose-200',
  medium: 'bg-slate-100 text-slate-700 border border-slate-200',
  low: 'bg-slate-50 text-slate-500 border border-slate-200'
};

const formatDueDate = (dateVal) => {
  if (!dateVal) return '';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const MandatoryTaskReviewModal = () => {
  const { user } = useContext(AuthContext);
  const location = useLocation();
  const [queue, setQueue] = useState([]);
  const [activeDoc, setActiveDoc] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null); // { task, action: 'approve' | 'revise' }
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const userId = String(user?._id || user?.id || '');
  const eligible = isSankarganesh(user);
  const isTasksPage = location.pathname.includes('/tasks');

  const fetchPendingReviews = useCallback(async () => {
    if (!eligible || !userId) return;
    try {
      const res = await API.get('/tasks', { headers: { 'x-skip-cache': 'true' } });
      const list = Array.isArray(res.data) ? res.data : res.data?.data || res.data?.tasks || [];

      const mustReview = list.filter((t) => {
        if (t.status !== 'Pending Review') return false;
        const hasProof = Array.isArray(t.attachments) && t.attachments.length > 0;
        if (!hasProof) return false;

        const creatorId = String(t.createdBy?._id || t.createdBy || '');
        const isCreator = Boolean(creatorId && userId && creatorId === userId);
        return isCreator;
      });

      setQueue(mustReview);
    } catch {
      // silent fail (e.g. non-head user)
    }
  }, [eligible, userId]);

  useEffect(() => {
    if (!eligible || !userId || !isTasksPage) return;
    fetchPendingReviews();
    const interval = setInterval(fetchPendingReviews, 30000);
    window.addEventListener('ems:tasks-updated', fetchPendingReviews);
    return () => {
      clearInterval(interval);
      window.removeEventListener('ems:tasks-updated', fetchPendingReviews);
    };
  }, [eligible, userId, isTasksPage, fetchPendingReviews]);

  // Block Escape key while mandatory review modal is open
  useEffect(() => {
    if (!eligible || !isTasksPage || queue.length === 0) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (confirmAction) {
          setConfirmAction(null);
        } else if (activeDoc) {
          setActiveDoc(null);
        } else {
          e.preventDefault();
          e.stopPropagation();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [eligible, isTasksPage, queue.length, activeDoc, confirmAction]);

  // Block Browser Back/Forward button and warn on refresh/tab close until reviewed
  useEffect(() => {
    if (!eligible || !isTasksPage || queue.length === 0) return;
    const lockedUrl = window.location.href;

    // Push a guard state onto history so Back triggers popstate instead of leaving
    window.history.pushState({ mandatoryReviewLock: true }, '', lockedUrl);

    const handlePopState = () => {
      window.history.pushState({ mandatoryReviewLock: true }, '', lockedUrl);
      setErrorMsg('Please Approve or Revise this task before going back.');
    };

    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
      return '';
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [eligible, isTasksPage, queue.length]);

  const handleDecision = async () => {
    if (!confirmAction?.task) return;
    const { task, action } = confirmAction;
    const newStatus = action === 'approve' ? 'Completed' : 'In Progress';

    setSubmitting(true);
    setErrorMsg('');
    try {
      await API.patch(`/tasks/${task._id}/status`, { status: newStatus });
      clearApiCache('/tasks');
      setConfirmAction(null);
      setActiveDoc(null);
      setQueue((prev) => prev.filter((item) => item._id !== task._id));
      // Notify other components (like TaskManagement) to refresh if open
      window.dispatchEvent(new CustomEvent('ems:tasks-updated'));
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'Failed to update task status. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!eligible || !isTasksPage || queue.length === 0) return null;

  const currentTask = queue[0];
  const backendOrigin = (API.defaults.baseURL || '').replace(/\/api\/?$/, '');
  const resolveUrl = (url) => (url?.startsWith('http') ? url : `${backendOrigin}${url}`);
  const priority = normalize(currentTask.priority || 'medium');
  const assignee = currentTask.assignedTo?.name || currentTask.department || 'Team';
  const docs = currentTask.attachments || [];

  return createPortal(
    <div className="fixed inset-0 z-[10000] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        className="w-full max-w-3xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header - No Close Button */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 bg-amber-50/70 shrink-0">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5 text-amber-800" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">Action Required: Review Completed Task</h3>
                <span className="px-2 py-0.5 rounded-full bg-[#DC2C2B] text-white text-xs font-bold">
                  {queue.length} pending
                </span>
              </div>
              <p className="text-xs text-amber-900/80 mt-0.5">
                Proof document uploaded. Please <strong>Approve</strong> or <strong>Revise</strong> this task to continue.
              </p>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {errorMsg}
            </div>
          )}

          {activeDoc ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                <button
                  type="button"
                  onClick={() => setActiveDoc(null)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back to Task Details
                </button>
                <span className="text-xs font-bold text-slate-700 truncate max-w-[260px] sm:max-w-md">
                  {activeDoc.originalName}
                </span>
                <button
                  type="button"
                  onClick={() => downloadFile(resolveUrl(activeDoc.url), activeDoc.originalName)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-black text-white text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </button>
              </div>
              <div className="bg-slate-100 rounded-xl border border-slate-200 p-2 flex items-center justify-center min-h-[360px]">
                {activeDoc.isImg ? (
                  <img
                    src={resolveUrl(activeDoc.url)}
                    alt={activeDoc.originalName}
                    className="max-h-[56vh] max-w-full object-contain rounded"
                  />
                ) : activeDoc.isPdf ? (
                  <iframe
                    src={`${resolveUrl(activeDoc.url)}#navpanes=0&view=FitH`}
                    title={activeDoc.originalName}
                    className="w-full h-[56vh] rounded bg-white"
                  />
                ) : (
                  <div className="text-center p-8 space-y-2">
                    <FileText className="w-10 h-10 text-slate-400 mx-auto" />
                    <p className="text-sm font-bold text-slate-700">{activeDoc.originalName}</p>
                    <button
                      type="button"
                      onClick={() => downloadFile(resolveUrl(activeDoc.url), activeDoc.originalName)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> Download File
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Task Summary Card */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md bg-purple-100 text-purple-800 border border-purple-200 text-[10px] font-bold">
                    Pending Review
                  </span>
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${PRIORITY_STYLE[priority] || PRIORITY_STYLE.medium}`}>
                    {priority}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-600">
                    {currentTask.points || 20} pts
                  </span>
                  {currentTask.dueDate && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 ml-auto">
                      <Calendar className="w-3 h-3" /> Due {formatDueDate(currentTask.dueDate)}
                    </span>
                  )}
                </div>
                <h4 className="text-base font-bold text-slate-900">{currentTask.title}</h4>
                {currentTask.description && (
                  <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">{currentTask.description}</p>
                )}
                <div className="pt-1 text-xs text-slate-600">
                  Assigned to: <strong className="text-slate-900">{assignee}</strong>
                </div>
              </div>

              {/* Uploaded Proof Documents */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                  Uploaded Proof Documents ({docs.length})
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {docs.map((att, idx) => {
                    const url = resolveUrl(att.url);
                    const isImg = att.mimeType?.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg)$/i.test(att.originalName || '');
                    const isPdf = att.mimeType === 'application/pdf' || /\.pdf$/i.test(att.originalName || '');
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setActiveDoc({ ...att, isImg, isPdf })}
                        className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50/40 text-left transition cursor-pointer"
                      >
                        {isImg ? (
                          <img src={url} alt={att.originalName} className="w-11 h-11 object-cover rounded-lg border shrink-0" />
                        ) : (
                          <div className="w-11 h-11 rounded-lg bg-red-50 text-red-700 border border-red-200 flex items-center justify-center shrink-0 text-[10px] font-bold">
                            {isPdf ? 'PDF' : 'DOC'}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-slate-800 truncate">{att.originalName}</p>
                          <p className="text-[10px] text-slate-400">{att.size ? `${(att.size / 1024).toFixed(1)} KB` : 'Click to preview'}</p>
                        </div>
                        <Eye className="w-4 h-4 text-blue-600 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 shrink-0">
          {confirmAction ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs font-bold text-slate-800">
                {confirmAction.action === 'approve'
                  ? 'Confirm Approve? This task will be marked Completed and points will be awarded.'
                  : 'Confirm Revise? This task will be sent back to In Progress.'}
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setConfirmAction(null)}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleDecision}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-bold cursor-pointer disabled:opacity-60 ${
                    confirmAction.action === 'approve'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-amber-600 hover:bg-amber-700'
                  }`}
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {confirmAction.action === 'approve' ? 'Yes, Approve' : 'Yes, Revise'}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-[11px] font-semibold text-slate-500">
                This window closes only after you Approve or Revise.
              </span>
              <div className="flex items-center gap-2.5 ml-auto">
                <button
                  type="button"
                  onClick={() => setConfirmAction({ task: currentTask, action: 'revise' })}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold cursor-pointer transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Revise
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction({ task: currentTask, action: 'approve' })}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold shadow-sm cursor-pointer transition"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default MandatoryTaskReviewModal;
