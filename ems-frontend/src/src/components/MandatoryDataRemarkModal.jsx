import React, { useContext, useEffect, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  UploadCloud,
  FileText,
  X,
  Loader2,
  Send,
  Clock
} from 'lucide-react';
import toast from 'react-hot-toast';
import { AuthContext } from '../context/AuthContext';
import API from '../services/api';

const formatBytes = (bytes = 0) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const MandatoryDataRemarkModal = () => {
  const { user } = useContext(AuthContext);
  const [queue, setQueue] = useState([]);
  const [responseText, setResponseText] = useState('');
  const [files, setFiles] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const userId = String(user?._id || user?.id || '');

  const fetchPendingRemarks = useCallback(async () => {
    if (!userId) return;
    try {
      const res = await API.get('/support-requests', { headers: { 'x-skip-cache': 'true' } });
      const list = Array.isArray(res.data?.data) ? res.data.data : [];
      const pending = list.filter((req) => {
        if (!req.dataRemarkPending) return false;
        if (req.status === 'resolved' || req.status === 'rejected') return false;
        const reqById = String(req.requestedBy?._id || req.requestedBy || '');
        return reqById === userId;
      });
      setQueue(pending);
    } catch {
      // silent
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    fetchPendingRemarks();
    const timer = setInterval(fetchPendingRemarks, 20000);
    window.addEventListener('ems:support-updated', fetchPendingRemarks);
    return () => {
      clearInterval(timer);
      window.removeEventListener('ems:support-updated', fetchPendingRemarks);
    };
  }, [userId, fetchPendingRemarks]);

  // Block Escape key while mandatory modal is active
  useEffect(() => {
    if (queue.length === 0) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [queue.length]);

  // Block Browser Back/Forward and warn on reload/close until missing data is submitted
  useEffect(() => {
    if (queue.length === 0) return;
    const lockedUrl = window.location.href;
    window.history.pushState({ mandatoryDataRemarkLock: true }, '', lockedUrl);

    const handlePopState = () => {
      window.history.pushState({ mandatoryDataRemarkLock: true }, '', lockedUrl);
      setErrorMsg('Please submit the missing data requested before leaving this popup.');
    };

    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [queue.length]);

  if (!userId || queue.length === 0) return null;

  const current = queue[0];

  const handleFilePick = (fileList) => {
    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;
    setFiles((prev) => [...prev, ...incoming].slice(0, 10));
  };

  const handleRemoveFile = (idx) => {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const clean = responseText.trim();
    if (!clean && files.length === 0) {
      setErrorMsg('Please enter the missing details or attach the required document(s).');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      const fd = new FormData();
      if (clean) fd.append('response', clean);
      files.forEach((f) => fd.append('attachments', f));

      await API.patch(`/support-requests/${current._id}/resolve-data-remark`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      toast.success(`Missing data submitted for ${current.requestNumber}`);
      setResponseText('');
      setFiles([]);
      setQueue((prev) => prev.filter((item) => item._id !== current._id));
      window.dispatchEvent(new Event('ems:support-updated'));
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'Failed to submit missing data. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] bg-slate-900/75 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white rounded-xl border border-slate-300 shadow-2xl w-full max-w-xl max-h-[92vh] overflow-hidden flex flex-col">
        {/* Header — NO close button */}
        <div className="px-5 py-4 bg-amber-50 border-b border-amber-200 flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-amber-600 text-white flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">
                Missing Data Required
              </h2>
              {queue.length > 1 && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-200 text-amber-900">
                  1 of {queue.length}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-700 mt-0.5">
              Please provide the missing information below to continue using EMS.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1">
          {/* Request Meta */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1">
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span className="font-bold text-slate-900">{current.requestNumber}</span>
              <span className="text-slate-300">|</span>
              <span className="text-slate-700 font-semibold">{current.department}</span>
            </div>
            <p className="text-sm font-bold text-slate-900 leading-snug">{current.title}</p>
          </div>

          {/* Remark Mentioned by Team */}
          <div className="bg-rose-50 border border-rose-200 rounded-lg p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-rose-800 uppercase tracking-wide text-[11px]">
                What Data Is Missing
              </span>
              <span className="text-[11px] text-rose-700 font-medium inline-flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {current.dataRemarkBy || 'Target Team'}
                {current.dataRemarkAt
                  ? ` · ${new Date(current.dataRemarkAt).toLocaleString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: true
                    })}`
                  : ''}
              </span>
            </div>
            <p className="text-sm font-semibold text-slate-900 whitespace-pre-wrap leading-relaxed">
              {current.dataRemark}
            </p>
          </div>

          {/* Response Textarea */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-800">
              Provide Missing Details / Reply *
            </label>
            <textarea
              value={responseText}
              onChange={(e) => {
                setResponseText(e.target.value);
                if (errorMsg) setErrorMsg('');
              }}
              rows={4}
              placeholder="Enter the missing details, numbers, dates, college name, links, etc..."
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-600 resize-y"
            />
          </div>

          {/* Optional File Attachment */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-800">
              Attach Missing Document(s) (Optional)
            </label>
            <label className="flex items-center justify-center gap-2 px-4 py-3 border border-dashed border-slate-400 hover:border-slate-700 rounded-lg bg-slate-50 cursor-pointer text-xs font-semibold text-slate-700 transition">
              <UploadCloud className="w-4 h-4 text-slate-600" />
              <span>Click to attach images, PDF, Excel, or Word files</span>
              <input
                type="file"
                multiple
                accept="image/*,.pdf,.xls,.xlsx,.csv,.doc,.docx,.txt"
                className="hidden"
                onChange={(e) => {
                  handleFilePick(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>

            {files.length > 0 && (
              <div className="space-y-1.5">
                {files.map((f, idx) => (
                  <div
                    key={`${f.name}-${idx}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-slate-500 shrink-0" />
                      <span className="truncate font-medium text-slate-800">{f.name}</span>
                      <span className="text-slate-400 shrink-0">{formatBytes(f.size)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveFile(idx)}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>{submitting ? 'Submitting...' : 'Submit Missing Data & Continue'}</span>
          </button>
        </form>
      </div>
    </div>,
    document.body
  );
};

export default MandatoryDataRemarkModal;
