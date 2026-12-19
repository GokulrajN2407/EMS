import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import API, { clearApiCache } from '../services/api';
import LogoSpinner from '../components/LogoSpinner';
import { 
  Users, 
  CheckSquare, 
  Award, 
  History,
  TrendingUp,
  Activity,
  ArrowUpRight,
  ClipboardList,
  Plus,
  Calendar,
  Clock,
  CheckCircle2,
  XCircle,
  UserCheck,
  Building2,
  MapPin,
  Camera,
  ArrowRight,
  LayoutDashboard,
  ShieldAlert,
  AlertTriangle,
  Eye,
  X,
  Lock,
  Paperclip,
  MessageSquare,
  Send,
  ExternalLink,
  Bell,
  BellRing
} from 'lucide-react';

const AdminDashboard = () => {
  const [stats, setStats] = useState(null);
  const [activities, setActivities] = useState([]);
  const [attendanceSummary, setAttendanceSummary] = useState(null);
  const [attendanceRecords, setAttendanceRecords] = useState([]);
  const [attendanceFilter, setAttendanceFilter] = useState('All');
  
  // Complaints & Grievances State
  const [complaints, setComplaints] = useState([]);
  const [complaintSummary, setComplaintSummary] = useState(null);
  const [complaintFilter, setComplaintFilter] = useState('All');
  const [selectedComplaint, setSelectedComplaint] = useState(null);
  const [newComplaintStatus, setNewComplaintStatus] = useState('Resolved');
  const [actionRemarks, setActionRemarks] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [previewMedia, setPreviewMedia] = useState(null);
  
  const [loading, setLoading] = useState(true);

  const fetchComplaintsOnly = async () => {
    try {
      const compRes = await API.get('/complaints', { headers: { 'x-skip-cache': 'true' } });
      if (compRes?.data) {
        setComplaints(compRes.data.complaints || []);
        setComplaintSummary(compRes.data.summary || null);
      }
    } catch (err) {
      console.error('Failed to refresh complaints', err);
    }
  };

  const handleResolveComplaint = async (complaintId) => {
    const targetStatus = newComplaintStatus;
    const currentRemarks = actionRemarks;

    setSelectedComplaint(null);
    setActionRemarks('');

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
        progressNote: `Status updated to ${targetStatus} from executive dashboard.`
      });
      clearApiCache('/complaints');
      fetchComplaintsOnly();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update complaint');
      fetchComplaintsOnly();
    }
  };

  useEffect(() => {
    let isMounted = true;
    const fetchData = async () => {
      try {
        setLoading(true);
        const [statsRes, activityRes, attendanceRes, complaintsRes] = await Promise.allSettled([
          API.get('/dashboard/stats'),
          API.get('/activity-logs'),
          API.get('/attendance/admin'),
          API.get('/complaints', { headers: { 'x-skip-cache': 'true' } })
        ]);

        if (!isMounted) return;

        if (statsRes.status === 'fulfilled' && statsRes.value?.data) {
          setStats(statsRes.value.data);
        }
        if (activityRes.status === 'fulfilled' && Array.isArray(activityRes.value?.data)) {
          setActivities(activityRes.value.data.slice(0, 5));
        }
        if (attendanceRes.status === 'fulfilled' && attendanceRes.value?.data) {
          setAttendanceSummary(attendanceRes.value.data.summary);
          setAttendanceRecords(attendanceRes.value.data.records || []);
        }
        if (complaintsRes.status === 'fulfilled' && complaintsRes.value?.data) {
          setComplaints(complaintsRes.value.data.complaints || []);
          setComplaintSummary(complaintsRes.value.data.summary || null);
        }
      } catch (err) {
        console.error('Failed to load admin dashboard data', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchData();
    return () => { isMounted = false; };
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[450px]">
        <LogoSpinner size="lg" label="Loading overview dashboard..." />
      </div>
    );
  }

  const filteredAttendance = attendanceRecords.filter(r => {
    if (attendanceFilter === 'Present') return r.status === 'Present';
    if (attendanceFilter === 'Checked Out') return r.status === 'Checked Out';
    return true;
  });

  const filteredComplaints = complaints.filter(c => {
    if (complaintFilter === 'Open') return c.status === 'Open';
    if (complaintFilter === 'Under Investigation') return c.status === 'Under Investigation';
    if (complaintFilter === 'Resolved') return c.status === 'Resolved' || c.status === 'Closed';
    return true;
  });

  const todayFormatted = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });

  const presentPercent = attendanceSummary?.totalEmployees ? Math.round(((attendanceSummary.presentCount || 0) / attendanceSummary.totalEmployees) * 100) : 0;
  const workingPercent = attendanceSummary?.totalEmployees ? Math.round(((attendanceSummary.workingCount || 0) / attendanceSummary.totalEmployees) * 100) : 0;
  const checkedOutPercent = attendanceSummary?.totalEmployees ? Math.round(((attendanceSummary.checkedOutCount || 0) / attendanceSummary.totalEmployees) * 100) : 0;
  const taskPercent = stats?.totalTasks ? Math.round(((stats.completedTasks || 0) / stats.totalTasks) * 100) : 0;

  const pendingLeavesCount = stats?.pendingRequests?.leaves || 0;
  const pendingExpensesCount = stats?.pendingRequests?.expenses || 0;
  const pendingAttendanceCount = stats?.pendingRequests?.attendance || 0;
  const pendingNpcCount = stats?.pendingRequests?.npc || 0;
  const openComplaintsCount = Math.max(stats?.pendingRequests?.complaints || 0, complaintSummary?.openCount || 0);
  const totalPendingActionItems = pendingLeavesCount + pendingExpensesCount + pendingAttendanceCount + pendingNpcCount + openComplaintsCount;

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
            Overview
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Workforce attendance, task progress, and pending approvals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/admin/requests"
            className="inline-flex items-center gap-2 h-9 px-3 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-lg border border-slate-200 transition-colors"
            title="Review pending employee requests & claims"
          >
            <Bell className="w-3.5 h-3.5 text-slate-500" />
            <span>Requests</span>
            {totalPendingActionItems > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-red-50 text-[#DC2C2B] text-[11px] font-semibold tabular-nums">
                {totalPendingActionItems}
              </span>
            )}
          </Link>

          <Link
            to="/admin/requests?tab=complaints"
            className="inline-flex items-center gap-2 h-9 px-3 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-lg border border-slate-200 transition-colors"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-slate-500" />
            <span>Grievances</span>
            {openComplaintsCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-red-50 text-[#DC2C2B] text-[11px] font-semibold tabular-nums">
                {openComplaintsCount}
              </span>
            )}
          </Link>

          <Link
            to="/admin/attendance"
            className="inline-flex items-center gap-1.5 h-9 px-3 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-lg border border-slate-200 transition-colors"
          >
            <Calendar className="w-3.5 h-3.5 text-slate-500" />
            <span>Attendance</span>
          </Link>

          <Link
            to="/admin/employees?add=true"
            className="inline-flex items-center gap-1.5 h-9 px-3 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-lg border border-slate-200 transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-slate-500" />
            <span>Add Employee</span>
          </Link>

          <Link
            to="/admin/tasks?add=true"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-[#DC2C2B] hover:bg-[#B91C1C] text-white text-xs font-medium rounded-lg transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Task</span>
          </Link>
        </div>
      </div>

      {/* Pending Approvals — Clean, Easy-to-Click Quick Links */}
      {totalPendingActionItems > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-sm font-semibold text-slate-900 mr-1">
              Pending Approvals ({totalPendingActionItems})
            </span>

            {pendingLeavesCount > 0 && (
              <Link
                to="/admin/requests?tab=leaves"
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-red-50 border border-slate-200 hover:border-red-300 text-xs font-medium text-slate-800 transition-colors"
              >
                <span>Leave Requests</span>
                <span className="px-1.5 py-0.5 rounded bg-[#DC2C2B] text-white text-[11px] font-semibold tabular-nums">
                  {pendingLeavesCount}
                </span>
              </Link>
            )}

            {pendingExpensesCount > 0 && (
              <Link
                to="/admin/requests?tab=expenses"
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-red-50 border border-slate-200 hover:border-red-300 text-xs font-medium text-slate-800 transition-colors"
              >
                <span>Expense Claims</span>
                <span className="px-1.5 py-0.5 rounded bg-[#DC2C2B] text-white text-[11px] font-semibold tabular-nums">
                  {pendingExpensesCount}
                </span>
              </Link>
            )}

            {pendingAttendanceCount > 0 && (
              <Link
                to="/admin/requests?tab=attendance"
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-red-50 border border-slate-200 hover:border-red-300 text-xs font-medium text-slate-800 transition-colors"
              >
                <span>Forgot Attendance</span>
                <span className="px-1.5 py-0.5 rounded bg-[#DC2C2B] text-white text-[11px] font-semibold tabular-nums">
                  {pendingAttendanceCount}
                </span>
              </Link>
            )}

            {openComplaintsCount > 0 && (
              <Link
                to="/admin/requests?tab=complaints"
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-red-50 border border-slate-200 hover:border-red-300 text-xs font-medium text-slate-800 transition-colors"
              >
                <span>Grievances</span>
                <span className="px-1.5 py-0.5 rounded bg-[#DC2C2B] text-white text-[11px] font-semibold tabular-nums">
                  {openComplaintsCount}
                </span>
              </Link>
            )}

            {pendingNpcCount > 0 && (
              <Link
                to="/admin/requests?tab=npc"
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-red-50 border border-slate-200 hover:border-red-300 text-xs font-medium text-slate-800 transition-colors"
              >
                <span>NPC Docs</span>
                <span className="px-1.5 py-0.5 rounded bg-[#DC2C2B] text-white text-[11px] font-semibold tabular-nums">
                  {pendingNpcCount}
                </span>
              </Link>
            )}
          </div>

          <Link
            to="/admin/requests"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#DC2C2B] hover:text-[#B91C1C] shrink-0"
          >
            <span>Open Requests</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      {/* Top Row: Attendance & Workforce KPI Summary Cards */}
      {/* Top Row: Attendance & Workforce KPI Summary Cards (Reduced by 10%) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3.5">
        {/* Present Today */}
        <div className="bg-white rounded-xl p-3.5 sm:p-4 border-2 border-slate-300 hover:border-[#DC2C2B] hover:shadow-md hover:shadow-[#DC2C2B]/10 transition-all duration-200 group flex flex-col justify-between cursor-pointer">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold text-slate-900 uppercase tracking-wider group-hover:text-[#DC2C2B] transition-colors">Present Today</span>
            <div className="w-9 h-9 rounded-lg bg-[#DC2C2B] text-white flex items-center justify-center shadow-md shadow-[#DC2C2B]/30 shrink-0 group-hover:scale-105 transition-transform">
              <UserCheck className="w-4.5 h-4.5 text-white" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-xl sm:text-2xl font-black text-slate-950 tabular-nums tracking-tight">
              {attendanceSummary?.presentCount || 0}
              <span className="text-xs font-bold text-slate-700 ml-1">/ {attendanceSummary?.totalEmployees || stats?.activeEmployees || 0}</span>
            </div>
            <p className="text-[11px] font-semibold text-[#DC2C2B] mt-0.5 truncate">{presentPercent}% checked in today</p>
          </div>
        </div>

        {/* Currently Working */}
        <div className="bg-white rounded-xl p-3.5 sm:p-4 border-2 border-slate-300 hover:border-slate-900 hover:shadow-md transition-all duration-200 group flex flex-col justify-between cursor-pointer">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold text-slate-900 uppercase tracking-wider">Currently Working</span>
            <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-sm shrink-0 group-hover:scale-105 transition-transform">
              <Clock className="w-4.5 h-4.5" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-xl sm:text-2xl font-black text-slate-950 tabular-nums tracking-tight">
              {attendanceSummary?.workingCount || 0}
            </div>
            <p className="text-[11px] font-semibold text-slate-700 mt-0.5 truncate">Active on duty shift</p>
          </div>
        </div>

        {/* Checked Out */}
        <div className="bg-white rounded-xl p-3.5 sm:p-4 border-2 border-slate-300 hover:border-slate-900 hover:shadow-md transition-all duration-200 group flex flex-col justify-between cursor-pointer">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold text-slate-900 uppercase tracking-wider">Checked Out</span>
            <div className="w-9 h-9 rounded-lg bg-amber-600 text-white flex items-center justify-center shadow-sm shrink-0 group-hover:scale-105 transition-transform">
              <CheckCircle2 className="w-4.5 h-4.5" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-xl sm:text-2xl font-black text-slate-950 tabular-nums tracking-tight">
              {attendanceSummary?.checkedOutCount || 0}
            </div>
            <p className="text-[11px] font-semibold text-slate-700 mt-0.5 truncate">Shift completed today</p>
          </div>
        </div>

        {/* Tasks Done */}
        <div className="bg-white rounded-xl p-3.5 sm:p-4 border-2 border-slate-300 hover:border-slate-900 hover:shadow-md transition-all duration-200 group flex flex-col justify-between cursor-pointer">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold text-slate-900 uppercase tracking-wider">Tasks Done</span>
            <div className="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center shadow-sm shrink-0 group-hover:scale-105 transition-transform">
              <CheckSquare className="w-4.5 h-4.5 text-amber-400" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-xl sm:text-2xl font-black text-slate-950 tabular-nums tracking-tight">
              {stats?.completedTasks || 0}
              <span className="text-xs font-bold text-slate-700 ml-1">/ {stats?.totalTasks || 0}</span>
            </div>
            <p className="text-[11px] font-semibold text-slate-700 mt-0.5 truncate">{taskPercent}% completed tasks</p>
          </div>
        </div>

        {/* Workplace Grievances & Pending Requests KPI */}
        <Link 
          to="/admin/requests"
          className={`bg-white rounded-xl p-3.5 sm:p-4 border-2 transition-all duration-200 group flex flex-col justify-between cursor-pointer ${
            totalPendingActionItems > 0 
              ? 'border-red-400 hover:border-red-600 shadow-md shadow-red-500/10' 
              : 'border-slate-300 hover:border-slate-900 hover:shadow-md'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold text-slate-900 uppercase tracking-wider group-hover:text-[#DC2C2B] transition-colors">
              Requests & Claims
            </span>
            <div className={`w-9 h-9 rounded-lg flex items-center justify-center shadow-sm shrink-0 group-hover:scale-105 transition-transform ${
              totalPendingActionItems > 0 ? 'bg-[#DC2C2B] text-white' : 'bg-slate-900 text-white'
            }`}>
              {totalPendingActionItems > 0 ? (
                <Bell className="w-4.5 h-4.5 text-white" />
              ) : (
                <ShieldAlert className="w-4.5 h-4.5 text-white" />
              )}
            </div>
          </div>
          <div className="mt-2">
            <div className="text-xl sm:text-2xl font-black text-slate-950 tabular-nums tracking-tight">
              {totalPendingActionItems}
              <span className="text-xs font-bold text-slate-700 ml-1">pending</span>
            </div>
            <p className={`text-[11px] font-semibold mt-0.5 truncate ${
              totalPendingActionItems > 0 ? 'text-[#DC2C2B] font-bold' : 'text-slate-700'
            }`}>
              {totalPendingActionItems > 0 
                ? `${openComplaintsCount} grievances, ${totalPendingActionItems - openComplaintsCount} claims` 
                : 'All Resolved & Clean'}
            </p>
          </div>
        </Link>
      </div>

      {/* Main Live Today's Attendance Table Card */}
      <div className="bg-white border-2 border-slate-300 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b-2 border-slate-200">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-[#DC2C2B] text-white rounded-xl shadow-md shadow-[#DC2C2B]/25">
              <UserCheck className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-slate-950 tracking-tight">Today's Live Attendance</h2>
              <p className="text-xs text-slate-800 font-bold mt-0.5">{todayFormatted} — Real-time workforce check-ins</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-bold border border-slate-300">
              <button
                onClick={() => setAttendanceFilter('All')}
                className={`px-3 py-1.5 rounded-lg transition-all ${attendanceFilter === 'All' ? 'bg-[#DC2C2B] text-white font-black shadow-sm shadow-[#DC2C2B]/20' : 'text-slate-800 hover:text-slate-950'}`}
              >
                All ({attendanceRecords.length})
              </button>
              <button
                onClick={() => setAttendanceFilter('Present')}
                className={`px-3 py-1.5 rounded-lg transition-all ${attendanceFilter === 'Present' ? 'bg-[#DC2C2B] text-white font-black shadow-sm shadow-[#DC2C2B]/20' : 'text-slate-800 hover:text-slate-950'}`}
              >
                Working ({attendanceSummary?.workingCount || 0})
              </button>
              <button
                onClick={() => setAttendanceFilter('Checked Out')}
                className={`px-3 py-1.5 rounded-lg transition-all ${attendanceFilter === 'Checked Out' ? 'bg-[#DC2C2B] text-white font-black shadow-sm shadow-[#DC2C2B]/20' : 'text-slate-800 hover:text-slate-950'}`}
              >
                Checked Out ({attendanceSummary?.checkedOutCount || 0})
              </button>
            </div>

            <Link
              to="/admin/attendance?view=calendar"
              className="text-xs font-black text-[#DC2C2B] hover:text-[#B91C1C] transition-colors flex items-center gap-1 pl-2 border-l-2 border-slate-300"
            >
              <Calendar className="w-3.5 h-3.5 text-[#DC2C2B]" />
              Calendar View
            </Link>
            <Link
              to="/admin/attendance?view=table"
              className="text-xs font-black text-slate-700 hover:text-slate-950 transition-colors flex items-center gap-1 pl-2 border-l-2 border-slate-300"
            >
              Full Log <ArrowRight className="w-3.5 h-3.5 text-[#DC2C2B]" />
            </Link>
          </div>
        </div>

        {/* Live Attendance View */}
        {filteredAttendance.length === 0 ? (
          <div className="text-center py-12 space-y-2 bg-slate-100/70 rounded-2xl border-2 border-dashed border-slate-300">
            <UserCheck className="w-10 h-10 text-slate-400 mx-auto" />
            <h3 className="text-sm font-black text-slate-950">No attendance check-ins recorded for today yet</h3>
            <p className="text-xs font-bold text-slate-800">Employees will appear here automatically when they check in with Jio Tag photo verification.</p>
          </div>
        ) : (
          <div>
            {/* Mobile Card List View for Today's Attendance */}
            <div className="block lg:hidden space-y-3">
              {filteredAttendance.map((record) => {
                const empName = record.employee?.name || 'Employee';
                const empId = record.employeeId || 'EMP';
                const dept = record.department || record.employee?.department || 'Staff';
                const checkInTime = record.checkIn ? new Date(record.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }) : '--';
                const checkOutTime = record.checkOut ? new Date(record.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }) : '--';

                return (
                  <div key={record._id} className="bg-white rounded-2xl p-4 border-2 border-slate-300 shadow-sm space-y-3">
                    {/* Header: Employee Info + Status Badge */}
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-slate-950 text-white font-black text-sm flex items-center justify-center shrink-0 shadow-xs">
                          {empName.charAt(0)}
                        </div>
                        <div>
                          <span className="font-black text-slate-950 text-sm block leading-snug">{empName}</span>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="text-xs font-mono font-bold text-slate-800">{empId}</span>
                            <span className="text-slate-400">•</span>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-200 text-slate-950 border border-slate-300">
                              <Building2 className="w-3 h-3 text-slate-700" />
                              {dept}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div>
                        {record.status === 'Present' ? (
                          <span className="badge-success text-xs">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse"></span>
                            Present
                          </span>
                        ) : (
                          <span className="badge-neutral text-xs">
                            Checked Out
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Middle: Check In / Check Out Grid */}
                    <div className="grid grid-cols-2 gap-2 bg-slate-100 p-3 rounded-xl border border-slate-300 text-xs">
                      <div>
                        <span className="text-[10px] font-black text-slate-700 uppercase tracking-wider block">Check In</span>
                        <span className="font-black text-emerald-800 tabular-nums text-sm">{checkInTime}</span>
                      </div>
                      <div>
                        <span className="text-[10px] font-black text-slate-700 uppercase tracking-wider block">Check Out</span>
                        <span className="font-black text-slate-950 tabular-nums text-sm">
                          {record.checkOut ? checkOutTime : <span className="text-emerald-700 font-black">Active Now</span>}
                        </span>
                      </div>
                    </div>

                    {/* Bottom: Jio Tag Address */}
                    {record.location?.address && (
                      <div className="flex items-start gap-2 text-xs text-slate-900 bg-slate-100 p-2.5 rounded-xl border border-slate-300 font-bold">
                        <MapPin className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <span className="leading-relaxed">{record.location.address}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Premium Enterprise Desktop Table View — Clean Borderless SaaS Design */}
            <div className="hidden lg:block overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-black uppercase text-slate-700 tracking-wider">
                    <th className="py-3 px-4">Employee</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Check In</th>
                    <th className="py-3 px-4">Location (Jio Tag Address)</th>
                    <th className="py-3 px-4">Check Out</th>
                    <th className="py-3 px-4">Working Hours</th>
                    <th className="py-3 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {filteredAttendance.map((record) => {
                    const empName = record.employee?.name || 'Employee';
                    const empId = record.employeeId || 'EMP';
                    const dept = record.department || record.employee?.department || 'Staff';
                    const checkInTime = record.checkIn ? new Date(record.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }) : '--';
                    const checkOutTime = record.checkOut ? new Date(record.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }) : '--';

                    return (
                      <tr key={record._id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-slate-900 text-white font-black text-xs flex items-center justify-center shrink-0 shadow-xs">
                              {empName.charAt(0)}
                            </div>
                            <div>
                              <span className="font-extrabold text-slate-900 text-sm block leading-tight">{empName}</span>
                              <span className="font-mono text-xs font-semibold text-slate-500 mt-0.5 block">{empId}</span>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                            <Building2 className="w-3.5 h-3.5 text-slate-500" />
                            {dept}
                          </span>
                        </td>

                        <td className="py-3.5 px-4">
                          <span className="font-mono text-xs font-bold text-emerald-700">
                            {checkInTime}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 max-w-xs">
                          {record.location?.address ? (
                            <div className="flex items-center gap-1.5 text-slate-800 text-xs font-medium truncate">
                              <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                              <span className="truncate">{record.location.address}</span>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400 italic">Location not tagged</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 font-mono text-xs font-bold text-slate-800">
                          {record.checkOut ? (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span>{checkOutTime}</span>
                              {(record.isAutoCheckOut || record.checkOutLocation?.address?.includes('Auto Checked Out')) && (
                                <span className="text-[9px] font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded border border-amber-300">
                                  Auto (8 PM)
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-emerald-600 font-bold text-xs">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                              Active Now
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 font-mono text-xs font-bold text-slate-800">
                          {record.workingHours || '--'}
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          {record.status === 'Present' ? (
                            <span className="badge-success text-xs">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                              Present
                            </span>
                          ) : (
                            <span className="badge-neutral text-xs">
                              Checked Out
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

      {/* Workplace Complaints & Grievances Section */}
      <div id="complaints-hub" className="bg-white border-2 border-slate-300 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b-2 border-slate-200">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-[#DC2C2B] text-white rounded-xl shadow-md shadow-[#DC2C2B]/25">
              <ShieldAlert className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-slate-950 tracking-tight">
                  Workplace Complaints & Grievances
                </h2>
                {complaintSummary?.openCount > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-300 animate-pulse">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-600"></span>
                    {complaintSummary.openCount} Action Required
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-800 font-bold mt-0.5">
                Real-time employee grievances, confidential reports, and workplace support tickets.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-bold border border-slate-300">
              <button
                onClick={() => setComplaintFilter('All')}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  complaintFilter === 'All'
                    ? 'bg-[#DC2C2B] text-white font-black shadow-sm shadow-[#DC2C2B]/20'
                    : 'text-slate-800 hover:text-slate-950'
                }`}
              >
                All ({complaints.length})
              </button>
              <button
                onClick={() => setComplaintFilter('Open')}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  complaintFilter === 'Open'
                    ? 'bg-[#DC2C2B] text-white font-black shadow-sm shadow-[#DC2C2B]/20'
                    : 'text-slate-800 hover:text-slate-950'
                }`}
              >
                Open ({complaintSummary?.openCount || 0})
              </button>
              <button
                onClick={() => setComplaintFilter('Under Investigation')}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  complaintFilter === 'Under Investigation'
                    ? 'bg-[#DC2C2B] text-white font-black shadow-sm shadow-[#DC2C2B]/20'
                    : 'text-slate-800 hover:text-slate-950'
                }`}
              >
                Investigating ({complaintSummary?.investigatingCount || 0})
              </button>
              <button
                onClick={() => setComplaintFilter('Resolved')}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  complaintFilter === 'Resolved'
                    ? 'bg-[#DC2C2B] text-white font-black shadow-sm shadow-[#DC2C2B]/20'
                    : 'text-slate-800 hover:text-slate-950'
                }`}
              >
                Resolved ({complaintSummary?.resolvedCount || 0})
              </button>
            </div>

            <Link
              to="/admin/requests?tab=complaints"
              className="text-xs font-black text-[#DC2C2B] hover:text-[#B91C1C] transition-colors flex items-center gap-1 pl-2 border-l-2 border-slate-300"
            >
              Full Hub <ArrowRight className="w-3.5 h-3.5 text-[#DC2C2B]" />
            </Link>
          </div>
        </div>

        {/* Complaints List View */}
        {filteredComplaints.length === 0 ? (
          <div className="text-center py-10 space-y-2 bg-slate-50/80 rounded-2xl border-2 border-dashed border-slate-300">
            <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto border border-emerald-200">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-black text-slate-950">No Complaints Recorded</h3>
            <p className="text-xs font-bold text-slate-700 max-w-md mx-auto">
              {complaintFilter === 'All'
                ? 'All employee grievance tickets are clear and settled. When an employee files a complaint, it will appear here immediately.'
                : `No complaints found with status "${complaintFilter}".`}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Mobile Complaint Cards */}
            <div className="block lg:hidden space-y-3">
              {filteredComplaints.map((c) => {
                const isAnon = c.isAnonymous;
                const empName = isAnon ? 'Anonymous Employee' : (c.employee?.name || 'Employee');
                const empId = isAnon ? 'CONFIDENTIAL' : (c.employee?.employeeId || 'EMP');
                const dept = isAnon ? 'Protected' : (c.employee?.department || 'Staff');
                const dateStr = new Date(c.createdAt).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric'
                });

                return (
                  <div key={c._id} className="bg-white rounded-2xl p-4 border-2 border-slate-300 shadow-sm space-y-3">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
                      <div className="flex items-center gap-2.5">
                        <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-xs font-black ${
                          isAnon ? 'bg-slate-800 text-amber-300' : 'bg-slate-900 text-white'
                        }`}>
                          {isAnon ? <Lock className="w-4 h-4" /> : empName.charAt(0)}
                        </div>
                        <div>
                          <span className="font-black text-slate-950 text-xs block leading-tight">{empName}</span>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="text-[11px] font-mono font-bold text-slate-600">{c.ticketId}</span>
                            <span className="text-slate-300">•</span>
                            <span className="text-[11px] font-bold text-slate-600">{dept}</span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider block ${
                          c.status === 'Open' ? 'bg-rose-100 text-rose-800 border border-rose-300' :
                          c.status === 'Under Investigation' ? 'bg-blue-100 text-blue-800 border border-blue-300' :
                          'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        }`}>
                          {c.status}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                          {c.category}
                        </span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-black ${
                          c.priority === 'Urgent' ? 'bg-rose-600 text-white animate-pulse' :
                          c.priority === 'High' ? 'bg-orange-100 text-orange-800' :
                          c.priority === 'Medium' ? 'bg-amber-100 text-amber-800' :
                          'bg-slate-100 text-slate-700'
                        }`}>
                          {c.priority} Priority
                        </span>
                      </div>
                      <h4 className="text-sm font-black text-slate-950 leading-snug">{c.title}</h4>
                      <p className="text-xs text-slate-700 font-medium line-clamp-2">{c.description}</p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                      <span className="text-[11px] font-bold text-slate-500">{dateStr}</span>
                      <button
                        onClick={() => {
                          setSelectedComplaint(c);
                          setNewComplaintStatus(c.status === 'Open' ? 'Under Investigation' : c.status);
                          setActionRemarks(c.adminResponse || '');
                        }}
                        className="px-3 py-1.5 bg-[#DC2C2B] hover:bg-[#B91C1C] text-white font-black text-xs rounded-xl shadow-xs transition-transform active:scale-95 inline-flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Quick Resolve</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table View */}
            <div className="hidden lg:block overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-black uppercase text-slate-700 tracking-wider">
                    <th className="py-3 px-4">Ticket & Employee</th>
                    <th className="py-3 px-4">Category & Priority</th>
                    <th className="py-3 px-4">Subject & Description</th>
                    <th className="py-3 px-4">Submitted</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Quick Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {filteredComplaints.map((c) => {
                    const isAnon = c.isAnonymous;
                    const empName = isAnon ? 'Anonymous Employee' : (c.employee?.name || 'Employee');
                    const empId = isAnon ? 'PROTECTED' : (c.employee?.employeeId || 'EMP');
                    const dept = isAnon ? 'Confidential' : (c.employee?.department || 'Staff');
                    const dateStr = new Date(c.createdAt).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric'
                    });
                    const timeStr = new Date(c.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit'
                    });

                    return (
                      <tr key={c._id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-xs font-black shadow-xs ${
                              isAnon ? 'bg-slate-800 text-amber-300' : 'bg-slate-900 text-white'
                            }`}>
                              {isAnon ? <Lock className="w-4 h-4" /> : empName.charAt(0)}
                            </div>
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-extrabold text-slate-900 text-sm block leading-tight">{empName}</span>
                                {isAnon && (
                                  <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-amber-100 text-amber-800 border border-amber-300">
                                    Confidential
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1 text-xs text-slate-500 font-mono mt-0.5">
                                <span className="font-bold text-slate-800">{c.ticketId}</span>
                                <span>•</span>
                                <span>{dept}</span>
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-slate-100 text-slate-800 border border-slate-200">
                              {c.category}
                            </span>
                            <div>
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                                c.priority === 'Urgent' ? 'bg-rose-600 text-white animate-pulse' :
                                c.priority === 'High' ? 'bg-orange-100 text-orange-900 border border-orange-300' :
                                c.priority === 'Medium' ? 'bg-amber-100 text-amber-900 border border-amber-300' :
                                'bg-slate-100 text-slate-800 border border-slate-200'
                              }`}>
                                {c.priority}
                              </span>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 max-w-sm">
                          <span className="font-extrabold text-slate-900 text-xs block leading-snug truncate">{c.title}</span>
                          <p className="text-xs text-slate-600 line-clamp-1 mt-0.5">{c.description}</p>
                          {c.attachmentUrl && (
                            <button
                              type="button"
                              onClick={() => setPreviewMedia(c.attachmentUrl)}
                              className="mt-1 text-[11px] font-bold text-[#DC2C2B] hover:underline inline-flex items-center gap-1"
                            >
                              <Paperclip className="w-3 h-3" />
                              <span>View Attached Evidence</span>
                            </button>
                          )}
                        </td>

                        <td className="py-3.5 px-4">
                          <span className="font-mono text-xs font-bold text-slate-900 block">{dateStr}</span>
                          <span className="font-mono text-[11px] text-slate-500">{timeStr}</span>
                        </td>

                        <td className="py-3.5 px-4">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black ${
                            c.status === 'Open' ? 'bg-rose-100 text-rose-800 border border-rose-300' :
                            c.status === 'Under Investigation' ? 'bg-blue-100 text-blue-800 border border-blue-300' :
                            'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          }`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${
                              c.status === 'Open' ? 'bg-rose-600 animate-pulse' :
                              c.status === 'Under Investigation' ? 'bg-blue-600 animate-pulse' :
                              'bg-emerald-600'
                            }`}></span>
                            {c.status}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <button
                            onClick={() => {
                              setSelectedComplaint(c);
                              setNewComplaintStatus(c.status === 'Open' ? 'Under Investigation' : c.status);
                              setActionRemarks(c.adminResponse || '');
                            }}
                            className="px-3.5 py-1.5 bg-[#DC2C2B] hover:bg-[#B91C1C] text-white font-black text-xs rounded-xl shadow-xs transition-all hover:scale-105 active:scale-95 inline-flex items-center gap-1.5"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Quick Resolve</span>
                          </button>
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

      {/* Activity Logs Timeline */}
      <div className="card-saas p-5 space-y-4 border-2 border-slate-300">
        <div className="flex items-center justify-between pb-3 border-b-2 border-slate-200">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-[#DC2C2B] text-white rounded-lg shadow-sm shadow-[#DC2C2B]/20">
              <Activity className="w-4 h-4 text-white" />
            </div>
            <h3 className="font-black text-sm text-slate-950 uppercase tracking-wider">Recent Activity Logs</h3>
          </div>
          <Link to="/admin/logs" className="text-xs text-[#DC2C2B] hover:text-[#B91C1C] font-black flex items-center gap-1 transition-colors">
            Full Audit <ArrowUpRight className="w-3.5 h-3.5 text-[#DC2C2B]" />
          </Link>
        </div>

        {activities.length === 0 ? (
          <p className="text-sm font-bold text-slate-700 text-center py-6">No recent activity logs recorded.</p>
        ) : (
          <div className="divide-y divide-slate-200">
            {activities.map((log) => (
              <div key={log._id} className="py-3 first:pt-0 last:pb-0 flex items-start gap-3 hover:bg-slate-100/60 p-2 rounded-xl transition-colors">
                <div className="p-2 bg-slate-950 text-white rounded-lg shrink-0 mt-0.5 shadow-xs">
                  <History className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-black text-slate-950 truncate">{log.action}</p>
                    <span className="text-xs text-slate-800 font-mono font-bold shrink-0">
                      {new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <p className="text-xs text-slate-800 font-bold mt-1 leading-relaxed">{log.description}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Quick Complaint Resolution Modal */}
      {selectedComplaint && createPortal(
        <div 
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setSelectedComplaint(null)}
        >
          <div 
            className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 relative shadow-xl my-auto animate-fade-in flex flex-col max-h-[90vh]"
            onClick={e => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 shrink-0 mb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-slate-700" />
                  Review Grievance Ticket
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 font-mono">
                  Ticket #{selectedComplaint.ticketId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedComplaint(null)}
                className="p-2 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg border border-slate-200/80 transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Modal Body */}
            <div className="overflow-y-auto pr-1 space-y-4 flex-1">
              {/* Complainant & Details Box */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">Filed By</span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    selectedComplaint.priority === 'Urgent' ? 'bg-rose-600 text-white' :
                    selectedComplaint.priority === 'High' ? 'bg-orange-100 text-orange-900 border border-orange-300' :
                    'bg-slate-200 text-slate-900'
                  }`}>
                    {selectedComplaint.priority} Priority
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {selectedComplaint.isAnonymous ? (
                    <div className="flex items-center gap-2 text-amber-800 font-bold">
                      <Lock className="w-4 h-4 text-amber-700" />
                      <span>Confidential Anonymous Employee (Anti-Retaliation Policy)</span>
                    </div>
                  ) : (
                    <div>
                      <span className="font-bold text-slate-900 text-sm">{selectedComplaint.employee?.name}</span>
                      <span className="text-slate-500 font-mono ml-2">({selectedComplaint.employee?.employeeId})</span>
                      <span className="text-slate-400 mx-1.5">•</span>
                      <span className="font-medium text-slate-700">{selectedComplaint.employee?.department}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Subject & Description */}
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">Subject & Category</span>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-800">
                    {selectedComplaint.category}
                  </span>
                </div>
                <h4 className="text-sm font-bold text-slate-900 leading-snug">{selectedComplaint.title}</h4>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-slate-800 font-medium leading-relaxed max-h-40 overflow-y-auto whitespace-pre-wrap">
                  {selectedComplaint.description}
                </div>

                {selectedComplaint.attachmentUrl && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setPreviewMedia(selectedComplaint.attachmentUrl)}
                      className="text-xs font-bold text-[#DC2C2B] hover:underline flex items-center gap-1.5"
                    >
                      <Paperclip className="w-3.5 h-3.5" />
                      <span>View Attached Evidence / Document</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Change Status Dropdown */}
              <div className="space-y-1 text-xs">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Update Status
                </label>
                <select
                  value={newComplaintStatus}
                  onChange={(e) => setNewComplaintStatus(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20"
                >
                  <option value="Open">Open (Pending)</option>
                  <option value="Under Investigation">Under Investigation (Active HR Review)</option>
                  <option value="Resolved">Resolved (Addressed & Completed)</option>
                  <option value="Closed">Closed (Archived)</option>
                </select>
              </div>

              {/* Official HR Resolution Response */}
              <div className="space-y-1 text-xs">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Official HR Resolution / Instructions
                </label>
                <textarea
                  rows="3"
                  value={actionRemarks}
                  onChange={(e) => setActionRemarks(e.target.value)}
                  placeholder="Enter response, corrective steps taken, or message to the employee..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20"
                />
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-between pt-4 border-t border-slate-100 shrink-0 mt-4">
              <Link
                to="/admin/requests?tab=complaints"
                className="text-xs font-bold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1"
              >
                <span>Full Console</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedComplaint(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => handleResolveComplaint(selectedComplaint._id)}
                  className="px-5 py-2 bg-[#DC2C2B] hover:bg-[#B91C1C] text-white font-bold text-xs rounded-xl shadow-xs transition-all disabled:opacity-50"
                >
                  {actionLoading ? 'Saving...' : 'Save Status & Reply'}
                </button>
              </div>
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
              <h4 className="text-sm font-bold text-slate-900">Evidence Attachment</h4>
              <button
                onClick={() => setPreviewMedia(null)}
                className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg border border-slate-200/80 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img 
              src={previewMedia} 
              alt="Evidence Attachment" 
              className="w-full h-auto max-h-[75vh] object-contain rounded-xl"
            />
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default AdminDashboard;
