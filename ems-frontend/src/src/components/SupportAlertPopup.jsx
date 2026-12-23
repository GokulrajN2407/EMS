import React, { useContext, useEffect, useState, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { LifeBuoy, X, ArrowRight, AlertCircle, Clock, CheckCircle2, Upload } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import API from '../services/api';

const normalize = (val = '') => String(val || '').trim().toLowerCase();

const STATUS_META = {
  pending_dept_head: {
    label: 'Head Approval Needed',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    icon: Clock
  },
  pending_support_head: {
    label: 'Assign Team Needed',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
    icon: AlertCircle
  },
  approved_for_member: {
    label: 'Upload Proof Needed',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
    icon: Upload
  },
  in_progress: {
    label: 'In Progress',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    icon: Clock
  },
  pending_requester_verify: {
    label: 'Verify Proof Needed',
    badgeClass: 'bg-purple-50 text-purple-800 border-purple-200',
    icon: CheckCircle2
  },
  pending_admin_approval: {
    label: 'Admin Approval Needed',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    icon: CheckCircle2
  }
};

const PRIORITY_STYLE = {
  urgent: 'bg-rose-600 text-white',
  high: 'bg-rose-50 text-rose-700 border border-rose-200',
  medium: 'bg-slate-100 text-slate-700 border border-slate-200',
  low: 'bg-slate-50 text-slate-500 border border-slate-200'
};

const getActionableTickets = (tickets, user) => {
  if (!user || !Array.isArray(tickets)) return [];
  const isAdmin = user.role === 'admin' || user.role === 'superadmin';
  const userName = normalize(user.name);
  const userDept = normalize(user.department);
  const userId = String(user._id || user.id || '');

  return tickets.filter((t) => {
    const status = t.status;
    if (!status || status === 'resolved' || status === 'rejected') return false;

    const reqById = String(t.requestedBy?._id || t.requestedBy || '');
    const isRequester = Boolean(userId && reqById && userId === reqById);
    const isRequesterHead = Boolean(userName && normalize(t.departmentHeadName) === userName);
    const isTargetHead = Boolean(userName && normalize(t.supportTeamHeadName) === userName);
    const isTargetDept = Boolean(userDept && normalize(t.department) === userDept);
    const isTargetLeader = Boolean(userName && normalize(t.targetTeamLeaderName) === userName);
    const isAssigned = Boolean(
      (userId && String(t.assignedMember?._id || t.assignedMember || '') === userId) ||
      (userName && normalize(t.assignedMemberName) === userName)
    );

    if (isAdmin && status === 'pending_admin_approval') return true;
    if (isRequesterHead && status === 'pending_dept_head') return true;
    if (isTargetHead && status === 'pending_support_head') return true;
    if ((isTargetDept || isTargetLeader || isAssigned || isTargetHead) && (status === 'approved_for_member' || status === 'in_progress')) {
      return true;
    }
    if (isRequester && status === 'pending_requester_verify') return true;

    return false;
  });
};

const SupportAlertPopup = () => {
  const { user } = useContext(AuthContext);
  const location = useLocation();
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);

  const userKey = user?._id || user?.id || user?.employeeId || '';
  const storageKey = userKey ? `ems_support_popup_seen_${userKey}` : '';
  const supportPath = user?.role === 'admin' || user?.role === 'superadmin'
    ? '/admin/support-requests'
    : '/employee/support-requests';

  const getSeenFingerprint = useCallback(() => {
    if (!storageKey) return '';
    try {
      return sessionStorage.getItem(storageKey) || '';
    } catch {
      return '';
    }
  }, [storageKey]);

  const markSeen = useCallback((list) => {
    if (!storageKey) return;
    const fp = list.map((t) => `${t._id}:${t.status}`).sort().join('|');
    try {
      sessionStorage.setItem(storageKey, fp);
    } catch {
      // ignore storage errors
    }
  }, [storageKey]);

  useEffect(() => {
    if (!user || !userKey) return;
    // Don't interrupt user if they are already on the support requests page
    if (location.pathname.includes('/support-requests')) {
      setOpen(false);
      return;
    }

    let active = true;
    const checkSupportRequests = async () => {
      try {
        const res = await API.get('/support-requests', { headers: { 'x-skip-cache': 'true' } });
        const list = res.data?.data || res.data?.requests || (Array.isArray(res.data) ? res.data : []);
        const actionable = getActionableTickets(list, user);
        if (!active || actionable.length === 0) return;

        const fp = actionable.map((t) => `${t._id}:${t.status}`).sort().join('|');
        const seenFp = getSeenFingerprint();

        if (fp !== seenFp) {
          setItems(actionable);
          setOpen(true);
        }
      } catch {
        // silent fail
      }
    };

    checkSupportRequests();
    return () => {
      active = false;
    };
  }, [user, userKey, location.pathname, getSeenFingerprint]);

  const handleClose = () => {
    markSeen(items);
    setOpen(false);
  };

  const handleViewAll = () => {
    markSeen(items);
    setOpen(false);
    navigate(supportPath);
  };

  if (!open || items.length === 0) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]">
      <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-200 flex items-center justify-center shrink-0">
              <LifeBuoy className="w-5 h-5 text-[#DC2C2B]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">Support Request Alert</h3>
                <span className="px-2 py-0.5 rounded-full bg-[#DC2C2B] text-white text-xs font-bold">
                  {items.length}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {items.length === 1
                  ? '1 support request needs your team’s attention.'
                  : `${items.length} support requests need your team’s attention.`}
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* List */}
        <div className="max-h-[55vh] overflow-y-auto p-4 space-y-2.5">
          {items.map((ticket) => {
            const statusInfo = STATUS_META[ticket.status] || {
              label: ticket.status,
              badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
              icon: AlertCircle
            };
            const StatusIcon = statusInfo.icon;
            const priority = normalize(ticket.priority || 'medium');

            return (
              <div
                key={ticket._id}
                className="p-3.5 rounded-xl border border-slate-200 bg-white hover:border-slate-300 transition-colors"
              >
                <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                  <span className="text-[11px] font-bold text-slate-500 tracking-tight">
                    {ticket.requestNumber}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold ${statusInfo.badgeClass}`}
                  >
                    <StatusIcon className="w-3 h-3" />
                    {statusInfo.label}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                      PRIORITY_STYLE[priority] || PRIORITY_STYLE.medium
                    }`}
                  >
                    {priority}
                  </span>
                </div>

                <h4 className="text-sm font-bold text-slate-900 leading-snug">
                  {ticket.title}
                </h4>

                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                  {ticket.requestedByName && (
                    <span>
                      Raised by: <strong className="text-slate-700 font-semibold">{ticket.requestedByName}</strong>
                    </span>
                  )}
                  {ticket.department && (
                    <span>
                      Team: <strong className="text-slate-700 font-semibold">{ticket.department}</strong>
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-slate-100 bg-slate-50/70">
          <button
            onClick={handleClose}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
          >
            Later
          </button>
          <button
            onClick={handleViewAll}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#DC2C2B] hover:bg-[#b82221] text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
          >
            View Support Requests
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default SupportAlertPopup;
