import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import API, { clearApiCache } from '../services/api';
import LogoSpinner from '../components/LogoSpinner';
import { exportToExcel } from '../utils/excelExport';
import useDepartments from '../hooks/useDepartments';
import AdminAttendanceCalendar from '../components/AdminAttendanceCalendar';
import HolidayManagementModal from '../components/HolidayManagementModal';
import Esp32KioskModal from '../components/Esp32KioskModal';
import { 
  Users, 
  UserCheck, 
  UserX, 
  Clock, 
  LogOut, 
  Search, 
  Calendar, 
  Eye, 
  X, 
  RefreshCw, 
  FileImage,
  MapPin,
  ExternalLink,
  Building2,
  Download,
  CalendarRange,
  RotateCcw,
  Sparkles,
  FileSpreadsheet,
  ChevronLeft,
  ChevronRight,
  Palmtree,
  PartyPopper,
  Cpu,
  MonitorPlay,
  AlertCircle,
  CheckCircle2,
  XCircle
} from 'lucide-react';

const AttendanceManagement = () => {
  const formatLocalDate = (d) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const getTodayStr = () => formatLocalDate(new Date());

  const getMonthDateRange = (year, month) => {
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    return {
      from: formatLocalDate(firstDay),
      to: formatLocalDate(lastDay)
    };
  };

  const now = new Date();
  const [currentYear, setCurrentYear] = useState(now.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(now.getMonth());

  // Default view is 'table' (Audit Table), with 'calendar' available as an option!
  const searchParams = new URLSearchParams(window.location.search);
  const initialView = searchParams.get('view') === 'calendar' ? 'calendar' : 'table';
  const [viewMode, setViewMode] = useState(initialView); // 'table' (default) or 'calendar'

  const initialRange = initialView === 'calendar'
    ? getMonthDateRange(now.getFullYear(), now.getMonth())
    : { from: getTodayStr(), to: getTodayStr() };

  const [summary, setSummary] = useState({
    totalEmployees: 0,
    presentCount: 0,
    uniqueEmployeesPresent: 0,
    absentCount: 0,
    workingCount: 0,
    checkedOutCount: 0,
    filterDate: initialRange.from,
    startDate: initialRange.from,
    endDate: initialRange.to,
    isSingleDay: initialView !== 'calendar'
  });

  const [records, setRecords] = useState([]);
  const [leavesList, setLeavesList] = useState([]);
  const [pendingRequests, setPendingRequests] = useState([]);
  const [reviewingReqId, setReviewingReqId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isWakingUp, setIsWakingUp] = useState(false);

  // Date Range Filters
  const [fromDate, setFromDate] = useState(initialRange.from);
  const [toDate, setToDate] = useState(initialRange.to);
  const [activePreset, setActivePreset] = useState(initialView === 'calendar' ? 'thisMonth' : 'today');

  // Other Filters
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [employeesList, setEmployeesList] = useState([]);
  const [selectedEmployee, setSelectedEmployee] = useState('All');
  const [employeeSearchQuery, setEmployeeSearchQuery] = useState('');

  // Holiday Management Modal
  const [isHolidayModalOpen, setIsHolidayModalOpen] = useState(false);
  const [holidayModalDate, setHolidayModalDate] = useState(null);
  const [isKioskConfigOpen, setIsKioskConfigOpen] = useState(false);
  const [holidaysList, setHolidaysList] = useState([]);

  // Secure Photo Viewer Modal
  const [viewPhotoUrl, setViewPhotoUrl] = useState(null);
  const [photoModalTitle, setPhotoModalTitle] = useState('');
  const [photoLoading, setPhotoLoading] = useState(true);

  const { departmentNames: dynamicDeptNames } = useDepartments();
  const departments = dynamicDeptNames.length > 0 ? dynamicDeptNames : ['COI (Center Of Information)', 'Sales And Marketing', 'Software Development'];

  // Load all employees for selectable dropdown
  useEffect(() => {
    const loadEmployees = async () => {
      try {
        const { data } = await API.get('/employees/all');
        if (Array.isArray(data)) {
          // Exclude executive management (Sankarganesh Rathinavel - TSMG001) from attendance tracking
          const attendanceEmployees = data.filter(emp => {
            const id = (emp.employeeId || '').toUpperCase().trim();
            const name = (emp.name || '').toLowerCase().trim();
            return id !== 'TSMG001' && !name.includes('sankarganesh');
          });
          const sorted = [...attendanceEmployees].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
          setEmployeesList(sorted);
        }
      } catch (err) {
        console.error('Failed to load employee list', err);
      }
    };
    loadEmployees();
  }, []);

  // Load all leaves for calendar leave indicators
  const loadLeaves = async () => {
    try {
      const { data } = await API.get('/leaves', { headers: { 'x-skip-cache': 'true' } });
      setLeavesList(data.leaves || []);
    } catch (err) {
      console.error('Failed to load leaves for admin attendance', err);
    }
  };

  const loadHolidays = async () => {
    try {
      const { data } = await API.get('/holidays', { headers: { 'x-skip-cache': 'true' } });
      if (Array.isArray(data)) {
        setHolidaysList(data);
      }
    } catch (err) {
      console.warn('Failed to load holidays for attendance:', err.message);
    }
  };

  const loadPendingRequests = async () => {
    try {
      const { data } = await API.get('/attendance/admin/regularization-requests?status=Pending', {
        headers: { 'x-skip-cache': 'true' }
      });
      setPendingRequests(Array.isArray(data?.requests) ? data.requests : []);
    } catch (err) {
      console.warn('Failed to load pending attendance requests:', err.message);
    }
  };

  const handleReviewRequest = async (reqObj, status) => {
    const id = reqObj?._id;
    if (!id) return;
    const empName = reqObj.employee?.name || reqObj.employeeId || 'Employee';
    const note = window.prompt(
      status === 'Approved'
        ? `Approve missed attendance request for ${empName} (${reqObj.date})?\nOptional admin remark:`
        : `Reject missed attendance request for ${empName} (${reqObj.date})?\nOptional reason:`,
      ''
    );
    if (note === null) return;
    try {
      setReviewingReqId(id);
      await API.put(`/attendance/admin/regularization-requests/${id}`, {
        status,
        adminNotes: note.trim()
      });
      clearApiCache();
      await Promise.all([loadPendingRequests(), fetchAdminAttendance(false)]);
    } catch (err) {
      alert(err.response?.data?.message || `Failed to ${status.toLowerCase()} request.`);
    } finally {
      setReviewingReqId(null);
    }
  };

  useEffect(() => {
    loadLeaves();
    loadHolidays();
    loadPendingRequests();
  }, []);

  const handleSwitchViewMode = (mode) => {
    setViewMode(mode);
    if (mode === 'calendar') {
      const { from, to } = getMonthDateRange(currentYear, currentMonth);
      setFromDate(from);
      setToDate(to);
      setActivePreset('custom');
    } else {
      const today = getTodayStr();
      setFromDate(today);
      setToDate(today);
      setActivePreset('today');
    }
  };

  const handleChangeCalendarMonth = (year, month) => {
    setCurrentYear(year);
    setCurrentMonth(month);
    const { from, to } = getMonthDateRange(year, month);
    setFromDate(from);
    setToDate(to);
    setActivePreset('custom');
  };

  // Filter employees options based on department filter and search query
  const filteredEmployeesForDropdown = employeesList.filter((emp) => {
    const id = (emp.employeeId || '').toUpperCase().trim();
    const name = (emp.name || '').toLowerCase().trim();
    if (id === 'TSMG001' || name.includes('sankarganesh')) return false;
    const matchesDept = departmentFilter === 'All' || (emp.department || '').toLowerCase() === departmentFilter.toLowerCase();
    const query = employeeSearchQuery.trim().toLowerCase();
    const matchesSearch = !query || 
      (emp.name || '').toLowerCase().includes(query) || 
      (emp.employeeId || '').toLowerCase().includes(query);
    return matchesDept && matchesSearch;
  });

  // Apply Quick Date Range Presets
  const applyDatePreset = (preset) => {
    setActivePreset(preset);
    const today = new Date();
    const todayStr = formatLocalDate(today);

    if (preset === 'today') {
      setFromDate(todayStr);
      setToDate(todayStr);
    } else if (preset === 'yesterday') {
      const yest = new Date(today);
      yest.setDate(yest.getDate() - 1);
      const yestStr = formatLocalDate(yest);
      setFromDate(yestStr);
      setToDate(yestStr);
    } else if (preset === '7days') {
      const past7 = new Date(today);
      past7.setDate(past7.getDate() - 6);
      setFromDate(formatLocalDate(past7));
      setToDate(todayStr);
    } else if (preset === 'thisMonth') {
      const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
      setFromDate(formatLocalDate(firstDay));
      setToDate(todayStr);
    } else if (preset === 'previousMonth') {
      const firstDay = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const lastDay = new Date(today.getFullYear(), today.getMonth(), 0);
      setFromDate(formatLocalDate(firstDay));
      setToDate(formatLocalDate(lastDay));
    } else if (preset === '30days') {
      const past30 = new Date(today);
      past30.setDate(past30.getDate() - 29);
      setFromDate(formatLocalDate(past30));
      setToDate(todayStr);
    }
  };

  const navigateMonth = (direction) => {
    setActivePreset('custom');
    const baseDate = fromDate ? new Date(fromDate + 'T00:00:00') : new Date();
    const targetYear = baseDate.getFullYear();
    const targetMonth = baseDate.getMonth() + direction;
    const firstDay = new Date(targetYear, targetMonth, 1);
    const lastDay = new Date(targetYear, targetMonth + 1, 0);
    setFromDate(formatLocalDate(firstDay));
    setToDate(formatLocalDate(lastDay));
  };

  const handleFromDateChange = (val) => {
    setFromDate(val);
    setActivePreset('custom');
    // If fromDate is set after current toDate, sync toDate
    if (toDate && val > toDate) {
      setToDate(val);
    }
  };

  const handleToDateChange = (val) => {
    setToDate(val);
    setActivePreset('custom');
    // If toDate is before current fromDate, sync fromDate
    if (fromDate && val < fromDate) {
      setFromDate(val);
    }
  };

  const resetAllFilters = () => {
    const todayStr = getTodayStr();
    setFromDate(todayStr);
    setToDate(todayStr);
    setActivePreset('today');
    setDepartmentFilter('All');
    setStatusFilter('All');
    setSelectedEmployee('All');
  };

  const fetchAdminAttendance = async (silent = false) => {
    let wakeTimer = null;
    try {
      if (!silent) setLoading(true);
      setError(null);
      setIsWakingUp(false);

      wakeTimer = setTimeout(() => {
        setIsWakingUp(true);
      }, 3500);

      const params = {
        date: fromDate || undefined,
        startDate: fromDate || undefined,
        endDate: toDate || undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        department: departmentFilter,
        status: statusFilter,
        employeeId: selectedEmployee !== 'All' ? selectedEmployee : undefined,
        search: selectedEmployee !== 'All' ? selectedEmployee : undefined
      };

      const { data } = await API.get('/attendance/admin', { params });
      setSummary(data.summary || {});
      if (Array.isArray(data.holidays)) {
        setHolidaysList(data.holidays);
      }
      const fetchedRecords = (data.records || []).filter(r => {
        const id = (r.employeeId || '').toUpperCase().trim();
        const name = (r.employee?.name || '').toLowerCase().trim();
        return id !== 'TSMG001' && !name.includes('sankarganesh');
      });
      // Sort: Latest date first; within the same date, whoever arrives first shows first (earliest check-in first)
      const sortedRecords = [...fetchedRecords].sort((a, b) => {
        const dateA = (a.date || '').split('T')[0];
        const dateB = (b.date || '').split('T')[0];
        if (dateA !== dateB) {
          return dateB.localeCompare(dateA); // Newer date first
        }
        const timeA = a.checkIn ? new Date(a.checkIn).getTime() : Infinity;
        const timeB = b.checkIn ? new Date(b.checkIn).getTime() : Infinity;
        if (timeA !== timeB) {
          return timeA - timeB; // Earliest arrival first (who comes first shows first)
        }
        const nameA = a.employee?.name || a.employeeId || '';
        const nameB = b.employee?.name || b.employeeId || '';
        return nameA.localeCompare(nameB);
      });
      setRecords(sortedRecords);
    } catch (err) {
      console.error('Failed to fetch admin attendance records', err);
      const isTimeout = err.code === 'ECONNABORTED' || err.message?.includes('timeout');
      const msg = isTimeout
        ? 'Backend cloud server took too long to respond (cold start). Please click Retry below.'
        : (err.response?.data?.message || 'Failed to load admin attendance data.');
      setError(msg);
    } finally {
      if (wakeTimer) clearTimeout(wakeTimer);
      setIsWakingUp(false);
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdminAttendance();
  }, [fromDate, toDate, departmentFilter, statusFilter, selectedEmployee]);

  const openPhotoModal = (attendance) => {
    setPhotoLoading(true);
    let token = '';
    try {
      const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
      token = userInfo.token || '';
    } catch (e) {}
    const title = `${attendance.employee?.name || attendance.employeeId} (${attendance.employeeId}) • ${attendance.date}`;
    setPhotoModalTitle(title);
    setViewPhotoUrl(`${API.defaults.baseURL || 'http://localhost:5000/api'}/attendance/photo/${attendance._id}?token=${token}&t=${Date.now()}`);
  };

  const formatTime = (dateStr) => {
    if (!dateStr) return '--';
    return new Date(dateStr).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  };

  const formatDateLabel = (dateString) => {
    if (!dateString) return '';
    try {
      const d = new Date(dateString + 'T00:00:00');
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    } catch (e) {
      return dateString;
    }
  };

  const handleExportAttendanceExcel = () => {
    if (!records || records.length === 0) {
      alert('No attendance records available to export for the selected date range and filters.');
      return;
    }

    const dataToExport = records.map((r, index) => {
      const empName = typeof r.employee === 'object' && r.employee?.name ? r.employee.name : (r.employeeId || 'Employee');
      const dept = r.department || r.employee?.department || 'Staff';
      const designation = r.employee?.designation || '--';
      const checkInTime = r.checkIn ? new Date(r.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }) : '--';
      const checkOutTime = r.checkOut ? new Date(r.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }) : '--';

      return {
        'S.No': index + 1,
        'Date': r.date || '',
        'Employee ID': r.employeeId || '',
        'Employee Name': empName,
        'Department': dept,
        'Designation': designation,
        'Status': r.status || 'Present',
        'Check In Time': checkInTime,
        'Check Out Time': checkOutTime,
        'Working Hours': r.workingHours || '--',
        'Auto Check-Out': (r.isAutoCheckOut || r.checkOutLocation?.address?.includes('Auto Checked Out')) ? 'Yes (8 PM Auto)' : 'No',
        'Check-In Location (Jio Tag)': r.location?.address || 'N/A',
        'Latitude': r.location?.lat !== undefined ? r.location.lat : '',
        'Longitude': r.location?.lng !== undefined ? r.location.lng : '',
        'Check-Out Location': r.checkOutLocation?.address || 'N/A',
        'Photo Evidence File': r.checkInPhoto?.fileName || 'N/A',
        'Photo Cloud URL': r.checkInPhoto?.driveUrl || ''
      };
    });

    const isRange = fromDate && toDate && fromDate !== toDate;
    const fileLabel = isRange 
      ? `Attendance_Report_${fromDate}_to_${toDate}`
      : `Attendance_Report_${fromDate || getTodayStr()}`;

    exportToExcel(dataToExport, fileLabel, 'Attendance Logs');
  };

  const isSingleDayView = !fromDate || !toDate || fromDate === toDate;

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      
      {/* Compact Page Header Container */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4 relative overflow-hidden">
        <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-[#DC2C2B]" />
        <div className="space-y-1 z-10 pl-2 min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-[#DC2C2B] text-white uppercase tracking-wider inline-flex items-center gap-1.5 shadow-xs whitespace-nowrap">
              <Calendar className="w-3.5 h-3.5 text-white shrink-0" />
              ATTENDANCE OPERATIONS
            </span>
            <span className="text-slate-300 font-bold hidden sm:inline">•</span>
            <span className="text-xs font-bold text-slate-900 font-mono bg-slate-50 px-2.5 py-1 rounded-md border border-slate-200 inline-flex items-center gap-1.5 shadow-xs whitespace-nowrap">
              <CalendarRange className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              {isSingleDayView 
                ? formatDateLabel(fromDate) 
                : `${formatDateLabel(fromDate)} → ${formatDateLabel(toDate)}`}
            </span>
          </div>

          <h1 className="text-lg sm:text-xl font-extrabold text-slate-950 tracking-tight leading-snug">
            Attendance Operations & Reports
          </h1>
          <p className="text-xs text-slate-700 font-medium leading-normal max-w-2xl">
            Filter attendance by date range, inspect check-ins, view geo-tag locations & audit photos, and export customized Excel sheets.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap pl-2 xl:pl-0">
          <Link
            to="/admin/kiosk"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow-xs border border-slate-800 transition-colors cursor-pointer"
            title="Open Reception QR & Selfie Attendance Kiosk"
          >
            <MonitorPlay className="w-3.5 h-3.5 text-emerald-400" />
            <span>Reception Kiosk</span>
          </Link>

          <button
            type="button"
            onClick={() => setIsKioskConfigOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-900 text-xs font-bold rounded-xl shadow-xs border border-slate-300 transition-colors cursor-pointer"
            title="Configure ESP32-CAM, Local Bridge & Google Drive Deduplication"
          >
            <Cpu className="w-3.5 h-3.5 text-[#DC2C2B]" />
            <span>ESP32 Setup</span>
          </button>

          <button
            onClick={() => {
              setHolidayModalDate(fromDate || getTodayStr());
              setIsHolidayModalOpen(true);
            }}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-purple-600 hover:bg-purple-700 active:bg-purple-800 text-white text-xs font-bold rounded-xl shadow-xs border border-purple-700 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-purple-500 outline-hidden"
            title="Manage Company Holidays (Exempt from Absence)"
            aria-label="Manage Holidays"
          >
            <Palmtree className="w-3.5 h-3.5 text-white" />
            <span>Manage Holidays</span>
          </button>

          <button
            onClick={handleExportAttendanceExcel}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white text-xs font-bold rounded-xl shadow-xs border border-emerald-700 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-emerald-500 outline-hidden"
            title="Download Attendance Report as Excel (.xlsx)"
            aria-label="Download Attendance Report as Excel"
          >
            <Download className="w-3.5 h-3.5 text-white" />
            <span>Download Excel</span>
          </button>

          <button
            onClick={() => {
              clearApiCache('/attendance');
              clearApiCache('/leaves');
              clearApiCache('/holidays');
              fetchAdminAttendance(false);
              loadLeaves();
              loadHolidays();
              loadPendingRequests();
            }}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-[#DC2C2B] hover:bg-[#C52221] active:bg-[#A31817] text-white text-xs font-bold rounded-xl shadow-xs border border-[#B91C1C] transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[#DC2C2B] outline-hidden"
            title="Refresh Attendance Data"
            aria-label="Refresh attendance data"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-white ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Pending Missed Attendance / Regularization Requests Notification Banner */}
      {pendingRequests.length > 0 && (
        <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-amber-100 border border-amber-200 flex items-center justify-center shrink-0">
                <AlertCircle className="w-4 h-4 text-amber-700" />
              </div>
              <div>
                <h3 className="text-sm font-black text-amber-950 tracking-tight">
                  {pendingRequests.length} Pending Attendance {pendingRequests.length === 1 ? 'Request' : 'Requests'}
                </h3>
                <p className="text-xs text-amber-800 font-medium">
                  Missed attendance / regularization waiting for your approval
                </p>
              </div>
            </div>
            <Link
              to="/admin/requests"
              className="text-xs font-bold px-3 py-1.5 rounded-xl bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 transition-colors"
            >
              Open Requests Hub
            </Link>
          </div>

          <div className="space-y-2">
            {pendingRequests.map((reqObj) => {
              const isBusy = reviewingReqId === reqObj._id;
              return (
                <div
                  key={reqObj._id}
                  className="bg-white rounded-xl border border-amber-200/80 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {reqObj.employee?.name || reqObj.employeeId || 'Employee'}
                      </span>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                        {reqObj.employee?.employeeId || reqObj.employeeId}
                      </span>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-800">
                        Date: {reqObj.date}
                      </span>
                      {(reqObj.requestedCheckInTime || reqObj.requestedCheckOutTime) && (
                        <span className="text-[11px] font-semibold text-slate-600">
                          {reqObj.requestedCheckInTime || '—'} → {reqObj.requestedCheckOutTime || '—'}
                        </span>
                      )}
                    </div>
                    {reqObj.reason && (
                      <p className="text-xs text-slate-600 font-medium break-words">
                        Reason: {reqObj.reason}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleReviewRequest(reqObj, 'Approved')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleReviewRequest(reqObj, 'Rejected')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Company Holiday Notification Banner */}
      {summary.isHoliday && (
        <div className="bg-gradient-to-r from-purple-900 via-indigo-900 to-purple-950 text-white rounded-2xl p-4 shadow-md border border-purple-800 flex items-center justify-between flex-wrap gap-3 animate-in fade-in">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-purple-200 shrink-0">
              <PartyPopper className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-black text-white tracking-tight">
                  Company Holiday: {summary.holiday?.name}
                </h3>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Staff Excused (0 Absent)
                </span>
              </div>
              <p className="text-xs text-purple-200 mt-0.5">
                {summary.holiday?.description || 'Employees are not required to punch in today. Zero absent penalties applied.'}
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              setHolidayModalDate(summary.holiday?.date || fromDate);
              setIsHolidayModalOpen(true);
            }}
            className="text-xs font-bold px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 transition-colors cursor-pointer"
          >
            Manage Holiday
          </button>
        </div>
      )}

      {/* Top View Mode Switcher Strip */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap min-w-0">
          <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200/90 shadow-2xs shrink-0">
            <button
              type="button"
              onClick={() => handleSwitchViewMode('table')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                viewMode === 'table'
                  ? 'bg-white text-slate-950 shadow-xs ring-1 ring-slate-200'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Audit Table</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchViewMode('calendar')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                viewMode === 'calendar'
                  ? 'bg-white text-slate-950 shadow-xs ring-1 ring-slate-200'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              <Calendar className="w-3.5 h-3.5 text-[#DC2C2B] shrink-0" />
              <span>Calendar View</span>
            </button>
          </div>

          <span className="text-xs text-slate-500 font-semibold hidden xl:inline">
            {viewMode === 'table'
              ? 'Real-time daily audit table & custom date reports (Default)'
              : 'Monthly split calendar & interactive shift inspector'}
          </span>
        </div>

        {/* Department Filter Selector */}
        <div className="flex items-center gap-2 shrink-0">
          <Building2 className="w-3.5 h-3.5 text-slate-500" />
          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="text-xs font-bold bg-slate-50 border border-slate-300 hover:border-slate-400 focus:border-[#DC2C2B] rounded-xl px-2.5 py-1.5 text-slate-900 shadow-2xs focus:outline-none cursor-pointer"
          >
            <option value="All">All Departments</option>
            {departments.map((dept) => (
              <option key={dept} value={dept}>{dept}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Employee Quick-Select Badges (Visible for rapid 1-click navigation in both views) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-3 sm:p-4">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5">
            <Users className="w-4 h-4 text-[#DC2C2B]" />
            <span className="text-[11px] font-bold text-slate-900 uppercase tracking-wider">
              Select Employee ({filteredEmployeesForDropdown.length}):
            </span>
          </div>
          {selectedEmployee !== 'All' && (
            <button
              type="button"
              onClick={() => setSelectedEmployee('All')}
              className="text-xs font-bold text-[#DC2C2B] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3 h-3" />
              <span>Reset to All Staff</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {/* "All Staff" Badge */}
          <button
            type="button"
            onClick={() => setSelectedEmployee('All')}
            aria-pressed={selectedEmployee === 'All'}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-slate-950 outline-hidden ${
              selectedEmployee === 'All'
                ? 'bg-slate-950 text-white shadow-xs border border-slate-950'
                : 'bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 shadow-xs'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>All Staff</span>
            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
              selectedEmployee === 'All' ? 'bg-slate-800 text-white' : 'bg-slate-200 text-slate-800'
            }`}>
              {filteredEmployeesForDropdown.length}
            </span>
          </button>

          {/* Individual Employee Badges */}
          {filteredEmployeesForDropdown.map((emp) => {
            const isSelected = selectedEmployee === emp.employeeId;
            return (
              <button
                key={emp._id || emp.employeeId}
                type="button"
                onClick={() => setSelectedEmployee(isSelected ? 'All' : emp.employeeId)}
                aria-pressed={isSelected}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[#DC2C2B] outline-hidden ${
                  isSelected
                    ? 'bg-[#DC2C2B] text-white shadow-xs border border-[#B91C1C]'
                    : 'bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 shadow-xs'
                }`}
                title={`Click to view logs for ${emp.name} (${emp.employeeId})`}
              >
                {/* Avatar Circle */}
                <div className="w-5 h-5 min-w-[20px] min-h-[20px] max-w-[20px] max-h-[20px] rounded-full overflow-hidden shrink-0 flex items-center justify-center bg-slate-900 text-white text-[10px] font-bold">
                  {emp.profilePhoto ? (
                    <img
                      src={emp.profilePhoto}
                      alt={emp.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{(emp.name || 'E').charAt(0).toUpperCase()}</span>
                  )}
                </div>

                {/* Employee Name */}
                <span className={`tracking-tight whitespace-nowrap font-bold ${
                  isSelected ? 'text-white' : 'text-slate-900'
                }`}>
                  {emp.name}
                </span>

                {/* ID Tag */}
                <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded font-bold ${
                  isSelected ? 'bg-black/25 text-white border border-white/20' : 'bg-slate-100 text-slate-700 border border-slate-200'
                }`}>
                  {emp.employeeId}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Dynamic View: Calendar View vs Detailed Audit Table */}
      {viewMode === 'calendar' ? (
        <AdminAttendanceCalendar
          records={records}
          employees={employeesList}
          leaves={leavesList}
          holidays={holidaysList}
          onOpenHolidayModal={(dateStr) => {
            setHolidayModalDate(dateStr || fromDate);
            setIsHolidayModalOpen(true);
          }}
          selectedEmployee={selectedEmployee}
          onSelectEmployee={(empId) => setSelectedEmployee(empId)}
          currentMonth={currentMonth}
          currentYear={currentYear}
          onChangeMonth={handleChangeCalendarMonth}
          onViewPhoto={openPhotoModal}
          loading={loading}
          departmentFilter={departmentFilter}
          onDepartmentFilterChange={(dept) => setDepartmentFilter(dept)}
          onRefreshLeaves={loadLeaves}
        />
      ) : (
        <div className="space-y-6">
          {/* 1. Filter & Date Range Console Box (For Table View) */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            
            {/* Row 1: 4-Column Filter Inputs (From Date, End Date, Department, Status) */}
            <div className="p-3.5 sm:p-4 bg-white border-b border-slate-200">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                
                {/* 1. From Date */}
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#DC2C2B]" />
                    <span>From Date</span>
                  </label>
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(e) => handleFromDateChange(e.target.value)}
                    className="w-full bg-white border border-slate-300 hover:border-slate-400 focus:border-[#DC2C2B] text-slate-900 text-xs font-bold px-3 py-2 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#DC2C2B]/20 shadow-xs transition-colors"
                  />
                </div>

                {/* 2. End Date */}
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#DC2C2B]" />
                    <span>End Date</span>
                  </label>
                  <input
                    type="date"
                    value={toDate}
                    min={fromDate}
                    onChange={(e) => handleToDateChange(e.target.value)}
                    className="w-full bg-white border border-slate-300 hover:border-slate-400 focus:border-[#DC2C2B] text-slate-900 text-xs font-bold px-3 py-2 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#DC2C2B]/20 shadow-xs transition-colors"
                  />
                </div>

                {/* 3. Department */}
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#DC2C2B]" />
                    <span>Department</span>
                  </label>
                  <select
                    value={departmentFilter}
                    onChange={(e) => setDepartmentFilter(e.target.value)}
                    className="w-full bg-white border border-slate-300 hover:border-slate-400 focus:border-[#DC2C2B] text-slate-900 text-xs font-bold px-3 py-2 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#DC2C2B]/20 shadow-xs transition-colors"
                  >
                    <option value="All">All Departments</option>
                    {departments.map((dept) => (
                      <option key={dept} value={dept}>{dept}</option>
                    ))}
                  </select>
                </div>

                {/* 4. Status */}
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#DC2C2B]" />
                    <span>Status</span>
                  </label>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="w-full bg-white border border-slate-300 hover:border-slate-400 focus:border-[#DC2C2B] text-slate-900 text-xs font-bold px-3 py-2 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#DC2C2B]/20 shadow-xs transition-colors"
                  >
                    <option value="All">All Statuses</option>
                    <option value="Present">Present (Working)</option>
                    <option value="Checked Out">Checked Out</option>
                  </select>
                </div>

              </div>
            </div>

            {/* Row 2: Date Range Presets Toolbar */}
            <div className="p-3.5 sm:p-4 bg-slate-50/80 border-b border-slate-200">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex items-center gap-2 shrink-0">
                  <CalendarRange className="w-4.5 h-4.5 text-[#DC2C2B]" />
                  <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">Date Presets:</span>
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
                  {[
                    { id: 'today', label: 'Today' },
                    { id: 'yesterday', label: 'Yesterday' },
                    { id: '7days', label: 'Last 7 Days' },
                    { id: 'thisMonth', label: 'This Month' },
                    { id: 'previousMonth', label: 'Previous Month' },
                    { id: '30days', label: 'Last 30 Days' },
                  ].map((p) => {
                    const isActive = activePreset === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => applyDatePreset(p.id)}
                        aria-pressed={isActive}
                        className={`px-3.5 py-1.5 sm:px-4 sm:py-2 text-xs sm:text-[13px] font-bold rounded-xl transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[#DC2C2B] outline-hidden ${
                          isActive
                            ? 'bg-[#DC2C2B] text-white shadow-xs border border-[#DC2C2B]'
                            : 'bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 shadow-xs'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}

                  {/* Reset Filter Button */}
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 sm:px-4 sm:py-2 text-xs sm:text-[13px] font-bold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl transition-colors cursor-pointer shadow-xs ml-auto focus-visible:ring-2 focus-visible:ring-[#DC2C2B] outline-hidden"
                    title="Reset all date and status filters"
                    aria-label="Reset all filters"
                  >
                    <RotateCcw className="w-4 h-4 text-slate-600" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>
            </div>

          </div>

      {/* Main Attendance Table — Zero Horizontal Scroll Design */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        
        {/* Table Action Bar */}
        <div className="p-4 sm:p-5 bg-slate-50/80 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-950">
                Attendance Records ({records.length})
              </h3>
              <p className="text-xs font-semibold text-slate-700">
                {isSingleDayView 
                  ? `Showing logs for ${formatDateLabel(fromDate)}` 
                  : `Showing logs from ${formatDateLabel(fromDate)} to ${formatDateLabel(toDate)}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleExportAttendanceExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export {records.length} Records to Excel</span>
            </button>
          </div>
        </div>

        {loading ? (
          <div className="py-14 flex flex-col items-center justify-center gap-3">
            <LogoSpinner label={isWakingUp ? "Cloud server is waking up, please wait a moment..." : "Fetching attendance logs..."} />
            {isWakingUp && (
              <p className="text-xs text-amber-700 font-extrabold bg-amber-50 border border-amber-300 px-3.5 py-1.5 rounded-lg animate-pulse">
                Backend is waking up on Render cloud (typically 30-45s on cold start)...
              </p>
            )}
          </div>
        ) : error ? (
          <div className="text-center py-12 px-4 space-y-3.5 bg-rose-50/60 border-b border-rose-200">
            <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto shadow-xs">
              <RefreshCw className="w-6 h-6" />
            </div>
            <h3 className="text-base font-extrabold text-rose-900">Connection Delay</h3>
            <p className="text-xs font-semibold text-rose-700 max-w-md mx-auto">{error}</p>
            <button
              onClick={() => fetchAdminAttendance(false)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry Loading Attendance</span>
            </button>
          </div>
        ) : records.length === 0 ? (
          <div className="text-center py-16 space-y-3 bg-slate-50">
            <Calendar className="w-12 h-12 text-slate-400 mx-auto" />
            <h3 className="text-base font-extrabold text-slate-950">No attendance records found</h3>
            <p className="text-xs font-semibold text-slate-700">
              No check-ins matched your selected date range ({fromDate} to {toDate}) and filter criteria.
            </p>
            <button
              onClick={resetAllFilters}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-900 font-bold border border-slate-300 rounded-xl text-xs shadow-xs cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Date & Filters</span>
            </button>
          </div>
        ) : (
          <div className="w-full">
            {/* Desktop & Laptop Table View */}
            <div className="hidden lg:block w-full overflow-hidden border-t border-slate-200">
              <table className="w-full text-left border-collapse text-sm table-fixed">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-100/90 text-xs font-bold uppercase text-slate-800 tracking-wider">
                    <th className="py-3.5 px-4 pl-5 w-[24%]">Employee & Department</th>
                    <th className="py-3.5 px-4 w-[14%]">Date</th>
                    <th className="py-3.5 px-4 w-[20%]">Check In / Out</th>
                    <th className="py-3.5 px-4 w-[20%]">Jio Tag Location</th>
                    <th className="py-3.5 px-4 w-[11%]">Status</th>
                    <th className="py-3.5 px-4 pr-5 w-[11%] text-right">Evidence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {records.map((r) => {
                    const empName = typeof r.employee === 'object' && r.employee?.name ? r.employee.name : (r.employeeId || 'Employee');
                    const initialChar = typeof empName === 'string' && empName.length > 0 ? empName.charAt(0).toUpperCase() : 'E';
                    const photo = r.employee?.profilePhoto;
                    const dept = r.department || r.employee?.department || 'Staff';

                    return (
                      <tr key={r._id} className="hover:bg-slate-50/80 transition-colors">
                        {/* Employee & Department */}
                        <td className="p-3.5 pl-5">
                          <div className="flex items-center gap-3">
                            {photo ? (
                              <img src={photo} alt={empName} className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0 shadow-xs" />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-slate-900 text-white font-bold flex items-center justify-center text-xs shrink-0 shadow-xs">
                                {initialChar}
                              </div>
                            )}
                            <div className="truncate">
                              <span className="font-bold text-slate-950 text-sm block truncate leading-tight">{empName}</span>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <span className="font-mono text-xs font-semibold text-slate-600">{r.employeeId}</span>
                                <span className="text-slate-300">•</span>
                                <span className="text-xs font-semibold text-slate-700">
                                  {dept}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Date */}
                        <td className="p-3.5 font-mono text-slate-800 text-xs font-semibold">
                          <span className="bg-slate-100 px-2 py-0.5 rounded border border-slate-300 font-bold text-slate-900">
                            {r.date}
                          </span>
                        </td>

                        {/* Check In / Check Out & Hours */}
                        <td className="p-3.5 text-xs">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5 font-mono">
                              <span className="text-[11px] font-bold text-slate-500 w-7">IN:</span>
                              <span className="font-bold text-emerald-800 tabular-nums">{formatTime(r.checkIn)}</span>
                            </div>
                            <div className="flex items-center gap-1.5 font-mono flex-wrap">
                              <span className="text-[11px] font-bold text-slate-500 w-7">OUT:</span>
                              <span className="font-bold text-slate-800 tabular-nums">{formatTime(r.checkOut)}</span>
                              {(r.isAutoCheckOut || r.checkOutLocation?.address?.includes('Auto Checked Out')) && (
                                <span className="text-[9px] font-bold text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-300">
                                  Auto (8 PM)
                                </span>
                              )}
                              {r.workingHours && (
                                <span className="text-[10px] font-bold text-indigo-800 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200 ml-1">
                                  {r.workingHours}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Jio Tag Location */}
                        <td className="p-3.5">
                          {r.location?.address ? (
                            <a
                              href={r.location?.lat ? `https://www.google.com/maps?q=${r.location.lat},${r.location.lng}` : '#'}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-start gap-1.5 text-slate-800 hover:text-slate-950 text-xs font-medium leading-relaxed transition-colors group cursor-pointer"
                              title="Click to open exact location in Google Maps"
                            >
                              <MapPin className="w-3.5 h-3.5 text-[#DC2C2B] shrink-0 mt-0.5" />
                              <span className="whitespace-normal break-words font-medium text-slate-900 group-hover:text-black">{r.location.address}</span>
                              <ExternalLink className="w-3 h-3 text-slate-400 group-hover:text-slate-700 shrink-0 ml-auto mt-0.5" />
                            </a>
                          ) : (
                            <span className="text-xs text-slate-400 italic">Location not tagged</span>
                          )}
                        </td>

                        {/* Status */}
                        <td className="p-3.5">
                          {r.status === 'Present' ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-300">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                              Present
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold bg-slate-100 text-slate-800 border border-slate-300">
                              Checked Out
                            </span>
                          )}
                          {(r.source === 'esp32_kiosk' || r.source === 'webcam_kiosk') && (
                            <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200 uppercase">
                              {r.source === 'esp32_kiosk' ? 'ESP32' : 'Kiosk'}
                            </span>
                          )}
                        </td>

                        {/* Photo Evidence Action */}
                        <td className="p-3.5 pr-5 text-right">
                          <button
                            onClick={() => openPhotoModal(r)}
                            className="inline-flex items-center gap-1.5 text-xs py-1.5 px-3 bg-white hover:bg-slate-50 text-slate-800 font-bold border border-slate-300 hover:border-slate-400 rounded-xl shadow-xs transition-colors cursor-pointer"
                            title="View Jio Tag Photo Evidence"
                          >
                            <Eye className="w-3.5 h-3.5 text-slate-600" />
                            Audit
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List View (Under 1024px Screen Width) */}
            <div className="block lg:hidden space-y-3.5 p-3 sm:p-4">
              {records.map((r) => {
                const empName = typeof r.employee === 'object' && r.employee?.name ? r.employee.name : (r.employeeId || 'Employee');
                const initialChar = typeof empName === 'string' && empName.length > 0 ? empName.charAt(0).toUpperCase() : 'E';
                const photo = r.employee?.profilePhoto;
                const dept = r.department || r.employee?.department || 'Staff';

                return (
                  <div key={r._id} className="p-4 bg-white border border-slate-200 rounded-2xl space-y-3.5 shadow-xs transition-colors">
                    {/* Top Row: Employee Avatar + Info + Date + Status Badge */}
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                      <div className="flex items-center gap-3">
                        {photo ? (
                          <img src={photo} alt={empName} className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0 shadow-xs" />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-slate-900 text-white font-bold text-sm flex items-center justify-center shrink-0 shadow-xs">
                            {initialChar}
                          </div>
                        )}
                        <div>
                          <div className="font-bold text-sm text-slate-950 leading-snug">{empName}</div>
                          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                            <span className="font-mono text-xs font-semibold text-slate-600">{r.employeeId}</span>
                            <span className="text-slate-300">•</span>
                            <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">{r.date}</span>
                            <span className="text-slate-300">•</span>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                              <Building2 className="w-3 h-3 text-slate-500" />
                              {dept}
                            </span>
                          </div>
                        </div>
                      </div>

                      <span className={r.status === 'Present' ? 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-300 shrink-0' : 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold bg-slate-100 text-slate-800 border border-slate-300 shrink-0'}>
                        {r.status === 'Present' && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>}
                        {r.status}
                      </span>
                    </div>

                    {/* Middle Row: Check In / Check Out / Hours */}
                    <div className="grid grid-cols-3 gap-2 text-xs bg-slate-50/80 p-3 rounded-xl border border-slate-200">
                      <div>
                        <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">Check In</span>
                        <span className="font-bold text-emerald-800 font-mono text-xs mt-0.5 block tabular-nums">{formatTime(r.checkIn)}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">Check Out</span>
                        <span className="font-bold text-slate-800 font-mono text-xs mt-0.5 block tabular-nums">{formatTime(r.checkOut)}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">Hours</span>
                        <span className="font-bold text-indigo-800 font-mono text-xs mt-0.5 block">{r.workingHours || '--'}</span>
                      </div>
                    </div>

                    {/* Bottom Row: Jio Tag Address */}
                    {r.location?.address && (
                      <a
                        href={r.location?.lat ? `https://www.google.com/maps?q=${r.location.lat},${r.location.lng}` : '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-start gap-2 text-xs text-slate-800 font-medium leading-relaxed bg-slate-50/80 p-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 transition-colors group cursor-pointer"
                      >
                        <MapPin className="w-3.5 h-3.5 text-[#DC2C2B] shrink-0 mt-0.5" />
                        <span className="group-hover:text-slate-950 leading-normal">{r.location.address}</span>
                        <ExternalLink className="w-3 h-3 text-slate-400 group-hover:text-slate-700 shrink-0 ml-auto mt-0.5" />
                      </a>
                    )}

                    <button
                      onClick={() => openPhotoModal(r)}
                      className="w-full py-2.5 flex items-center justify-center gap-1.5 bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs border border-slate-300 rounded-xl shadow-xs transition-colors cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-slate-600" />
                      View Photo Evidence
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )}

      {/* Summary KPI Cards Grid placed at the bottom of the page */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4 pt-2">
        {/* Total Staff */}
        <button
          type="button"
          onClick={() => {
            setSelectedEmployee('All');
            setStatusFilter('All');
          }}
          className={`bg-white rounded-2xl p-4 border-2 transition-all duration-200 group flex flex-col justify-between text-left cursor-pointer focus-visible:ring-2 focus-visible:ring-slate-950 outline-hidden ${
            statusFilter === 'All' && selectedEmployee === 'All'
              ? 'border-slate-950 shadow-md ring-1 ring-slate-950/20'
              : 'border-slate-300 hover:border-slate-950 hover:shadow-md'
          }`}
          title="Click to view all staff"
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-xs font-black text-slate-950 uppercase tracking-wider truncate">Total Staff</span>
            <div className="w-9 h-9 rounded-xl bg-slate-950 text-white flex items-center justify-center shadow-xs shrink-0 group-hover:scale-105 transition-transform">
              <Users className="w-4.5 h-4.5" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl sm:text-3xl font-black text-slate-950 tabular-nums tracking-tight">{summary.totalEmployees || 0}</p>
            <p className="text-xs font-bold text-slate-700 mt-0.5 truncate">Active staff headcount</p>
          </div>
        </button>

        {/* Present Records / Total Check-ins */}
        <button
          type="button"
          onClick={() => setStatusFilter('Present')}
          className={`bg-white rounded-2xl p-4 border-2 transition-all duration-200 group flex flex-col justify-between text-left cursor-pointer focus-visible:ring-2 focus-visible:ring-[#DC2C2B] outline-hidden ${
            statusFilter === 'Present'
              ? 'border-[#DC2C2B] shadow-md ring-1 ring-[#DC2C2B]/30'
              : 'border-slate-300 hover:border-[#DC2C2B] hover:shadow-md'
          }`}
          title="Click to filter by Present / Working status"
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-xs font-black text-slate-950 uppercase tracking-wider truncate group-hover:text-[#DC2C2B] transition-colors">
              {isSingleDayView ? 'Present Today' : 'Total Check-ins'}
            </span>
            <div className="w-9 h-9 rounded-xl bg-[#DC2C2B] text-white flex items-center justify-center shadow-md shadow-[#DC2C2B]/25 shrink-0 group-hover:scale-105 transition-transform">
              <UserCheck className="w-4.5 h-4.5 text-white" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl sm:text-3xl font-black text-slate-950 tabular-nums tracking-tight">{summary.presentCount || 0}</p>
            <p className="text-xs font-bold text-slate-700 mt-0.5 truncate">
              {isSingleDayView ? 'Checked in today' : 'Total check-in records'}
            </p>
          </div>
        </button>

        {/* Absent or Unique Attendees */}
        <div className="bg-white rounded-2xl p-4 border-2 border-slate-300 hover:border-slate-400 hover:shadow-md transition-all duration-200 group flex flex-col justify-between text-left">
          <div className="flex items-center justify-between w-full">
            <span className="text-xs font-black text-slate-950 uppercase tracking-wider truncate">
              {isSingleDayView 
                ? (summary.isHoliday ? 'Holiday Status' : 'Absent') 
                : 'Unique Staff'}
            </span>
            <div className={`w-9 h-9 rounded-xl text-white flex items-center justify-center shadow-xs shrink-0 group-hover:scale-105 transition-transform ${
              isSingleDayView 
                ? (summary.isHoliday ? 'bg-purple-600' : 'bg-rose-600') 
                : 'bg-indigo-600'
            }`}>
              {isSingleDayView ? (
                summary.isHoliday ? <Palmtree className="w-4.5 h-4.5" /> : <UserX className="w-4.5 h-4.5" />
              ) : (
                <Sparkles className="w-4.5 h-4.5" />
              )}
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl sm:text-3xl font-black text-slate-950 tabular-nums tracking-tight">
              {isSingleDayView ? (summary.absentCount || 0) : (summary.uniqueEmployeesPresent || 0)}
            </p>
            <p className="text-xs font-bold text-slate-700 mt-0.5 truncate">
              {isSingleDayView 
                ? (summary.isHoliday ? 'Company Holiday (Excused)' : 'Not checked in') 
                : 'Staff attended in range'}
            </p>
          </div>
        </div>

        {/* On Shift */}
        <button
          type="button"
          onClick={() => setStatusFilter('Present')}
          className={`bg-white rounded-2xl p-4 border-2 transition-all duration-200 group flex flex-col justify-between text-left cursor-pointer focus-visible:ring-2 focus-visible:ring-emerald-600 outline-hidden ${
            statusFilter === 'Present'
              ? 'border-emerald-600 shadow-md ring-1 ring-emerald-600/30'
              : 'border-slate-300 hover:border-emerald-600 hover:shadow-md'
          }`}
          title="Click to filter by On Shift status"
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-xs font-black text-slate-950 uppercase tracking-wider truncate">On Shift</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs shrink-0 group-hover:scale-105 transition-transform">
              <Clock className="w-4.5 h-4.5" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl sm:text-3xl font-black text-slate-950 tabular-nums tracking-tight">{summary.workingCount || 0}</p>
            <p className="text-xs font-bold text-slate-700 mt-0.5 truncate">Present / working logs</p>
          </div>
        </button>

        {/* Checked Out */}
        <button
          type="button"
          onClick={() => setStatusFilter('Checked Out')}
          className={`bg-white rounded-2xl p-4 border-2 transition-all duration-200 group flex flex-col justify-between text-left cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-600 outline-hidden ${
            statusFilter === 'Checked Out'
              ? 'border-amber-600 shadow-md ring-1 ring-amber-600/30'
              : 'border-slate-300 hover:border-amber-600 hover:shadow-md'
          }`}
          title="Click to filter by Checked Out status"
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-xs font-black text-slate-950 uppercase tracking-wider truncate">Checked Out</span>
            <div className="w-9 h-9 rounded-xl bg-amber-600 text-white flex items-center justify-center shadow-xs shrink-0 group-hover:scale-105 transition-transform">
              <LogOut className="w-4.5 h-4.5" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl sm:text-3xl font-black text-slate-950 tabular-nums tracking-tight">{summary.checkedOutCount || 0}</p>
            <p className="text-xs font-bold text-slate-700 mt-0.5 truncate">Shift completed logs</p>
          </div>
        </button>
      </div>

      {/* Secure Photo Viewer Modal */}
      {viewPhotoUrl && createPortal(
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-lg w-full relative space-y-4 shadow-xl my-auto">
            <div className="flex justify-between items-start pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <FileImage className="w-5 h-5 text-indigo-600" />
                <div>
                  <h4 className="font-bold text-slate-900 text-base">Check-In Photo Evidence</h4>
                  <p className="text-xs text-slate-500 font-medium">{photoModalTitle}</p>
                </div>
              </div>
              <button
                onClick={() => setViewPhotoUrl(null)}
                className="p-2 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg border border-slate-200/80 transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-900 p-3 rounded-xl flex items-center justify-center min-h-[320px] relative overflow-hidden">
              {photoLoading && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-slate-900/90 z-10">
                  <LogoSpinner label="Streaming audit photo from cloud..." />
                  <span className="text-[11px] font-bold text-slate-400">Loading high-resolution evidence</span>
                </div>
              )}
              <img
                src={viewPhotoUrl}
                alt="Audit Check-In Photo Evidence"
                className={`max-h-[440px] w-auto object-contain rounded-lg transition-opacity duration-300 ${photoLoading ? 'opacity-0' : 'opacity-100'}`}
                onLoad={() => setPhotoLoading(false)}
                onError={(e) => {
                  setPhotoLoading(false);
                  e.target.onerror = null;
                  e.target.src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300" fill="%230f172a"><rect width="400" height="300" rx="12" fill="%230f172a"/><text x="200" y="150" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="bold" fill="%2394a3b8">Photo Evidence Not Available</text></svg>';
                }}
              />
            </div>

            <div className="flex justify-between items-center pt-3 border-t border-slate-100">
              <span className="text-xs text-slate-400 font-medium">Stored on Google Drive</span>
              <button
                onClick={() => setViewPhotoUrl(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#DC2C2B] hover:bg-[#B91C1C] transition-colors shadow-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Holiday Management Modal */}
      <HolidayManagementModal
        isOpen={isHolidayModalOpen}
        onClose={() => setIsHolidayModalOpen(false)}
        initialDate={holidayModalDate}
        onHolidayChanged={() => {
          fetchAdminAttendance(true);
          loadHolidays();
        }}
      />

      {/* ESP32-CAM & Kiosk Setup Modal */}
      <Esp32KioskModal
        isOpen={isKioskConfigOpen}
        onClose={() => setIsKioskConfigOpen(false)}
      />

    </div>
  );
};

export default AttendanceManagement;
