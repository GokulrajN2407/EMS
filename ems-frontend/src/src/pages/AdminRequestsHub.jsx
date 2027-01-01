import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import API, { clearApiCache } from '../services/api';
import LogoSpinner from '../components/LogoSpinner';
import { 
  FileCheck2, 
  Receipt, 
  CalendarDays, 
  ShieldAlert, 
  Search, 
  Banknote,
  Eye, 
  X, 
  Lock, 
  Paperclip,
  FileCheck,
  Download,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Building2,
  FileText
} from 'lucide-react';

const AdminRequestsHub = ({ expensesOnly = false }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState(
    expensesOnly
      ? 'expenses'
      : queryTab && ['expenses', 'leaves', 'complaints', 'npc', 'attendance'].includes(queryTab)
      ? queryTab
      : 'expenses'
  );

  useEffect(() => {
    if (expensesOnly) {
      setActiveTab('expenses');
      return;
    }
    const tab = searchParams.get('tab');
    if (tab && ['expenses', 'leaves', 'complaints', 'npc', 'attendance'].includes(tab)) {
      setActiveTab(tab);
    }
  }, [searchParams, expensesOnly]);

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setStatusFilter('All');
    setSearchTerm('');
    setNpcDepartmentFilter('All');
    setSearchParams({ tab });
  };

  // Data states
  const [expenses, setExpenses] = useState([]);
  const [expenseSummary, setExpenseSummary] = useState(null);
  
  const [leaves, setLeaves] = useState([]);
  const [leaveSummary, setLeaveSummary] = useState(null);

  const [complaints, setComplaints] = useState([]);
  const [complaintSummary, setComplaintSummary] = useState(null);

  const [npcList, setNpcList] = useState([]);
  const [npcStats, setNpcStats] = useState(null);
  const [npcDepartmentFilter, setNpcDepartmentFilter] = useState('All');
  const [previewNpcDoc, setPreviewNpcDoc] = useState(null);

  const [attendanceRequests, setAttendanceRequests] = useState([]);
  const [attendanceSummary, setAttendanceSummary] = useState(null);

  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  // Action Modals state
  const [actionItem, setActionItem] = useState(null); // { type: 'expense'|'leave'|'complaint'|'npc'|'attendance', data: item, action: 'Approve'|'Reject'|'Paid'|'StatusUpdate' }
  const [actionRemarks, setActionRemarks] = useState('');
  const [newComplaintStatus, setNewComplaintStatus] = useState('Resolved');
  const [actionLoading, setActionLoading] = useState(false);
  const [previewMedia, setPreviewMedia] = useState(null);

  // Load all 5 streams (or expenses only for Accounts / Accountant view)
  const fetchAllData = async (showLoading = true) => {
    try {
      if (showLoading) setLoading(true);
      if (expensesOnly) {
        const expRes = await API.get('/expenses', { headers: { 'x-skip-cache': 'true' } });
        setExpenses(expRes.data.expenses || []);
        setExpenseSummary(expRes.data.summary || null);
        return;
      }
      const [expRes, leaveRes, compRes, npcRes, npcStatsRes, attRes] = await Promise.all([
        API.get('/expenses', { headers: { 'x-skip-cache': 'true' } }),
        API.get('/leaves', { headers: { 'x-skip-cache': 'true' } }),
        API.get('/complaints', { headers: { 'x-skip-cache': 'true' } }),
        API.get('/npc-documents', { headers: { 'x-skip-cache': 'true' } }),
        API.get('/npc-documents/stats', { headers: { 'x-skip-cache': 'true' } }),
        API.get('/attendance/admin/regularization-requests', { headers: { 'x-skip-cache': 'true' } }).catch(() => ({ data: { requests: [], summary: null } }))
      ]);

      setExpenses(expRes.data.expenses || []);
      setExpenseSummary(expRes.data.summary || null);

      setLeaves(leaveRes.data.leaves || []);
      setLeaveSummary(leaveRes.data.summary || null);

      setComplaints(compRes.data.complaints || []);
      setComplaintSummary(compRes.data.summary || null);

      setNpcList(npcRes.data.documents || []);
      setNpcStats(npcStatsRes.data.stats || null);

      setAttendanceRequests(attRes.data.requests || []);
      setAttendanceSummary(attRes.data.summary || null);
    } catch (err) {
      console.error('Failed to load admin request data', err);
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData(true);
  }, []);

  // Handle Expense Status Update (Optimistic & Instant)
  const handleExpenseAction = async (expenseId, status) => {
    const finalStatus =
      status === 'Approve' ? 'Approved' :
      status === 'Reject' ? 'Rejected' :
      status === 'Paid' ? 'Paid' : status;
    const currentRemarks = actionRemarks;

    // Immediately close modal for instant feedback
    setActionItem(null);
    setActionRemarks('');

    // Optimistically update state
    setExpenses(prev =>
      prev.map(item =>
        item._id === expenseId
          ? { ...item, status: finalStatus, adminRemarks: currentRemarks }
          : item
      )
    );
    setExpenseSummary(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        pending: Math.max(0, (prev.pending || 0) - 1),
        approved: finalStatus === 'Approved' ? (prev.approved || 0) + 1 : prev.approved,
        rejected: finalStatus === 'Rejected' ? (prev.rejected || 0) + 1 : prev.rejected
      };
    });

    try {
      await API.put(`/expenses/${expenseId}/status`, {
        status: finalStatus,
        adminRemarks: currentRemarks
      });
      clearApiCache('/expenses');
      fetchAllData(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update expense status');
      fetchAllData(false);
    }
  };

  // Handle Leave Status Update (Optimistic & Instant)
  const handleLeaveAction = async (leaveId, status) => {
    const finalStatus =
      status === 'Approve' ? 'Approved' :
      status === 'Reject' ? 'Rejected' : status;
    const currentRemarks = actionRemarks;

    // Immediately close modal for instant feedback
    setActionItem(null);
    setActionRemarks('');

    // Optimistically update state
    setLeaves(prev =>
      prev.map(item =>
        item._id === leaveId
          ? { ...item, status: finalStatus, adminRemarks: currentRemarks }
          : item
      )
    );
    setLeaveSummary(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        pending: Math.max(0, (prev.pending || 0) - 1),
        approved: finalStatus === 'Approved' ? (prev.approved || 0) + 1 : prev.approved,
        rejected: finalStatus === 'Rejected' ? (prev.rejected || 0) + 1 : prev.rejected
      };
    });

    try {
      await API.put(`/leaves/${leaveId}/status`, {
        status: finalStatus,
        adminRemarks: currentRemarks
      });
      clearApiCache('/leaves');
      fetchAllData(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update leave request');
      fetchAllData(false);
    }
  };

  // Handle Complaint Status & Resolution Update (Optimistic & Instant)
  const handleComplaintAction = async (complaintId) => {
    const targetStatus = newComplaintStatus;
    const currentRemarks = actionRemarks;

    // Immediately close modal for instant feedback
    setActionItem(null);
    setActionRemarks('');

    // Optimistically update state
    setComplaints(prev =>
      prev.map(item =>
        item._id === complaintId
          ? { ...item, status: targetStatus, adminResponse: currentRemarks }
          : item
      )
    );

    try {
      await API.put(`/complaints/${complaintId}/status`, {
        status: targetStatus,
        adminResponse: currentRemarks,
        progressNote: `Status updated to ${targetStatus} with resolution notes.`
      });
      clearApiCache('/complaints');
      fetchAllData(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update complaint status');
      fetchAllData(false);
    }
  };

  // Handle NPC Document Verification Action (Optimistic & Instant)
  const handleNpcAction = async (npcDocId, action) => {
    const finalStatus = action === 'Approve' ? 'Approved' : 'Rejected';
    const currentRemarks = actionRemarks;

    // Immediately close modal for instant feedback
    setActionItem(null);
    setActionRemarks('');

    // Optimistically update state
    setNpcList(prev =>
      prev.map(item =>
        item.document?._id === npcDocId
          ? {
              ...item,
              status: finalStatus,
              document: { ...item.document, status: finalStatus, adminRemarks: currentRemarks }
            }
          : item
      )
    );

    setNpcStats(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        pending: Math.max(0, (prev.pending || 0) - 1),
        approved: finalStatus === 'Approved' ? (prev.approved || 0) + 1 : prev.approved,
        rejected: finalStatus === 'Rejected' ? (prev.rejected || 0) + 1 : prev.rejected
      };
    });

    try {
      await API.patch(`/npc-documents/${npcDocId}/status`, {
        status: finalStatus,
        adminRemarks: currentRemarks
      });
      clearApiCache('/npc-documents');
      fetchAllData(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update NPC document status');
      fetchAllData(false);
    }
  };

  // Handle Attendance Regularization Review (Optimistic & Instant)
  const handleAttendanceAction = async (requestId, status) => {
    const currentRemarks = actionRemarks;

    // Immediately close modal
    setActionItem(null);
    setActionRemarks('');

    // Optimistically update state
    setAttendanceRequests(prev =>
      prev.map(item =>
        item._id === requestId
          ? { ...item, status, adminRemarks: currentRemarks }
          : item
      )
    );

    setAttendanceSummary(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        pendingCount: Math.max(0, (prev.pendingCount || 0) - 1),
        approvedCount: status === 'Approved' ? (prev.approvedCount || 0) + 1 : prev.approvedCount,
        rejectedCount: status === 'Rejected' ? (prev.rejectedCount || 0) + 1 : prev.rejectedCount
      };
    });

    try {
      await API.put(`/attendance/admin/regularization-requests/${requestId}`, {
        status,
        adminRemarks: currentRemarks
      });
      clearApiCache('/attendance');
      fetchAllData(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update attendance request');
      fetchAllData(false);
    }
  };

  // Filtered lists
  const filteredExpenses = expenses.filter(exp => {
    const matchesStatus = statusFilter === 'All' || exp.status === statusFilter;
    const empName = exp.employee?.name || '';
    const empId = exp.employee?.employeeId || '';
    const matchesSearch = 
      exp.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      exp.category.toLowerCase().includes(searchTerm.toLowerCase()) ||
      empName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      empId.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const filteredLeaves = leaves.filter(l => {
    const matchesStatus = statusFilter === 'All' || l.status === statusFilter;
    const empName = l.employee?.name || '';
    const empId = l.employee?.employeeId || '';
    const matchesSearch = 
      l.leaveType.toLowerCase().includes(searchTerm.toLowerCase()) ||
      l.reason.toLowerCase().includes(searchTerm.toLowerCase()) ||
      empName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      empId.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const filteredComplaints = complaints.filter(c => {
    const matchesStatus = statusFilter === 'All' || c.status === statusFilter;
    const empName = c.employee?.name || '';
    const empId = c.employee?.employeeId || '';
    const matchesSearch = 
      c.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.ticketId.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.category.toLowerCase().includes(searchTerm.toLowerCase()) ||
      empName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      empId.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const filteredNpc = npcList.filter(item => {
    const matchesStatus = statusFilter === 'All' || item.status.toLowerCase() === statusFilter.toLowerCase();
    const matchesDept = npcDepartmentFilter === 'All' || (item.employee?.department || '').toLowerCase() === npcDepartmentFilter.toLowerCase();
    const empName = item.employee?.name || '';
    const empId = item.employee?.employeeId || '';
    const dept = item.employee?.department || '';
    const docName = item.document?.originalFilename || '';
    const certNum = item.document?.certificateNumber || '';
    const matchesSearch = 
      empName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      empId.toLowerCase().includes(searchTerm.toLowerCase()) ||
      dept.toLowerCase().includes(searchTerm.toLowerCase()) ||
      docName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      certNum.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesStatus && matchesDept && matchesSearch;
  });

  const filteredAttendanceRequests = attendanceRequests.filter(req => {
    const matchesStatus = statusFilter === 'All' || req.status === statusFilter;
    const empName = req.employee?.name || '';
    const empId = req.employee?.employeeId || req.employeeId || '';
    const dept = req.department || req.employee?.department || '';
    const dateStr = req.date || '';
    const reason = req.reason || '';
    const expl = req.explanation || '';
    const matchesSearch =
      empName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      empId.toLowerCase().includes(searchTerm.toLowerCase()) ||
      dept.toLowerCase().includes(searchTerm.toLowerCase()) ||
      dateStr.toLowerCase().includes(searchTerm.toLowerCase()) ||
      reason.toLowerCase().includes(searchTerm.toLowerCase()) ||
      expl.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const npcDepartments = Array.from(new Set(npcList.map(i => i.employee?.department).filter(Boolean))).sort();

  const formatFileSize = (bytes) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return 'N/A';
    try {
      return new Date(dateStr).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });
    } catch (e) {
      return dateStr;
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
              <FileCheck2 className="w-3 h-3 text-white" />
              {expensesOnly ? 'ACCOUNTS · EXPENSE APPROVALS' : 'APPROVALS & RESOLUTION CONSOLE'}
            </span>
          </div>

          <h1 className="text-lg sm:text-xl font-black text-slate-950 tracking-tight leading-snug">
            {expensesOnly ? 'Employee Expenses' : 'Employee Requests & Claims'}
          </h1>
          <p className="text-xs font-medium text-slate-600 leading-normal max-w-xl">
            {expensesOnly
              ? 'Review, approve, reject, and mark employee expense reimbursements & advances as paid.'
              : 'Review and take swift action on pending expense reimbursements, leave requests, and employee grievances.'}
          </p>
        </div>

        {/* Global Summary Badge */}
        <div className="flex items-center gap-2 z-10 shrink-0">
          <div className="bg-slate-100 px-4 py-2 rounded-xl border border-slate-300 text-center shadow-2xs">
            <span className="text-[10px] font-black uppercase text-slate-600 block tracking-wider">Pending Action</span>
            <span className="text-xl font-black text-[#DC2C2B] tabular-nums">
              {expensesOnly
                ? (expenseSummary?.pendingCount || 0)
                : (expenseSummary?.pendingCount || 0) + (leaveSummary?.pendingCount || 0) + (complaintSummary?.openCount || 0) + (npcStats?.pending || 0) + (attendanceSummary?.pendingCount || 0)}
            </span>
          </div>
        </div>
      </div>

      {/* Main Navigation Tabs */}
      {!expensesOnly && (
      <div className="flex items-center gap-2 p-1.5 bg-slate-200/80 rounded-2xl border border-slate-300/80 overflow-x-auto scrollbar-none">
        <button
          onClick={() => handleTabChange('expenses')}
          className={`flex-1 flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl text-xs font-black transition-all whitespace-nowrap ${
            activeTab === 'expenses'
              ? 'bg-white text-slate-900 shadow-md border border-slate-200/90'
              : 'text-slate-700 hover:text-slate-900 hover:bg-white/50'
          }`}
        >
          <Receipt className="w-4 h-4 text-[#DC2C2B]" />
          <span>Expense Claims</span>
          {expenseSummary?.pendingCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-black">
              {expenseSummary.pendingCount}
            </span>
          )}
        </button>

        <button
          onClick={() => handleTabChange('leaves')}
          className={`flex-1 flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl text-xs font-black transition-all whitespace-nowrap ${
            activeTab === 'leaves'
              ? 'bg-white text-slate-900 shadow-md border border-slate-200/90'
              : 'text-slate-700 hover:text-slate-900 hover:bg-white/50'
          }`}
        >
          <CalendarDays className="w-4 h-4 text-emerald-600" />
          <span>Leave Requests</span>
          {leaveSummary?.pendingCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-black">
              {leaveSummary.pendingCount}
            </span>
          )}
        </button>

        <button
          onClick={() => handleTabChange('attendance')}
          className={`flex-1 flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl text-xs font-black transition-all whitespace-nowrap ${
            activeTab === 'attendance'
              ? 'bg-white text-slate-900 shadow-md border border-slate-200/90'
              : 'text-slate-700 hover:text-slate-900 hover:bg-white/50'
          }`}
        >
          <Clock className="w-4 h-4 text-amber-600" />
          <span>Missed Attendance</span>
          {attendanceSummary?.pendingCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-black">
              {attendanceSummary.pendingCount}
            </span>
          )}
        </button>

        <button
          onClick={() => handleTabChange('complaints')}
          className={`flex-1 flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl text-xs font-black transition-all whitespace-nowrap ${
            activeTab === 'complaints'
              ? 'bg-white text-slate-900 shadow-md border border-slate-200/90'
              : 'text-slate-700 hover:text-slate-900 hover:bg-white/50'
          }`}
        >
          <ShieldAlert className="w-4 h-4 text-rose-600" />
          <span>Complaints & Grievances</span>
          {(complaintSummary?.openCount || 0) + (complaintSummary?.investigatingCount || 0) > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black">
              {(complaintSummary?.openCount || 0) + (complaintSummary?.investigatingCount || 0)}
            </span>
          )}
        </button>

        <button
          onClick={() => handleTabChange('npc')}
          className={`flex-1 flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl text-xs font-black transition-all whitespace-nowrap ${
            activeTab === 'npc'
              ? 'bg-white text-slate-900 shadow-md border border-slate-200/90'
              : 'text-slate-700 hover:text-slate-900 hover:bg-white/50'
          }`}
        >
          <FileCheck className="w-4 h-4 text-indigo-600" />
          <span>NPC Certificates</span>
          {npcStats?.pending > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-black">
              {npcStats.pending}
            </span>
          )}
        </button>
      </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
          {(activeTab === 'expenses'
            ? ['All', 'Pending', 'Approved', 'Paid', 'Rejected']
            : activeTab === 'leaves'
            ? ['All', 'Pending', 'Approved', 'Rejected']
            : activeTab === 'attendance'
            ? ['All', 'Pending', 'Approved', 'Rejected']
            : activeTab === 'complaints'
            ? ['All', 'Open', 'Under Investigation', 'Resolved', 'Closed']
            : ['All', 'Pending Review', 'Approved', 'Rejected', 'Not Uploaded']
          ).map((status) => (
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

        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          {activeTab === 'npc' && npcDepartments.length > 0 && (
            <select
              value={npcDepartmentFilter}
              onChange={(e) => setNpcDepartmentFilter(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:ring-1 focus:ring-slate-400"
            >
              <option value="All">All Departments</option>
              {npcDepartments.map(dept => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </select>
          )}

          <div className="relative min-w-[240px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={activeTab === 'npc' ? "Search by employee, ID, department..." : `Search ${activeTab} by name, id, category...`}
              className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-[#DC2C2B] transition-all"
            />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="py-24 flex justify-center">
          <LogoSpinner label="Fetching records from server..." />
        </div>
      ) : (
        <>
          {/* TAB 1: EXPENSES */}
          {activeTab === 'expenses' && (
            <div className="space-y-4">
              {filteredExpenses.length === 0 ? (
                <div className="bg-white rounded-2xl p-12 text-center border border-slate-200/80 text-slate-500 font-bold">
                  No expense claims found matching your filter.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredExpenses.map((exp) => (
                    <div
                      key={exp._id}
                      className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:border-slate-300 transition-all flex flex-col justify-between space-y-4"
                    >
                      <div className="space-y-3">
                        {/* Employee Header */}
                        <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {exp.employee?.profilePhoto ? (
                              <img
                                src={exp.employee.profilePhoto}
                                alt={exp.employee.name}
                                className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-full bg-slate-900 text-white font-black text-xs flex items-center justify-center shrink-0">
                                {exp.employee?.name?.[0] || 'E'}
                              </div>
                            )}
                            <div className="truncate">
                              <h4 className="text-xs font-black text-slate-900 truncate leading-tight">
                                {exp.employee?.name || 'Unknown Employee'}
                              </h4>
                              <p className="text-[10px] font-bold text-slate-500">
                                ID: {exp.employee?.employeeId} • {exp.employee?.department}
                              </p>
                            </div>
                          </div>

                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                            exp.status === 'Approved'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : exp.status === 'Paid'
                              ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                              : exp.status === 'Rejected'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}>
                            {exp.status === 'Paid' ? 'Reimbursed' : exp.status}
                          </span>
                        </div>

                        {/* Claim Content */}
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
                              {exp.category}
                            </span>
                            <span className="text-[11px] font-bold text-slate-400">
                              {exp.expenseDate ? new Date(exp.expenseDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}
                            </span>
                          </div>
                          <h3 className="text-sm font-black text-slate-900 leading-snug">
                            {exp.title}
                          </h3>
                          {exp.description && (
                            <p className="text-xs font-medium text-slate-600 line-clamp-2 mt-1 bg-slate-50 p-2 rounded-xl border border-slate-100">
                              {exp.description}
                            </p>
                          )}
                          {exp.category === 'Advance' && exp.status === 'Pending' && (
                            <div className={`mt-2 text-xs font-bold p-2 rounded-xl border flex items-center gap-1.5 ${
                              exp.waitDaysLeft > 0
                                ? 'bg-amber-50 border-amber-200 text-amber-800'
                                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            }`}>
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {exp.waitDaysLeft > 0
                                  ? `Wait ${exp.waitDaysLeft} day(s) (eligible ${new Date(exp.advanceEligibleDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })})`
                                  : 'Waiting period complete — Ready to approve'}
                              </span>
                            </div>
                          )}
                          {exp.adminRemarks && (
                            <div className="mt-2 text-xs font-bold p-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-700">
                              <span className="text-[10px] font-black text-slate-500 block uppercase">Admin Remark:</span>
                              {exp.adminRemarks}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Claim Footer with Amount & Actions */}
                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                        <div>
                          <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">Claim</span>
                          <span className="text-lg font-black text-slate-900">
                            ₹{Number(exp.amount).toLocaleString('en-IN')}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {exp.receiptUrl && (
                            <button
                              onClick={() => setPreviewMedia(exp.receiptUrl)}
                              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                              title="Inspect Receipt"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                          )}

                          {exp.status === 'Pending' && (
                            <>
                              <button
                                disabled={exp.category === 'Advance' && exp.waitDaysLeft > 0}
                                onClick={() => {
                                  setActionItem({ type: 'expense', data: exp, action: 'Approve' });
                                  setActionRemarks('');
                                }}
                                title={
                                  exp.category === 'Advance' && exp.waitDaysLeft > 0
                                    ? `Wait ${exp.waitDaysLeft} more day(s) before approving`
                                    : 'Approve claim'
                                }
                                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed text-white text-xs font-black transition-colors"
                              >
                                {exp.category === 'Advance' && exp.waitDaysLeft > 0
                                  ? `Wait ${exp.waitDaysLeft}d`
                                  : 'Approve'}
                              </button>
                              <button
                                onClick={() => {
                                  setActionItem({ type: 'expense', data: exp, action: 'Reject' });
                                  setActionRemarks('');
                                }}
                                className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black transition-colors"
                              >
                                Reject
                              </button>
                            </>
                          )}

                          {exp.status === 'Approved' && (
                            <button
                              onClick={() => {
                                setActionItem({ type: 'expense', data: exp, action: 'Paid' });
                                setActionRemarks('');
                              }}
                              className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black flex items-center gap-1 transition-colors"
                            >
                              <Banknote className="w-3.5 h-3.5" />
                              <span>Mark Paid</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: LEAVES */}
          {activeTab === 'leaves' && (
            <div className="space-y-4">
              {filteredLeaves.length === 0 ? (
                <div className="bg-white rounded-2xl p-12 text-center border border-slate-200/80 text-slate-500 font-bold">
                  No leave requests found matching your filter.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredLeaves.map((l) => (
                    <div
                      key={l._id}
                      className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:border-slate-300 transition-all flex flex-col justify-between space-y-4"
                    >
                      <div className="space-y-3">
                        {/* Employee Header */}
                        <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {l.employee?.profilePhoto ? (
                              <img
                                src={l.employee.profilePhoto}
                                alt={l.employee.name}
                                className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-full bg-slate-900 text-white font-black text-xs flex items-center justify-center shrink-0">
                                {l.employee?.name?.[0] || 'E'}
                              </div>
                            )}
                            <div className="truncate">
                              <h4 className="text-xs font-black text-slate-900 truncate leading-tight">
                                {l.employee?.name || 'Unknown Employee'}
                              </h4>
                              <p className="text-[10px] font-bold text-slate-500">
                                ID: {l.employee?.employeeId} • {l.employee?.department}
                              </p>
                            </div>
                          </div>

                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                            l.status === 'Approved'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : l.status === 'Rejected'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}>
                            {l.status}
                          </span>
                        </div>

                        {/* Leave Details */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-800 text-[11px] font-black">
                              {l.leaveType}
                            </span>
                            <span className="text-xs font-black text-[#DC2C2B] bg-red-50 px-2 py-0.5 rounded-md border border-red-100">
                              {l.daysCount} {l.daysCount === 1 ? 'Day' : 'Days'} {l.isHalfDay ? `(${l.halfDayPeriod})` : ''}
                            </span>
                          </div>

                          <p className="text-xs font-bold text-slate-600">
                            {new Date(l.startDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                            {' → '}
                            {new Date(l.endDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </p>

                          <p className="text-xs font-medium text-slate-700 line-clamp-3 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                            {l.reason}
                          </p>

                          {l.emergencyContact && (
                            <p className="text-[11px] font-bold text-slate-500">
                              Emergency: {l.emergencyContact}
                            </p>
                          )}

                          {l.adminRemarks && (
                            <div className="text-xs font-bold p-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-700">
                              <span className="text-[10px] font-black text-slate-500 block uppercase">Admin Remark:</span>
                              {l.adminRemarks}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Footer Actions */}
                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                        <span className="text-[10px] font-bold text-slate-400">
                          Applied {new Date(l.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                        </span>

                        <div className="flex items-center gap-1.5">
                          {l.documentUrl && (
                            <button
                              onClick={() => setPreviewMedia(l.documentUrl)}
                              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                              title="View Document"
                            >
                              <Paperclip className="w-4 h-4" />
                            </button>
                          )}

                          {l.status === 'Pending' && (
                            <>
                              <button
                                onClick={() => {
                                  setActionItem({ type: 'leave', data: l, action: 'Approve' });
                                  setActionRemarks('');
                                }}
                                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black transition-colors"
                              >
                                Approve
                              </button>
                              <button
                                onClick={() => {
                                  setActionItem({ type: 'leave', data: l, action: 'Reject' });
                                  setActionRemarks('');
                                }}
                                className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black transition-colors"
                              >
                                Reject
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: COMPLAINTS */}
          {activeTab === 'complaints' && (
            <div className="space-y-4">
              {filteredComplaints.length === 0 ? (
                <div className="bg-white rounded-2xl p-12 text-center border border-slate-200/80 text-slate-500 font-bold">
                  No grievances found matching your filter.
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
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                            c.priority === 'Urgent'
                              ? 'bg-rose-500 text-white'
                              : c.priority === 'High'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-blue-50 text-blue-700'
                          }`}>
                            {c.priority} Priority
                          </span>
                          {c.isAnonymous ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black bg-purple-50 text-purple-700 border border-purple-200">
                              <Lock className="w-2.5 h-2.5" />
                              Anonymous Employee
                            </span>
                          ) : (
                            <span className="text-xs font-bold text-slate-600">
                              By {c.employee?.name} ({c.employee?.employeeId})
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <span className={`px-2.5 py-1 rounded-full text-xs font-black ${
                            c.status === 'Resolved'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : c.status === 'Under Investigation'
                              ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                              : c.status === 'Closed'
                              ? 'bg-slate-100 text-slate-700 border border-slate-200'
                              : 'bg-blue-50 text-blue-700 border border-blue-200'
                          }`}>
                            {c.status}
                          </span>
                          <button
                            onClick={() => {
                              setActionItem({ type: 'complaint', data: c, action: 'StatusUpdate' });
                              setNewComplaintStatus(c.status);
                              setActionRemarks(c.adminResponse || '');
                            }}
                            className="bg-slate-900 hover:bg-black text-white text-xs font-black px-3 py-1.5 rounded-xl transition-all"
                          >
                            Update Status
                          </button>
                        </div>
                      </div>

                      {/* Content */}
                      <div>
                        <h3 className="text-base font-black text-slate-900 mb-1">{c.title}</h3>
                        <p className="text-xs sm:text-sm font-medium text-slate-700 whitespace-pre-line leading-relaxed bg-slate-50/70 p-3 rounded-2xl border border-slate-100">
                          {c.description}
                        </p>
                      </div>

                      {/* Official Admin Response if already posted */}
                      {c.adminResponse && (
                        <div className="p-3.5 rounded-2xl bg-emerald-50/80 border border-emerald-200 text-emerald-900 text-xs">
                          <span className="font-black uppercase text-[10px] block mb-1 text-emerald-800">
                            Current HR Resolution Note:
                          </span>
                          <p className="font-semibold">{c.adminResponse}</p>
                        </div>
                      )}

                      {c.attachmentUrl && (
                        <div className="flex justify-end">
                          <button
                            onClick={() => setPreviewMedia(c.attachmentUrl)}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-xl transition-colors"
                          >
                            <Paperclip className="w-3.5 h-3.5" />
                            <span>View Attached Evidence</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: NPC CERTIFICATES (Non Pending Certificates) */}
          {activeTab === 'npc' && (
            <div className="space-y-4">
              {/* NPC Overview Stats Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs space-y-1">
                  <span className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider">Total Staff</span>
                  <div className="text-xl font-black text-slate-900 font-mono">{npcStats?.totalStaff || 0}</div>
                  <p className="text-[10px] text-slate-500 font-medium">Active roster members</p>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs space-y-1">
                  <span className="text-[10px] font-extrabold uppercase text-indigo-500 tracking-wider">Uploaded</span>
                  <div className="text-xl font-black text-indigo-600 font-mono">{npcStats?.uploaded || 0}</div>
                  <p className="text-[10px] text-slate-500 font-medium">{Math.round(((npcStats?.uploaded || 0) / Math.max(1, npcStats?.totalStaff || 1)) * 100)}% compliance</p>
                </div>

                <div className="bg-amber-50/60 p-4 rounded-2xl border border-amber-200/80 shadow-2xs space-y-1">
                  <span className="text-[10px] font-extrabold uppercase text-amber-700 tracking-wider">Pending Review</span>
                  <div className="text-xl font-black text-amber-800 font-mono">{npcStats?.pending || 0}</div>
                  <p className="text-[10px] text-amber-700 font-medium">Awaiting verification</p>
                </div>

                <div className="bg-emerald-50/60 p-4 rounded-2xl border border-emerald-200/80 shadow-2xs space-y-1">
                  <span className="text-[10px] font-extrabold uppercase text-emerald-700 tracking-wider">Approved</span>
                  <div className="text-xl font-black text-emerald-800 font-mono">{npcStats?.approved || 0}</div>
                  <p className="text-[10px] text-emerald-700 font-medium">Valid & verified</p>
                </div>
              </div>

              {/* Roster & Document Table */}
              {filteredNpc.length === 0 ? (
                <div className="bg-white rounded-2xl p-12 text-center border border-slate-200/80 text-slate-500 font-bold">
                  No employee records or NPC documents found matching your filter.
                </div>
              ) : (
                <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-2xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-black tracking-wider text-[10px]">
                        <tr>
                          <th className="py-3.5 px-4">Employee</th>
                          <th className="py-3.5 px-4">Department & Role</th>
                          <th className="py-3.5 px-4">NPC Document</th>
                          <th className="py-3.5 px-4">Submission Date</th>
                          <th className="py-3.5 px-4 text-center">Status</th>
                          <th className="py-3.5 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredNpc.map((item) => {
                          const emp = item.employee;
                          const doc = item.document;
                          const hasDoc = Boolean(doc);
                          const isDocApproved = item.status === 'Approved';
                          const isDocPending = item.status === 'Pending Review';
                          const isDocRejected = item.status === 'Rejected';

                          return (
                            <tr key={emp._id || emp.employeeId} className="hover:bg-slate-50/80 transition-colors">
                              {/* Employee */}
                              <td className="py-3.5 px-4">
                                <div className="flex items-center gap-3">
                                  {emp.profilePhoto ? (
                                    <img src={emp.profilePhoto} alt={emp.name} className="w-9 h-9 rounded-full object-cover border border-slate-200" />
                                  ) : (
                                    <div className="w-9 h-9 rounded-full bg-slate-900 text-white font-bold text-xs flex items-center justify-center shrink-0">
                                      {emp.name?.[0] || 'E'}
                                    </div>
                                  )}
                                  <div>
                                    <div className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
                                      <span>{emp.name}</span>
                                      <span className="font-mono text-xs text-slate-500 font-semibold">{emp.employeeId}</span>
                                    </div>
                                    <div className="text-[11px] text-slate-500 font-medium">{emp.email}</div>
                                  </div>
                                </div>
                              </td>

                              {/* Department & Role */}
                              <td className="py-3.5 px-4">
                                <div className="font-bold text-slate-900">{emp.department}</div>
                                <div className="text-[11px] text-slate-500 font-medium">{emp.designation || 'Staff'}</div>
                              </td>

                              {/* Document */}
                              <td className="py-3.5 px-4">
                                {hasDoc ? (
                                  <div className="space-y-0.5">
                                    <div className="font-bold text-slate-900 flex items-center gap-1.5 truncate max-w-[200px]" title={doc.originalFilename}>
                                      <FileText className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                                      <span className="truncate">{doc.originalFilename}</span>
                                    </div>
                                    <div className="text-[10px] text-slate-500 font-mono">
                                      {formatFileSize(doc.fileSize)}
                                      {doc.certificateNumber && ` • #${doc.certificateNumber}`}
                                    </div>
                                    {doc.notes && (
                                      <p className="text-[10px] text-slate-600 italic truncate max-w-[200px]" title={doc.notes}>
                                        "{doc.notes}"
                                      </p>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-slate-400 font-medium italic">No certificate uploaded</span>
                                )}
                              </td>

                              {/* Submission Date */}
                              <td className="py-3.5 px-4 font-mono text-xs text-slate-600">
                                {hasDoc ? formatDate(doc.uploadedAt) : '—'}
                              </td>

                              {/* Status */}
                              <td className="py-3.5 px-4 text-center">
                                <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black border shadow-2xs ${
                                  isDocApproved
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                    : isDocPending
                                    ? 'bg-amber-50 text-amber-800 border-amber-300'
                                    : isDocRejected
                                    ? 'bg-rose-50 text-rose-800 border-rose-300'
                                    : 'bg-slate-100 text-slate-600 border-slate-300'
                                }`}>
                                  {isDocApproved && <ShieldCheck className="w-3 h-3 text-emerald-600" />}
                                  {isDocPending && <Clock className="w-3 h-3 text-amber-600 animate-pulse" />}
                                  {isDocRejected && <AlertTriangle className="w-3 h-3 text-rose-600" />}
                                  <span>{item.status}</span>
                                </span>
                              </td>

                              {/* Actions */}
                              <td className="py-3.5 px-4 text-right">
                                {hasDoc ? (
                                  <div className="flex items-center justify-end gap-1.5">
                                    {/* Preview Button */}
                                    <button
                                      onClick={() => setPreviewNpcDoc(doc)}
                                      className="p-1.5 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                                      title="Preview Document"
                                    >
                                      <Eye className="w-4 h-4" />
                                    </button>

                                    {/* Download Button */}
                                    <a
                                      href={`${doc.fileUrl}?token=${localStorage.getItem('token') || ''}`}
                                      download={doc.originalFilename}
                                      className="p-1.5 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                                      title="Download File"
                                    >
                                      <Download className="w-4 h-4" />
                                    </a>

                                    {/* Quick Approve (if not already approved) */}
                                    {!isDocApproved && (
                                      <button
                                        onClick={() => {
                                          setActionItem({ type: 'npc', data: doc, action: 'Approve' });
                                          setActionRemarks('');
                                        }}
                                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all shadow-2xs cursor-pointer"
                                        title="Approve NPC Document"
                                      >
                                        Approve
                                      </button>
                                    )}

                                    {/* Quick Reject (if not already rejected) */}
                                    {!isDocRejected && (
                                      <button
                                        onClick={() => {
                                          setActionItem({ type: 'npc', data: doc, action: 'Reject' });
                                          setActionRemarks('');
                                        }}
                                        className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-all shadow-2xs cursor-pointer"
                                        title="Reject & Request Correction"
                                      >
                                        Reject
                                      </button>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-[11px] font-semibold text-slate-400">Awaiting Upload</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: ATTENDANCE REGULARIZATION (Missed Attendance / Forgot Punch) */}
          {activeTab === 'attendance' && (
            <div className="space-y-4">
              {/* Overview Stats Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs space-y-1">
                  <span className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider">Total Requests</span>
                  <div className="text-xl font-black text-slate-900 font-mono">{attendanceSummary?.totalCount || attendanceRequests.length}</div>
                  <p className="text-[10px] text-slate-500 font-medium">Missed punch submissions</p>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs space-y-1">
                  <span className="text-[10px] font-extrabold uppercase text-amber-600 tracking-wider">Pending Review</span>
                  <div className="text-xl font-black text-amber-600 font-mono">{attendanceSummary?.pendingCount || 0}</div>
                  <p className="text-[10px] text-slate-500 font-medium">Awaiting admin action</p>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs space-y-1">
                  <span className="text-[10px] font-extrabold uppercase text-emerald-600 tracking-wider">Approved & Present</span>
                  <div className="text-xl font-black text-emerald-600 font-mono">{attendanceSummary?.approvedCount || 0}</div>
                  <p className="text-[10px] text-slate-500 font-medium">Marked present</p>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs space-y-1">
                  <span className="text-[10px] font-extrabold uppercase text-rose-600 tracking-wider">Rejected</span>
                  <div className="text-xl font-black text-rose-600 font-mono">{attendanceSummary?.rejectedCount || 0}</div>
                  <p className="text-[10px] text-slate-500 font-medium">Declined requests</p>
                </div>
              </div>

              {/* Attendance Requests Table */}
              {filteredAttendanceRequests.length === 0 ? (
                <div className="bg-white rounded-2xl p-12 text-center border border-slate-200/80 text-slate-500 font-bold">
                  No missed attendance requests found matching your filter.
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-black uppercase text-slate-500 tracking-wider">
                          <th className="py-3 px-4">Employee</th>
                          <th className="py-3 px-4">Missed Date</th>
                          <th className="py-3 px-4">Requested Shift</th>
                          <th className="py-3 px-4">Reason & Explanation</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs font-semibold text-slate-700">
                        {filteredAttendanceRequests.map((req) => {
                          const isPending = req.status === 'Pending';
                          const isApproved = req.status === 'Approved';
                          const isRejected = req.status === 'Rejected';
                          const emp = req.employee || {};

                          return (
                            <tr key={req._id} className="hover:bg-slate-50/60 transition-colors">
                              {/* Employee Profile */}
                              <td className="py-3.5 px-4">
                                <div className="flex items-center gap-3">
                                  {emp.profilePhoto ? (
                                    <img
                                      src={emp.profilePhoto}
                                      alt={emp.name || 'Staff'}
                                      className="w-9 h-9 rounded-xl object-cover border border-slate-200 shrink-0"
                                      onError={(e) => { e.target.style.display = 'none'; }}
                                    />
                                  ) : (
                                    <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center font-black text-xs shrink-0">
                                      {(emp.name || req.employeeId || 'U').charAt(0).toUpperCase()}
                                    </div>
                                  )}
                                  <div>
                                    <div className="font-extrabold text-slate-900 leading-snug">
                                      {emp.name || req.employeeId || 'Staff Member'}
                                    </div>
                                    <div className="text-[10px] font-semibold text-slate-400 font-mono">
                                      {emp.employeeId || req.employeeId} • {req.department || emp.department || 'General'}
                                    </div>
                                  </div>
                                </div>
                              </td>

                              {/* Target Date */}
                              <td className="py-3.5 px-4">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-mono font-bold text-xs">
                                  <CalendarDays className="w-3.5 h-3.5 text-slate-500" />
                                  <span>{req.date}</span>
                                </span>
                              </td>

                              {/* Timings */}
                              <td className="py-3.5 px-4">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-900 font-bold text-xs border border-amber-200/80">
                                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                                  <span>{req.checkInTime} → {req.checkOutTime}</span>
                                </span>
                              </td>

                              {/* Reason & Explanation */}
                              <td className="py-3.5 px-4 max-w-xs">
                                <div className="font-bold text-slate-900 leading-tight">
                                  {req.reason}
                                </div>
                                {req.explanation && (
                                  <div className="text-[11px] text-slate-500 font-medium line-clamp-2 mt-0.5" title={req.explanation}>
                                    "{req.explanation}"
                                  </div>
                                )}
                                {req.adminRemarks && (
                                  <div className="text-[10px] text-slate-600 bg-slate-100 p-1 rounded mt-1 font-mono">
                                    Remarks: {req.adminRemarks}
                                  </div>
                                )}
                              </td>

                              {/* Status Badge */}
                              <td className="py-3.5 px-4">
                                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                                  isApproved
                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                                    : isPending
                                    ? 'bg-amber-50 text-amber-900 border border-amber-300'
                                    : 'bg-rose-50 text-rose-800 border border-rose-300'
                                }`}>
                                  {isApproved && <ShieldCheck className="w-3 h-3 text-emerald-600" />}
                                  {isPending && <Clock className="w-3 h-3 text-amber-600 animate-pulse" />}
                                  {isRejected && <AlertTriangle className="w-3 h-3 text-rose-600" />}
                                  <span>{isApproved ? 'Approved • Present' : req.status}</span>
                                </span>
                              </td>

                              {/* Actions */}
                              <td className="py-3.5 px-4 text-right">
                                {isPending ? (
                                  <div className="flex items-center justify-end gap-1.5">
                                    <button
                                      onClick={() => {
                                        setActionItem({ type: 'attendance', data: req, action: 'Approved' });
                                        setActionRemarks('Approved missed attendance punch');
                                      }}
                                      className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all shadow-2xs cursor-pointer inline-flex items-center gap-1"
                                      title="Approve & Mark Present"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>Approve</span>
                                    </button>

                                    <button
                                      onClick={() => {
                                        setActionItem({ type: 'attendance', data: req, action: 'Rejected' });
                                        setActionRemarks('');
                                      }}
                                      className="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-all shadow-2xs cursor-pointer"
                                      title="Reject Request"
                                    >
                                      <span>Reject</span>
                                    </button>
                                  </div>
                                ) : isApproved ? (
                                  <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                                    Day Regularized
                                  </span>
                                ) : (
                                  <span className="text-[11px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
                                    Declined
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ACTION REMARKS / APPROVAL MODAL */}
      {actionItem && createPortal(
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-lg w-full relative shadow-xl my-auto animate-fade-in">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  {actionItem.type === 'complaint' ? (
                    <ShieldAlert className="w-5 h-5 text-slate-700" />
                  ) : actionItem.type === 'expense' ? (
                    <Receipt className="w-5 h-5 text-slate-700" />
                  ) : actionItem.type === 'npc' ? (
                    <FileCheck className="w-5 h-5 text-indigo-600" />
                  ) : actionItem.type === 'attendance' ? (
                    <Clock className="w-5 h-5 text-amber-600" />
                  ) : (
                    <CalendarDays className="w-5 h-5 text-slate-700" />
                  )}
                  {actionItem.type === 'complaint' 
                    ? 'Update Grievance Status'
                    : actionItem.type === 'npc'
                    ? `${actionItem.action} NPC Document (${actionItem.data?.employeeName || 'Staff'})`
                    : actionItem.type === 'attendance'
                    ? `${actionItem.action === 'Approved' ? 'Approve' : 'Reject'} Attendance Regularization`
                    : `${actionItem.action} ${actionItem.type === 'expense' ? 'Expense Claim' : 'Leave Request'}`}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {actionItem.type === 'complaint' 
                    ? 'Provide official resolution response and change ticket status'
                    : actionItem.type === 'npc'
                    ? `Confirm ${actionItem.action.toLowerCase()} of Non Pending Certificate for ${actionItem.data?.employeeName || 'this employee'}`
                    : actionItem.type === 'attendance'
                    ? `Confirm ${actionItem.action.toLowerCase()} of missed attendance punch for ${actionItem.data?.employee?.name || actionItem.data?.employeeId} on ${actionItem.data?.date}. Approving marks this date as Present.`
                    : `Confirm and record official remarks for this ${actionItem.type}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActionItem(null)}
                className="p-2 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg border border-slate-200/80 transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Complaint specific status dropdown */}
            {actionItem.type === 'complaint' && (
              <div className="mb-4">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Change Status To
                </label>
                <select
                  value={newComplaintStatus}
                  onChange={(e) => setNewComplaintStatus(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20"
                >
                  <option value="Open">Open</option>
                  <option value="Under Investigation">Under Investigation</option>
                  <option value="Resolved">Resolved</option>
                  <option value="Closed">Closed</option>
                </select>
              </div>
            )}

            {/* Remarks / Response */}
            <div className="mb-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {actionItem.type === 'complaint' ? 'Official HR Resolution / Response' : 'Admin Remarks / Notes'}
              </label>
              <textarea
                rows="3"
                value={actionRemarks}
                onChange={(e) => setActionRemarks(e.target.value)}
                placeholder={
                  actionItem.type === 'complaint'
                    ? 'Write resolution explanation or instructions to employee...'
                    : 'Optional note or justification...'
                }
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20"
              />
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setActionItem(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={actionLoading}
                onClick={() => {
                  if (actionItem.type === 'expense') {
                    handleExpenseAction(actionItem.data._id, actionItem.action);
                  } else if (actionItem.type === 'leave') {
                    handleLeaveAction(actionItem.data._id, actionItem.action);
                  } else if (actionItem.type === 'complaint') {
                    handleComplaintAction(actionItem.data._id);
                  } else if (actionItem.type === 'npc') {
                    handleNpcAction(actionItem.data._id, actionItem.action);
                  } else if (actionItem.type === 'attendance') {
                    handleAttendanceAction(actionItem.data._id, actionItem.action);
                  }
                }}
                className={`px-5 py-2 rounded-xl text-xs font-bold text-white shadow-xs transition-all ${
                  actionItem.action === 'Reject'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-[#DC2C2B] hover:bg-[#B91C1C]'
                }`}
              >
                {actionLoading ? 'Processing...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Preview Attachment Modal */}
      {previewMedia && createPortal(
        <div 
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setPreviewMedia(null)}
        >
          <div className="bg-white border border-slate-200 rounded-2xl p-4 max-w-2xl w-full relative shadow-xl my-auto animate-fade-in" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
              <h4 className="text-sm font-bold text-slate-900">Attachment Preview</h4>
              <button
                onClick={() => setPreviewMedia(null)}
                className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg border border-slate-200/80 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img 
              src={previewMedia} 
              alt="Media Preview" 
              className="w-full h-auto max-h-[75vh] object-contain rounded-xl" 
            />
          </div>
        </div>,
        document.body
      )}

      {/* NPC Document Full Preview Modal */}
      {previewNpcDoc && createPortal(
        <div 
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setPreviewNpcDoc(null)}
        >
          <div 
            className="bg-white border border-slate-200 rounded-3xl max-w-4xl w-full max-h-[92vh] flex flex-col relative shadow-2xl animate-fade-in my-auto overflow-hidden" 
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0 border border-indigo-200 shadow-2xs">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
                    <span>{previewNpcDoc.originalFilename}</span>
                    {previewNpcDoc.certificateNumber && (
                      <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-slate-200/80 text-slate-700">
                        #{previewNpcDoc.certificateNumber}
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Employee: <span className="font-bold text-slate-800">{previewNpcDoc.employeeName} ({previewNpcDoc.employeeId})</span> • {previewNpcDoc.department}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <a
                  href={`${previewNpcDoc.fileUrl}?token=${localStorage.getItem('token') || ''}`}
                  download={previewNpcDoc.originalFilename}
                  className="px-3.5 py-1.5 bg-slate-900 hover:bg-black text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all shadow-2xs cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </a>

                <a
                  href={`${previewNpcDoc.fileUrl}?token=${localStorage.getItem('token') || ''}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all shadow-2xs cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Tab</span>
                </a>

                <button
                  onClick={() => setPreviewNpcDoc(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-xl border border-slate-200 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Viewer Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-100/60 min-h-[460px] flex items-center justify-center">
              {previewNpcDoc.fileName?.toLowerCase().endsWith('.pdf') || previewNpcDoc.fileType === 'application/pdf' ? (
                <iframe
                  src={`${previewNpcDoc.fileUrl}?token=${localStorage.getItem('token') || ''}`}
                  title="NPC Document PDF"
                  className="w-full h-[620px] rounded-2xl bg-white border border-slate-200 shadow-sm"
                />
              ) : (
                <img
                  src={`${previewNpcDoc.fileUrl}?token=${localStorage.getItem('token') || ''}`}
                  alt={previewNpcDoc.originalFilename}
                  className="max-h-[620px] w-auto mx-auto object-contain rounded-2xl shadow-md border border-slate-200 bg-white"
                />
              )}
            </div>

            {/* Viewer Footer */}
            <div className="p-4 border-t border-slate-100 bg-white flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
              <div className="text-xs text-slate-600 font-mono">
                Status: <strong className="text-slate-900">{previewNpcDoc.status}</strong>
                {previewNpcDoc.notes && <span className="ml-2 text-slate-500 font-sans">({previewNpcDoc.notes})</span>}
              </div>

              <div className="flex items-center gap-2">
                {previewNpcDoc.status !== 'Approved' && (
                  <button
                    onClick={() => {
                      const doc = previewNpcDoc;
                      setPreviewNpcDoc(null);
                      setActionItem({ type: 'npc', data: doc, action: 'Approve' });
                      setActionRemarks('');
                    }}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer"
                  >
                    Approve Certificate
                  </button>
                )}

                {previewNpcDoc.status !== 'Rejected' && (
                  <button
                    onClick={() => {
                      const doc = previewNpcDoc;
                      setPreviewNpcDoc(null);
                      setActionItem({ type: 'npc', data: doc, action: 'Reject' });
                      setActionRemarks('');
                    }}
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer"
                  >
                    Reject Certificate
                  </button>
                )}

                <button
                  onClick={() => setPreviewNpcDoc(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default AdminRequestsHub;
