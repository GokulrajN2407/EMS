import React, { useContext, useEffect, useState, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  LifeBuoy,
  CheckSquare,
  X,
  ArrowRight,
  AlertCircle,
  Clock,
  CheckCircle2,
  Upload,
  Calendar,
  Bell
} from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import API from '../services/api';

const normalize = (val = '') => String(val || '').trim().toLowerCase();

const CO_HEADS_BY_DEPT = {
  coi: ['s raja', 'gokulnath r d'],
  'coi (center of information)': ['s raja', 'gokulnath r d']
};

const isHeadOrCoHead = (userName, headName, deptName) => {
  const u = normalize(userName);
  if (!u) return false;
  if (headName && u === normalize(headName)) return true;
  const coList = CO_HEADS_BY_DEPT[normalize(deptName)] || [];
  return coList.includes(u);
};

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

const formatDueDate = (dateVal) => {
  if (!dateVal) return '';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
};

const isOverdue = (dateVal) => {
  if (!dateVal) return false;
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return d < today;
};

const getActionableSupport = (tickets, user) => {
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
    const isRequesterHead = isHeadOrCoHead(user.name, t.departmentHeadName, t.requesterDepartment);
    const isTargetHead = isHeadOrCoHead(user.name, t.supportTeamHeadName, t.department);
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

const getActionableTasks = (tasks, user) => {
  if (!user || !Array.isArray(tasks)) return [];
  const isAdmin = user.role === 'admin' || user.role === 'superadmin';

  if (isAdmin) {
    return tasks.filter((t) => t.status === 'Pending Review');
  }
  return tasks.filter((t) => t.status === 'In Progress');
};

const SupportAlertPopup = () => {
  const { user } = useContext(AuthContext);
  const location = useLocation();
  const navigate = useNavigate();
  const [supportItems, setSupportItems] = useState([]);
  const [taskItems, setTaskItems] = useState([]);
  const [open, setOpen] = useState(false);

  const isAdmin = user?.role === 'admin' || user?.role === 'superadmin';
  const userKey = user?._id || user?.id || user?.employeeId || '';
  const storageKey = userKey ? `ems_support_popup_seen_${userKey}` : '';
  const supportPath = isAdmin ? '/admin/support-requests' : '/employee/support-requests';
  const tasksPath = isAdmin ? '/admin/tasks' : '/employee/tasks';

  const getSeenFingerprint = useCallback(() => {
    if (!storageKey) return '';
    try {
      return sessionStorage.getItem(storageKey) || '';
    } catch {
      return '';
    }
  }, [storageKey]);

  const buildFingerprint = (sList, tList) => {
    const sPart = sList.map((t) => `S:${t._id}:${t.status}`).sort().join('|');
    const tPart = tList.map((t) => `T:${t._id}:${t.status}`).sort().join('|');
    return `${sPart}__${tPart}`;
  };

  const markSeen = useCallback((sList, tList) => {
    if (!storageKey) return;
    const fp = buildFingerprint(sList, tList);
    try {
      sessionStorage.setItem(storageKey, fp);
    } catch {
      // ignore storage errors
    }
  }, [storageKey]);

  useEffect(() => {
    if (!user || !userKey) return;
    // Don't interrupt user if they are already on the support requests or tasks page
    if (location.pathname.includes('/support-requests') || location.pathname.includes('/tasks')) {
      setOpen(false);
      return;
    }

    let active = true;
    const checkAlerts = async () => {
      try {
        const [supportRes, taskRes] = await Promise.allSettled([
          API.get('/support-requests', { headers: { 'x-skip-cache': 'true' } }),
          API.get(isAdmin ? '/tasks' : '/tasks/employee', { headers: { 'x-skip-cache': 'true' } })
        ]);

        let actionableSupport = [];
        if (supportRes.status === 'fulfilled') {
          const data = supportRes.value.data;
          const list = data?.data || data?.requests || (Array.isArray(data) ? data : []);
          actionableSupport = getActionableSupport(list, user);
        }

        let actionableTasks = [];
        if (taskRes.status === 'fulfilled') {
          const data = taskRes.value.data;
          const list = Array.isArray(data) ? data : data?.data || data?.tasks || [];
          actionableTasks = getActionableTasks(list, user);
        }

        if (!active || (actionableSupport.length === 0 && actionableTasks.length === 0)) return;

        const fp = buildFingerprint(actionableSupport, actionableTasks);
        const seenFp = getSeenFingerprint();

        if (fp !== seenFp) {
          setSupportItems(actionableSupport);
          setTaskItems(actionableTasks);
          setOpen(true);
        }
      } catch {
        // silent fail
      }
    };

    checkAlerts();
    return () => {
      active = false;
    };
  }, [user, userKey, isAdmin, location.pathname, getSeenFingerprint]);

  const handleClose = () => {
    markSeen(supportItems, taskItems);
    setOpen(false);
  };

  const handleGo = (path) => {
    markSeen(supportItems, taskItems);
    setOpen(false);
    navigate(path);
  };

  const totalCount = supportItems.length + taskItems.length;
  if (!open || totalCount === 0) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]">
      <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-200 flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5 text-[#DC2C2B]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">Pending Alerts</h3>
                <span className="px-2 py-0.5 rounded-full bg-[#DC2C2B] text-white text-xs font-bold">
                  {totalCount}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {supportItems.length > 0 && taskItems.length > 0
                  ? `${supportItems.length} support request(s) and ${taskItems.length} task(s) need attention.`
                  : supportItems.length > 0
                  ? `${supportItems.length} support request(s) need your attention.`
                  : isAdmin
                  ? `${taskItems.length} task(s) waiting for your approval.`
                  : `${taskItems.length} assigned task(s) in progress.`}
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

        {/* Scrollable Content */}
        <div className="max-h-[58vh] overflow-y-auto p-4 space-y-4">
          {/* Support Requests Section */}
          {supportItems.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-0.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 uppercase tracking-wide">
                  <LifeBuoy className="w-3.5 h-3.5 text-[#DC2C2B]" />
                  Support Requests ({supportItems.length})
                </div>
                <button
                  onClick={() => handleGo(supportPath)}
                  className="text-[11px] font-bold text-[#DC2C2B] hover:underline cursor-pointer"
                >
                  Open page →
                </button>
              </div>
              <div className="space-y-2">
                {supportItems.map((ticket) => {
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
                      className="p-3 rounded-xl border border-slate-200 bg-white hover:border-slate-300 transition-colors"
                    >
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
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
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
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
            </div>
          )}

          {/* Tasks Section */}
          {taskItems.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-0.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 uppercase tracking-wide">
                  <CheckSquare className="w-3.5 h-3.5 text-blue-600" />
                  {isAdmin ? `Tasks Pending Review (${taskItems.length})` : `Assigned Tasks (${taskItems.length})`}
                </div>
                <button
                  onClick={() => handleGo(tasksPath)}
                  className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
                >
                  Open page →
                </button>
              </div>
              <div className="space-y-2">
                {taskItems.map((task) => {
                  const priority = normalize(task.priority || 'medium');
                  const overdue = isOverdue(task.dueDate);
                  const dueLabel = formatDueDate(task.dueDate);
                  const assignee = task.assignedTo?.name || task.department || '';

                  return (
                    <div
                      key={task._id}
                      className="p-3 rounded-xl border border-slate-200 bg-white hover:border-slate-300 transition-colors"
                    >
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                            isAdmin
                              ? 'bg-purple-50 text-purple-800 border-purple-200'
                              : 'bg-blue-50 text-blue-800 border-blue-200'
                          }`}
                        >
                          {isAdmin ? 'Needs Review' : 'In Progress'}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                            PRIORITY_STYLE[priority] || PRIORITY_STYLE.medium
                          }`}
                        >
                          {priority}
                        </span>
                        {dueLabel && (
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-semibold ml-auto ${
                              overdue ? 'text-rose-600' : 'text-slate-500'
                            }`}
                          >
                            <Calendar className="w-3 h-3" />
                            {overdue ? `Overdue · ${dueLabel}` : `Due ${dueLabel}`}
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 leading-snug">
                        {task.title}
                      </h4>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                        {assignee && (
                          <span>
                            {task.assignedTo?.name ? 'Assigned to: ' : 'Team: '}
                            <strong className="text-slate-700 font-semibold">{assignee}</strong>
                          </span>
                        )}
                        {task.points ? (
                          <span>
                            <strong className="text-slate-700 font-semibold">{task.points} pts</strong>
                          </span>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-100 bg-slate-50/70">
          <button
            onClick={handleClose}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
          >
            Later
          </button>
          {taskItems.length > 0 && (
            <button
              onClick={() => handleGo(tasksPath)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
            >
              View Tasks
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
          {supportItems.length > 0 && (
            <button
              onClick={() => handleGo(supportPath)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#DC2C2B] hover:bg-[#b82221] text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
            >
              View Support
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default SupportAlertPopup;
