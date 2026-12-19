import React, { useState, useMemo } from 'react';
import API from '../services/api';
import { getLeaveDayPayStatus } from '../utils/leaveUtils';
import { 
  ChevronLeft, 
  ChevronRight, 
  Calendar as CalendarIcon, 
  Clock, 
  MapPin, 
  Eye, 
  CheckCircle2, 
  AlertCircle, 
  CalendarDays, 
  Palmtree, 
  Coffee, 
  ArrowRight, 
  ArrowLeft,
  ShieldCheck, 
  ExternalLink,
  Users,
  Search,
  Building2,
  Filter,
  UserCheck,
  UserX,
  LogIn,
  LogOut,
  Timer,
  RotateCcw,
  Check,
  X,
  Plus,
  PartyPopper,
  Sparkles,
  Loader2
} from 'lucide-react';

const DAYS_SHORT = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAYS_FULL = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

/**
 * AdminAttendanceCalendar
 * Premium Executive Calendar for Admin Attendance:
 * - Supports Organization / Team Monthly Overview (All Staff)
 * - Supports Individual Employee Deep-Dive Split Calendar
 * - Interactive Daily Inspector with search, status filters, photo audit, and map navigation
 */
const AdminAttendanceCalendar = ({
  records = [],
  employees = [],
  leaves = [],
  holidays = [],
  onOpenHolidayModal,
  selectedEmployee = 'All',
  onSelectEmployee,
  currentMonth,
  currentYear,
  onChangeMonth,
  onViewPhoto,
  loading = false,
  departmentFilter = 'All',
  onDepartmentFilterChange,
  onRefreshLeaves
}) => {
  // Today's local date string YYYY-MM-DD
  const now = new Date();
  const todayStr = useMemo(() => {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }, []);

  const [selectedDateStr, setSelectedDateStr] = useState(todayStr);
  const [daySearchQuery, setDaySearchQuery] = useState('');
  const [dayStatusFilter, setDayStatusFilter] = useState('All'); // 'All' | 'Present' | 'Working' | 'Checked Out' | 'Leave' | 'Absent'
  const [payAllocationLoading, setPayAllocationLoading] = useState(false);
  const [payAllocationToast, setPayAllocationToast] = useState(null);

  const handleToggleDayPayStatus = async (leave, dateStr, targetIsPaid) => {
    if (!leave || !leave._id || payAllocationLoading) return;
    try {
      setPayAllocationLoading(true);
      const res = await API.put(`/leaves/${leave._id}/pay-allocation`, {
        toggleDate: dateStr
      });

      setPayAllocationToast(res.data?.message || 'Pay status updated successfully!');
      setTimeout(() => setPayAllocationToast(null), 4000);

      if (typeof onRefreshLeaves === 'function') {
        onRefreshLeaves();
      }
    } catch (err) {
      console.error('Failed to update leave pay allocation:', err);
      setPayAllocationToast(err.response?.data?.message || 'Error updating pay allocation.');
      setTimeout(() => setPayAllocationToast(null), 4000);
    } finally {
      setPayAllocationLoading(false);
    }
  };

  // Month navigation handlers
  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      onChangeMonth(currentYear - 1, 11);
    } else {
      onChangeMonth(currentYear, currentMonth - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      onChangeMonth(currentYear + 1, 0);
    } else {
      onChangeMonth(currentYear, currentMonth + 1);
    }
  };

  const handleJumpToToday = () => {
    onChangeMonth(now.getFullYear(), now.getMonth());
    setSelectedDateStr(todayStr);
  };

  const isExcludedStaff = (emp) => {
    if (!emp) return false;
    const id = (emp.employeeId || emp.employee?.employeeId || '').toUpperCase().trim();
    const name = (emp.name || emp.employee?.name || '').toLowerCase().trim();
    return id === 'TSMG001' || name.includes('sankarganesh');
  };

  // Filtered list of active employees based on department filter
  const activeStaffList = useMemo(() => {
    return (employees || []).filter(emp => {
      if (isExcludedStaff(emp)) return false;
      if (emp.status && emp.status !== 'Active') return false;
      if (departmentFilter && departmentFilter !== 'All') {
        return (emp.department || '').toLowerCase() === departmentFilter.toLowerCase();
      }
      return true;
    });
  }, [employees, departmentFilter]);

  // Selected single employee object if in single employee mode
  const currentSingleEmployee = useMemo(() => {
    if (selectedEmployee === 'All') return null;
    return (employees || []).find(
      e => (e.employeeId || '').toUpperCase() === selectedEmployee.toUpperCase()
    ) || { name: selectedEmployee, employeeId: selectedEmployee };
  }, [employees, selectedEmployee]);

  const selectedEmpJoiningDateStr = useMemo(() => {
    if (!currentSingleEmployee?.joiningDate) return null;
    const jd = currentSingleEmployee.joiningDate;
    if (typeof jd === 'string' && jd.includes('T')) return jd.split('T')[0];
    try {
      const d = new Date(jd);
      if (isNaN(d.getTime())) return null;
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    } catch {
      return null;
    }
  }, [currentSingleEmployee]);

  // Group attendance records by YYYY-MM-DD
  const recordsByDate = useMemo(() => {
    const map = {};
    (records || []).forEach(record => {
      if (record && record.date) {
        if (isExcludedStaff(record)) return;
        const dStr = record.date.includes('T') ? record.date.split('T')[0] : record.date;
        if (!map[dStr]) map[dStr] = [];
        map[dStr].push(record);
      }
    });
    return map;
  }, [records]);

  // Group approved leaves by YYYY-MM-DD
  const leavesByDate = useMemo(() => {
    const map = {};
    (leaves || []).forEach(leave => {
      if (isExcludedStaff(leave)) return;
      if (leave && leave.status === 'Approved' && leave.startDate && leave.endDate) {
        const start = new Date(leave.startDate);
        const end = new Date(leave.endDate);
        const cur = new Date(start);
        while (cur <= end) {
          const y = cur.getFullYear();
          const m = String(cur.getMonth() + 1).padStart(2, '0');
          const d = String(cur.getDate()).padStart(2, '0');
          const dStr = `${y}-${m}-${d}`;
          if (!map[dStr]) map[dStr] = [];
          map[dStr].push(leave);
          cur.setDate(cur.getDate() + 1);
        }
      }
    });
    return map;
  }, [leaves]);

  // Group holidays by YYYY-MM-DD
  const holidayMap = useMemo(() => {
    const map = {};
    (holidays || []).forEach(h => {
      if (h && h.date) {
        const dStr = h.date.includes('T') ? h.date.split('T')[0] : h.date;
        map[dStr] = h;
      }
    });
    return map;
  }, [holidays]);

  // Calendar cells matrix calculation for currentYear and currentMonth
  const calendarDays = useMemo(() => {
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const firstDayIndex = new Date(currentYear, currentMonth, 1).getDay();
    const startOffset = (firstDayIndex + 6) % 7; // Monday = 0

    const days = [];

    // Empty leading slots
    for (let i = 0; i < startOffset; i++) {
      days.push({ empty: true, key: `empty-${i}` });
    }

    const totalActiveCount = activeStaffList.length;

    // Days in month
    for (let d = 1; d <= daysInMonth; d++) {
      const dayNumStr = String(d).padStart(2, '0');
      const monthNumStr = String(currentMonth + 1).padStart(2, '0');
      const dateStr = `${currentYear}-${monthNumStr}-${dayNumStr}`;
      
      const dayOfWeek = new Date(currentYear, currentMonth, d).getDay();
      const isWeekend = dayOfWeek === 0; // Saturday is a working day, only Sunday (0) is rest day
      const isToday = dateStr === todayStr;
      const isFuture = dateStr > todayStr;
      const isHoliday = Boolean(holidayMap[dateStr]);
      const holiday = holidayMap[dateStr] || null;

      const dayRecords = recordsByDate[dateStr] || [];
      const dayLeaves = leavesByDate[dateStr] || [];

      if (selectedEmployee !== 'All') {
        // Single Employee Mode
        const empRecord = dayRecords.find(
          r => (r.employeeId || '').toUpperCase() === selectedEmployee.toUpperCase()
        );
        const empLeave = dayLeaves.find(
          l => (l.employee?.employeeId || '').toUpperCase() === selectedEmployee.toUpperCase()
        );

        let status = 'none';
        let isLeavePaid = false;
        let leavePayInfo = null;

        if (empRecord) {
          if (empRecord.status === 'Present' || empRecord.checkIn) {
            status = empRecord.checkOut ? 'present' : 'active';
          }
        } else if (empLeave) {
          leavePayInfo = getLeaveDayPayStatus(empLeave, dateStr);
          isLeavePaid = Boolean(leavePayInfo?.isPaid);
          status = isLeavePaid ? 'leave' : 'absent';
        } else if (isFuture) {
          status = 'future';
        } else if (isHoliday) {
          status = 'holiday'; // Scheduled company holiday - NOT absent
        } else if (isWeekend) {
          status = 'weekend';
        } else {
          const EMS_CUTOFF = '2026-09-01';
          const joinedBeforeSept = !selectedEmpJoiningDateStr || selectedEmpJoiningDateStr < EMS_CUTOFF;
          if (joinedBeforeSept) {
            if (dateStr < EMS_CUTOFF) {
              status = 'not_joined';
            } else if (dateStr < todayStr) {
              status = 'absent';
            } else if (isToday) {
              status = 'unmarked_today';
            }
          } else {
            if (dateStr < selectedEmpJoiningDateStr) {
              status = 'not_joined';
            } else if (dateStr < todayStr) {
              status = 'absent';
            } else if (isToday) {
              status = 'unmarked_today';
            }
          }
        }

        days.push({
          dayNumber: d,
          dateStr,
          isWeekend,
          isToday,
          isFuture,
          isHoliday,
          holiday,
          status,
          empRecord,
          empLeave,
          isLeavePaid,
          leavePayInfo,
          key: dateStr
        });
      } else {
        // Team Overview Mode (All Staff)
        const presentCount = dayRecords.length;
        const activeCount = dayRecords.filter(r => !r.checkOut && r.status === 'Present').length;
        const checkedOutCount = dayRecords.filter(r => r.checkOut || r.status === 'Checked Out').length;
        const leaveCount = dayLeaves.length;
        
        let absentCount = 0;
        // On scheduled company holidays or Sundays, absent is 0
        if (!isFuture && !isWeekend && !isHoliday && dateStr < todayStr) {
          const paidLeaveCount = dayLeaves.filter(l => getLeaveDayPayStatus(l, dateStr).isPaid).length;
          absentCount = Math.max(0, totalActiveCount - (presentCount + paidLeaveCount));
        }

        const attendanceRate = totalActiveCount > 0
          ? Math.round((presentCount / totalActiveCount) * 100)
          : 0;

        days.push({
          dayNumber: d,
          dateStr,
          isWeekend,
          isToday,
          isFuture,
          isHoliday,
          holiday,
          presentCount,
          activeCount,
          checkedOutCount,
          leaveCount,
          absentCount,
          attendanceRate,
          totalActiveCount,
          key: dateStr
        });
      }
    }

    return days;
  }, [
    currentYear, 
    currentMonth, 
    recordsByDate, 
    leavesByDate, 
    holidayMap,
    selectedEmployee, 
    todayStr, 
    activeStaffList
  ]);

  // Overall Month Statistics
  const monthStats = useMemo(() => {
    if (selectedEmployee !== 'All') {
      let presentCount = 0;
      let activeCount = 0;
      let leaveCount = 0;
      let paidLeaveDays = 0;
      let unpaidLeaveDays = 0;
      let holidayCount = 0;
      let absentCount = 0;
      let totalWorkDaysElapsed = 0;

      calendarDays.forEach(day => {
        if (day.empty || day.isFuture) return;
        // Do not penalize work days elapsed on weekends, scheduled holidays, or before joining
        if (!day.isWeekend && !day.isHoliday && day.status !== 'not_joined') totalWorkDaysElapsed++;

        if (day.status === 'present') presentCount++;
        else if (day.status === 'active') activeCount++;
        else if (day.status === 'leave') {
          leaveCount++;
          paidLeaveDays++;
        }
        else if (day.status === 'holiday') holidayCount++;
        else if (day.status === 'absent') {
          absentCount++;
          if (day.empLeave) unpaidLeaveDays++;
        }
      });

      const completionRate = totalWorkDaysElapsed > 0
        ? Math.round(((presentCount + activeCount + paidLeaveDays) / totalWorkDaysElapsed) * 100)
        : 100;

      return {
        presentCount,
        activeCount,
        leaveCount,
        paidLeaveDays,
        unpaidLeaveDays,
        holidayCount,
        absentCount,
        completionRate: Math.min(100, Math.max(0, completionRate))
      };
    } else {
      // Team Stats
      let totalPunches = 0;
      let totalWorkingToday = 0;
      let totalLeaves = 0;
      let totalHolidays = 0;
      let workDayCount = 0;
      let sumRates = 0;

      calendarDays.forEach(day => {
        if (day.empty || day.isFuture) return;
        totalPunches += day.presentCount || 0;
        totalLeaves += day.leaveCount || 0;
        if (day.isHoliday) totalHolidays++;
        if (!day.isWeekend && !day.isHoliday) {
          workDayCount++;
          sumRates += day.attendanceRate || 0;
        }
        if (day.isToday) {
          totalWorkingToday = day.activeCount || 0;
        }
      });

      const avgRate = workDayCount > 0 ? Math.round(sumRates / workDayCount) : 0;

      return {
        totalStaff: activeStaffList.length,
        totalPunches,
        totalWorkingToday,
        totalLeaves,
        totalHolidays,
        avgRate: Math.min(100, Math.max(0, avgRate))
      };
    }
  }, [calendarDays, selectedEmployee, activeStaffList]);

  // Selected Day Information & Roster
  const selectedDayInfo = useMemo(() => {
    if (!selectedDateStr) return null;

    const [y, m, d] = selectedDateStr.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    const dayOfWeek = dateObj.getDay();
    const isWeekend = dayOfWeek === 0; // Saturday is a working day, only Sunday (0) is rest day
    const isToday = selectedDateStr === todayStr;
    const isFuture = selectedDateStr > todayStr;

    const formattedDate = dateObj.toLocaleDateString('en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });

    const dayRecords = recordsByDate[selectedDateStr] || [];
    const dayLeaves = leavesByDate[selectedDateStr] || [];

    const isHoliday = Boolean(holidayMap[selectedDateStr]);
    const holiday = holidayMap[selectedDateStr] || null;

    if (selectedEmployee !== 'All') {
      // Single Employee Inspector Data
      const empRecord = dayRecords.find(
        r => (r.employeeId || '').toUpperCase() === selectedEmployee.toUpperCase()
      );
      const empLeave = dayLeaves.find(
        l => (l.employee?.employeeId || '').toUpperCase() === selectedEmployee.toUpperCase()
      );

      let status = 'none';
      let isLeavePaid = false;
      let leavePayInfo = null;

      if (empRecord) {
        if (empRecord.status === 'Present' || empRecord.checkIn) {
          status = empRecord.checkOut ? 'present' : 'active';
        }
      } else if (empLeave) {
        leavePayInfo = getLeaveDayPayStatus(empLeave, selectedDateStr);
        isLeavePaid = Boolean(leavePayInfo?.isPaid);
        status = isLeavePaid ? 'leave' : 'absent';
      } else if (isFuture) {
        status = 'future';
      } else if (isHoliday) {
        status = 'holiday'; // Company holiday - NOT absent
      } else if (isWeekend) {
        status = 'weekend';
      } else {
        const EMS_CUTOFF = '2026-09-01';
        const joinedBeforeSept = !selectedEmpJoiningDateStr || selectedEmpJoiningDateStr < EMS_CUTOFF;
        if (joinedBeforeSept) {
          if (selectedDateStr < EMS_CUTOFF) {
            status = 'not_joined';
          } else if (selectedDateStr < todayStr) {
            status = 'absent';
          } else if (isToday) {
            status = 'unmarked_today';
          }
        } else {
          if (selectedDateStr < selectedEmpJoiningDateStr) {
            status = 'not_joined';
          } else if (selectedDateStr < todayStr) {
            status = 'absent';
          } else if (isToday) {
            status = 'unmarked_today';
          }
        }
      }

      return {
        dateStr: selectedDateStr,
        formattedDate,
        dayNumber: d,
        isToday,
        isWeekend,
        isFuture,
        isHoliday,
        holiday,
        status,
        record: empRecord,
        leave: empLeave,
        isLeavePaid,
        leavePayInfo
      };
    } else {
      // Team Overview Inspector Data
      const presentCount = dayRecords.length;
      const workingCount = dayRecords.filter(r => !r.checkOut && r.status === 'Present').length;
      const checkedOutCount = dayRecords.filter(r => r.checkOut || r.status === 'Checked Out').length;
      const leaveCount = dayLeaves.length;
      
      const recordMap = new Map();
      dayRecords.forEach(r => {
        if (r.employeeId) recordMap.set(r.employeeId.toUpperCase(), r);
      });

      const leaveMap = new Map();
      dayLeaves.forEach(l => {
        const empId = l.employee?.employeeId || l.employeeId;
        if (empId) leaveMap.set(empId.toUpperCase(), l);
      });

      // Build roster for all active employees
      const roster = activeStaffList.map(emp => {
        const empId = (emp.employeeId || '').toUpperCase();
        const record = recordMap.get(empId);
        const leave = leaveMap.get(empId);

        let rosterStatus = 'Absent';
        if (record) {
          rosterStatus = record.checkOut ? 'Checked Out' : 'Working';
        } else if (leave) {
          const payInfo = getLeaveDayPayStatus(leave, selectedDateStr);
          rosterStatus = payInfo.isPaid ? 'Leave' : 'Absent';
        } else if (isFuture) {
          rosterStatus = 'Future';
        } else if (isHoliday) {
          rosterStatus = 'Holiday'; // Excused - Official Holiday
        } else if (isWeekend) {
          rosterStatus = 'Weekend';
        } else if (isToday) {
          rosterStatus = 'Awaiting Punch';
        } else {
          // Check employee joining date
          const jd = emp.joiningDate;
          let empJoiningStr = null;
          if (jd) {
            if (typeof jd === 'string' && jd.includes('T')) empJoiningStr = jd.split('T')[0];
            else {
              const d = new Date(jd);
              if (!isNaN(d.getTime())) {
                empJoiningStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
              }
            }
          }
          const EMS_CUTOFF = '2026-09-01';
          const joinedBeforeSept = !empJoiningStr || empJoiningStr < EMS_CUTOFF;
          if (joinedBeforeSept) {
            if (selectedDateStr < EMS_CUTOFF) {
              rosterStatus = 'Not Joined';
            }
          } else {
            if (selectedDateStr < empJoiningStr) {
              rosterStatus = 'Not Joined';
            }
          }
        }

        return {
          employee: emp,
          record,
          leave,
          status: rosterStatus
        };
      });

      // Sort roster: whoever comes first (earliest check-in) shows first
      roster.sort((a, b) => {
        const punchA = a.record?.checkIn ? new Date(a.record.checkIn).getTime() : null;
        const punchB = b.record?.checkIn ? new Date(b.record.checkIn).getTime() : null;
        
        // Both punched in: whoever came earlier is first (ascending)
        if (punchA !== null && punchB !== null) {
          return punchA - punchB;
        }
        // Checked in employees appear first
        if (punchA !== null) return -1;
        if (punchB !== null) return 1;
        
        // Non-punched staff sorted alphabetically by name
        const nameA = a.employee?.name || a.employee?.employeeId || '';
        const nameB = b.employee?.name || b.employee?.employeeId || '';
        return nameA.localeCompare(nameB);
      });

      // If scheduled holiday, absentCount is 0!
      const absentCount = isHoliday ? 0 : roster.filter(item => item.status === 'Absent').length;

      return {
        dateStr: selectedDateStr,
        formattedDate,
        dayNumber: d,
        isToday,
        isWeekend,
        isFuture,
        isHoliday,
        holiday,
        presentCount,
        workingCount,
        checkedOutCount,
        leaveCount,
        absentCount,
        roster
      };
    }
  }, [
    selectedDateStr, 
    recordsByDate, 
    leavesByDate, 
    holidayMap,
    selectedEmployee, 
    todayStr, 
    activeStaffList
  ]);

  // Filtered Roster for Team Day Inspector (earliest check-in first)
  const filteredRoster = useMemo(() => {
    if (!selectedDayInfo || !selectedDayInfo.roster) return [];
    
    return selectedDayInfo.roster
      .filter(item => {
        // Status filter
        if (dayStatusFilter === 'Present') {
          if (item.status !== 'Working' && item.status !== 'Checked Out') return false;
        } else if (dayStatusFilter === 'Working') {
          if (item.status !== 'Working') return false;
        } else if (dayStatusFilter === 'Checked Out') {
          if (item.status !== 'Checked Out') return false;
        } else if (dayStatusFilter === 'Leave') {
          if (item.status !== 'Leave') return false;
        } else if (dayStatusFilter === 'Holiday') {
          if (item.status !== 'Holiday') return false;
        } else if (dayStatusFilter === 'Absent') {
          if (item.status !== 'Absent') return false;
        }

        // Search query
        if (daySearchQuery.trim()) {
          const q = daySearchQuery.trim().toLowerCase();
          const nameMatch = (item.employee?.name || '').toLowerCase().includes(q);
          const idMatch = (item.employee?.employeeId || '').toLowerCase().includes(q);
          const deptMatch = (item.employee?.department || '').toLowerCase().includes(q);
          return nameMatch || idMatch || deptMatch;
        }

        return true;
      })
      .sort((a, b) => {
        const punchA = a.record?.checkIn ? new Date(a.record.checkIn).getTime() : null;
        const punchB = b.record?.checkIn ? new Date(b.record.checkIn).getTime() : null;
        
        // Both punched in: whoever came earlier is first (ascending)
        if (punchA !== null && punchB !== null) {
          return punchA - punchB;
        }
        // Checked in employees appear first
        if (punchA !== null) return -1;
        if (punchB !== null) return 1;
        
        // Non-punched staff sorted alphabetically by name
        const nameA = a.employee?.name || a.employee?.employeeId || '';
        const nameB = b.employee?.name || b.employee?.employeeId || '';
        return nameA.localeCompare(nameB);
      });
  }, [selectedDayInfo, dayStatusFilter, daySearchQuery]);

  const formatTime = (timeStr) => {
    if (!timeStr) return '--:--';
    return new Date(timeStr).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  };

  return (
    <div className="space-y-4">
      
      {/* 1. Header: Month Navigation & Today Jump + Employee Quick Switcher */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 sm:p-4 shadow-2xs space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          
          {/* Left: Month Navigator Pill */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex items-center bg-slate-50 border border-slate-200/90 rounded-xl p-0.5 shadow-2xs">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Previous Month"
                className="p-1.5 hover:bg-white text-slate-700 hover:text-slate-950 rounded-lg transition-colors active:scale-95 shadow-2xs cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4 stroke-[2.2]" />
              </button>

              <span className="px-3 py-1 text-xs sm:text-sm font-bold text-slate-900 min-w-[130px] sm:min-w-[150px] text-center select-none tracking-tight">
                {MONTH_NAMES[currentMonth]} {currentYear}
              </span>

              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Next Month"
                className="p-1.5 hover:bg-white text-slate-700 hover:text-slate-950 rounded-lg transition-colors active:scale-95 shadow-2xs cursor-pointer"
              >
                <ChevronRight className="w-4 h-4 stroke-[2.2]" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleJumpToToday}
              className="text-xs font-bold px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl shadow-2xs transition-all active:scale-95 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CalendarIcon className="w-3.5 h-3.5" />
              <span>Today</span>
            </button>

            {loading && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg animate-pulse">
                <RotateCcw className="w-3 h-3 animate-spin text-[#DC2C2B]" />
                <span>Loading month data...</span>
              </span>
            )}
          </div>

          {/* Right: Mode Switcher & Quick Employee Selector */}
          <div className="flex items-center gap-2 flex-wrap">
            {selectedEmployee !== 'All' ? (
              <button
                type="button"
                onClick={() => onSelectEmployee('All')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-[#DC2C2B] text-white hover:bg-[#C52221] shadow-xs transition-colors cursor-pointer"
                title="Click to return to Team Overview for all staff"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Team Overview</span>
              </button>
            ) : (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-bold text-slate-800">
                <Building2 className="w-3.5 h-3.5 text-[#DC2C2B]" />
                <span>Organization View: All Staff ({activeStaffList.length})</span>
              </div>
            )}

            {/* Quick Employee Selector Dropdown */}
            <div className="flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-slate-500" />
              <select
                value={selectedEmployee}
                onChange={(e) => onSelectEmployee(e.target.value)}
                className="text-xs font-bold bg-white border border-slate-300 hover:border-slate-400 focus:border-[#DC2C2B] rounded-xl px-2.5 py-1.5 text-slate-900 shadow-2xs focus:outline-none cursor-pointer"
              >
                <option value="All">All Staff (Team Calendar)</option>
                {activeStaffList.map(emp => (
                  <option key={emp.employeeId} value={emp.employeeId}>
                    {emp.name} ({emp.employeeId})
                  </option>
                ))}
              </select>
            </div>
          </div>

        </div>

        {/* Selected Single Employee Banner if in individual mode */}
        {selectedEmployee !== 'All' && currentSingleEmployee && (
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3 flex-wrap bg-slate-50/70 p-2.5 rounded-xl">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full overflow-hidden bg-slate-900 text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-xs">
                {currentSingleEmployee.profilePhoto ? (
                  <img src={currentSingleEmployee.profilePhoto} alt={currentSingleEmployee.name} className="w-full h-full object-cover" />
                ) : (
                  <span>{(currentSingleEmployee.name || 'E').charAt(0).toUpperCase()}</span>
                )}
              </div>
              <div>
                <h4 className="text-sm font-extrabold text-slate-950 leading-tight">
                  {currentSingleEmployee.name}
                </h4>
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 mt-0.5">
                  <span className="font-mono text-slate-900 font-bold">{currentSingleEmployee.employeeId}</span>
                  <span>•</span>
                  <span>{currentSingleEmployee.department || 'Staff'}</span>
                  {currentSingleEmployee.designation && (
                    <>
                      <span>•</span>
                      <span>{currentSingleEmployee.designation}</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onSelectEmployee('All')}
              className="text-xs font-bold text-[#DC2C2B] hover:text-[#B91C1C] hover:underline cursor-pointer inline-flex items-center gap-1"
            >
              <span>Switch to All Staff</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>

      {/* 2. Unified Minimalist Metric Strip */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-3 sm:p-4 shadow-2xs">
        {selectedEmployee !== 'All' ? (
          /* Single Employee Metrics */
          <div className="flex items-center justify-between gap-3 text-xs flex-wrap">
            <div className="flex items-center gap-3.5 sm:gap-6 flex-wrap">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-2xs"></span>
                <span className="text-slate-600 font-medium">Present Shifts:</span>
                <strong className="text-slate-950 font-bold font-mono">{monthStats.presentCount}</strong>
              </div>

              {monthStats.activeCount > 0 && (
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
                  <span className="text-slate-600 font-medium">Active (On Duty):</span>
                  <strong className="text-slate-950 font-bold font-mono">{monthStats.activeCount}</strong>
                </div>
              )}

              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="w-2 h-2 rounded-full bg-sky-500"></span>
                <span className="text-slate-600 font-medium">Approved Leaves:</span>
                <strong className="text-slate-950 font-bold font-mono">{monthStats.leaveCount}</strong>
                {monthStats.leaveCount > 0 && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200">
                    {monthStats.paidLeaveDays} Paid
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                <span className="text-slate-600 font-medium">Absent Days:</span>
                <strong className="text-slate-950 font-bold font-mono">{monthStats.absentCount}</strong>
                {monthStats.unpaidLeaveDays > 0 && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200">
                    {monthStats.unpaidLeaveDays} Loss of Pay (LOP)
                  </span>
                )}
              </div>

              {(monthStats.holidayCount || 0) > 0 && (
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-purple-500"></span>
                  <span className="text-slate-600 font-medium">Holidays:</span>
                  <strong className="text-slate-950 font-bold font-mono">{monthStats.holidayCount}</strong>
                </div>
              )}
            </div>

            <div className="text-[11px] font-semibold text-slate-500">
              Monthly Attendance Rate: <span className="font-bold text-slate-900 font-mono">{monthStats.completionRate}%</span>
            </div>
          </div>
        ) : (
          /* Team / Organization Metrics */
          <div className="flex items-center justify-between gap-3 text-xs flex-wrap">
            <div className="flex items-center gap-3.5 sm:gap-6 flex-wrap">
              <div className="flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-slate-600" />
                <span className="text-slate-600 font-medium">Active Staff:</span>
                <strong className="text-slate-950 font-bold font-mono">{monthStats.totalStaff}</strong>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-2xs"></span>
                <span className="text-slate-600 font-medium">Total Shifts This Month:</span>
                <strong className="text-slate-950 font-bold font-mono">{monthStats.totalPunches}</strong>
              </div>

              {monthStats.totalWorkingToday > 0 && (
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
                  <span className="text-slate-600 font-medium">On Duty Today:</span>
                  <strong className="text-slate-950 font-bold font-mono">{monthStats.totalWorkingToday}</strong>
                </div>
              )}

              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-sky-500"></span>
                <span className="text-slate-600 font-medium">Leaves Taken:</span>
                <strong className="text-slate-950 font-bold font-mono">{monthStats.totalLeaves}</strong>
              </div>

              {(monthStats.totalHolidays || 0) > 0 && (
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-purple-500"></span>
                  <span className="text-slate-600 font-medium">Holidays:</span>
                  <strong className="text-slate-950 font-bold font-mono">{monthStats.totalHolidays}</strong>
                </div>
              )}
            </div>

            <div className="text-[11px] font-semibold text-slate-500">
              Avg Team Rate: <span className="font-bold text-slate-900 font-mono">{monthStats.avgRate}%</span>
            </div>
          </div>
        )}
      </div>

      {/* 3. Main Split View Grid: Calendar Matrix on Left, Selected Day Inspector on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
        
        {/* Left Column: Calendar Matrix (7 Cols) */}
        <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-2xl shadow-xs overflow-hidden flex flex-col justify-between">
          
          <div>
            {/* Days of Week Header */}
            <div className="grid grid-cols-7 text-center font-bold text-[11px] sm:text-xs text-slate-700 bg-slate-50/90 border-b border-slate-200/80 py-2.5 px-2 sm:px-3">
              {DAYS_SHORT.map((shortDay, idx) => (
                <div 
                  key={idx} 
                  className={`tracking-tight ${idx === 6 ? 'text-slate-400 font-semibold' : 'text-slate-800 font-bold'}`}
                >
                  <span className="sm:hidden">{shortDay}</span>
                  <span className="hidden sm:inline">{DAYS_FULL[idx]}</span>
                </div>
              ))}
            </div>

            {/* Calendar Day Cells Grid */}
            <div className="grid grid-cols-7 gap-1.5 sm:gap-2 p-2.5 sm:p-3.5 bg-slate-50/40">
              {calendarDays.map((day) => {
                if (day.empty) {
                  return (
                    <div 
                      key={day.key} 
                      className="min-h-[66px] sm:min-h-[74px] rounded-xl bg-transparent" 
                    />
                  );
                }
                const isSelected = day.dateStr === selectedDateStr;

                if (selectedEmployee !== 'All') {
                  // Single Employee Calendar Cell
                  const isPresent = day.status === 'present';
                  const isActive = day.status === 'active';
                  const isLeave = day.status === 'leave';
                  const isHoliday = day.status === 'holiday';
                  const isAbsent = day.status === 'absent';
                  const isNotJoined = day.status === 'not_joined';
                  const isWeekend = day.status === 'weekend';
                  const isFuture = day.status === 'future';

                  return (
                    <button
                      type="button"
                      key={day.key}
                      onClick={() => setSelectedDateStr(day.dateStr)}
                      className={`min-h-[66px] sm:min-h-[74px] rounded-xl p-2 flex flex-col justify-between transition-all select-none relative active:scale-95 cursor-pointer text-left ${
                        isSelected
                          ? 'bg-slate-900 text-white shadow-md ring-2 ring-slate-900 scale-[1.02] z-10'
                          : day.isToday
                          ? 'bg-white ring-2 ring-[#DC2C2B] text-slate-900 shadow-2xs'
                          : isHoliday
                          ? 'bg-purple-50/70 border border-purple-200/80 text-purple-900 hover:bg-purple-100/70'
                          : isWeekend
                          ? 'bg-slate-100/70 border border-slate-200/50 text-slate-400 hover:bg-slate-100'
                          : isNotJoined
                          ? 'bg-slate-50/70 border border-slate-200/50 text-slate-400 hover:bg-slate-100'
                          : isFuture
                          ? 'bg-white/60 border border-slate-200/50 text-slate-300'
                          : 'bg-white border border-slate-200/80 hover:border-slate-300 hover:bg-slate-50/80 text-slate-800 shadow-2xs'
                      }`}
                      title={`${day.dateStr} - ${isNotJoined ? 'Not Joined (Pre-EMS)' : isHoliday ? `Holiday: ${day.holiday?.name}` : day.status.toUpperCase()}`}
                    >
                      {/* Top Row: Date Number & Today badge */}
                      <div className="w-full flex items-center justify-between">
                        <span className={`text-xs sm:text-sm font-extrabold ${isSelected ? 'text-white' : day.isToday ? 'text-[#DC2C2B]' : 'text-slate-900'}`}>
                          {day.dayNumber}
                        </span>
                        {day.isToday && (
                          <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-emerald-400' : 'bg-[#DC2C2B]'} ring-2 ring-white/50`} />
                        )}
                        {isActive && !day.isToday && (
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                        )}
                        {isHoliday && (
                          <span className="text-[8px] font-extrabold text-purple-600 uppercase">🎉</span>
                        )}
                      </div>

                      {/* Middle/Bottom: Modern Clean Icon Badge */}
                      <div className="w-full flex items-center justify-center py-0.5">
                        {isPresent && (
                          <div 
                            title="Present • Shift Completed"
                            className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center transition-all ${
                              isSelected
                                ? 'bg-emerald-500 text-white shadow-xs'
                                : 'bg-emerald-50 text-emerald-600 border border-emerald-200/90 shadow-2xs'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                          </div>
                        )}

                        {isActive && (
                          <div 
                            title="On Duty • Shift Active"
                            className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center transition-all ${
                              isSelected
                                ? 'bg-amber-500 text-white shadow-xs'
                                : 'bg-amber-50 text-amber-600 border border-amber-200/90 shadow-2xs'
                            }`}
                          >
                            <Clock className="w-3.5 h-3.5 stroke-[2.5] animate-pulse" />
                          </div>
                        )}

                        {isLeave && (
                          <div 
                            title="Official Leave • Paid Leave (Monthly Quota)"
                            className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center transition-all ${
                              isSelected
                                ? 'bg-sky-500 text-white shadow-xs'
                                : 'bg-sky-50 text-sky-600 border border-sky-200/90 shadow-2xs'
                            }`}
                          >
                            <Palmtree className="w-3.5 h-3.5 stroke-[2.5]" />
                          </div>
                        )}

                        {isHoliday && (
                          <div 
                            title={`Company Holiday • ${day.holiday?.name || 'Holiday'}`}
                            className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center transition-all ${
                              isSelected
                                ? 'bg-purple-600 text-white shadow-xs'
                                : 'bg-purple-100 text-purple-700 border border-purple-300 shadow-2xs'
                            }`}
                          >
                            <PartyPopper className="w-3.5 h-3.5 stroke-[2.5]" />
                          </div>
                        )}

                        {isAbsent && (
                          <div 
                            title={day.empLeave ? "Absent • Loss of Pay (Unpaid Leave)" : "Absent • No Attendance Punch"}
                            className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center transition-all ${
                              isSelected
                                ? 'bg-rose-500 text-white shadow-xs'
                                : 'bg-rose-50 text-rose-500 border border-rose-200/80 shadow-2xs'
                            }`}
                          >
                            <X className="w-3.5 h-3.5 stroke-[2.5]" />
                          </div>
                        )}

                        {isNotJoined && (
                          <div 
                            title="Not Joined • Prior to Joining Date / Pre-EMS"
                            className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center transition-all ${
                              isSelected
                                ? 'bg-slate-700 text-slate-200 shadow-xs'
                                : 'bg-slate-50 text-slate-400 border border-slate-200/70 shadow-2xs'
                            }`}
                          >
                            <span className="text-xs font-bold leading-none select-none">—</span>
                          </div>
                        )}

                        {isWeekend && !isHoliday && (
                          <span className="text-[10px] font-semibold text-slate-400">
                            Off
                          </span>
                        )}

                        {isFuture && !isHoliday && (
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-200" />
                        )}
                      </div>
                    </button>
                  );
                } else {
                  // Team Overview Calendar Cell
                  const hasPunches = day.presentCount > 0;
                  const hasActive = day.activeCount > 0;
                  const hasLeaves = day.leaveCount > 0;
                  const isWeekend = day.isWeekend;
                  const isFuture = day.isFuture;
                  const isHoliday = day.isHoliday;
                  const isPastNoPunch = !isWeekend && !isFuture && !isHoliday && !hasPunches && day.dateStr < todayStr;

                  return (
                    <button
                      type="button"
                      key={day.key}
                      onClick={() => setSelectedDateStr(day.dateStr)}
                      className={`min-h-[66px] sm:min-h-[74px] rounded-xl p-2 flex flex-col justify-between transition-all select-none relative active:scale-95 cursor-pointer text-left ${
                        isSelected
                          ? 'bg-slate-900 text-white shadow-md ring-2 ring-slate-900 scale-[1.02] z-10'
                          : day.isToday
                          ? 'bg-white ring-2 ring-[#DC2C2B] text-slate-900 shadow-2xs'
                          : isHoliday
                          ? 'bg-purple-50/70 border border-purple-200/80 text-purple-900 hover:bg-purple-100/70'
                          : isWeekend
                          ? 'bg-slate-100/70 border border-slate-200/50 text-slate-400 hover:bg-slate-100'
                          : isFuture
                          ? 'bg-white/60 border border-slate-200/50 text-slate-300'
                          : 'bg-white border border-slate-200/80 hover:border-slate-300 hover:bg-slate-50/80 text-slate-800 shadow-2xs'
                      }`}
                      title={`${day.dateStr}: ${isHoliday ? `Holiday: ${day.holiday?.name}` : `${day.presentCount} present, ${day.activeCount} on duty`}`}
                    >
                      {/* Top Row: Date Number + Badges */}
                      <div className="w-full flex items-center justify-between">
                        <span className={`text-xs sm:text-sm font-extrabold ${isSelected ? 'text-white' : day.isToday ? 'text-[#DC2C2B]' : 'text-slate-900'}`}>
                          {day.dayNumber}
                        </span>
                        
                        <div className="flex items-center gap-1">
                          {hasActive && (
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse shrink-0" title={`${day.activeCount} live on duty`} />
                          )}
                          {day.isToday && (
                            <span className={`text-[8px] font-extrabold uppercase px-1 rounded ${isSelected ? 'bg-white/20 text-white' : 'bg-red-50 text-[#DC2C2B] border border-red-200'}`}>
                              Today
                            </span>
                          )}
                          {isHoliday && !day.isToday && (
                            <span className="text-[8px] font-extrabold text-purple-600 uppercase">🎉</span>
                          )}
                        </div>
                      </div>

                      {/* Bottom Attendance Indicator */}
                      <div className="w-full pt-1 space-y-0.5">
                        {isHoliday ? (
                          <div className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] sm:text-[10px] font-bold tracking-tight truncate w-full ${
                            isSelected
                              ? 'bg-purple-500/20 text-purple-300 border border-purple-400/30'
                              : 'bg-purple-100 text-purple-900 border border-purple-300/80'
                          }`}>
                            <span className="w-1.5 h-1.5 rounded-full bg-purple-600 shrink-0" />
                            <span className="truncate">{day.holiday?.name || 'Holiday'}</span>
                          </div>
                        ) : hasPunches ? (
                          <div className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] sm:text-[10px] font-bold tracking-tight truncate w-full ${
                            isSelected
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                              : 'bg-emerald-50 text-emerald-900 border border-emerald-200/80'
                          }`}>
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                            <span className="truncate">{day.presentCount} present</span>
                          </div>
                        ) : isPastNoPunch ? (
                          <div className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] sm:text-[10px] font-bold tracking-tight truncate w-full ${
                            isSelected
                              ? 'bg-rose-500/20 text-rose-300 border border-rose-400/30'
                              : 'bg-rose-50 text-rose-800 border border-rose-200/70'
                          }`}>
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-400 shrink-0" />
                            <span className="truncate">0 present</span>
                          </div>
                        ) : isWeekend ? (
                          <span className={`text-[9px] sm:text-[10px] font-medium block truncate ${isSelected ? 'text-slate-400' : 'text-slate-400'}`}>
                            Weekend
                          </span>
                        ) : isFuture ? (
                          <span className="h-3.5 block" />
                        ) : (
                          <span className="text-[9px] text-slate-400 block truncate">
                            Pending
                          </span>
                        )}

                        {/* Leaves Sub-chip if any */}
                        {hasLeaves && !isWeekend && (
                          <div className={`text-[8px] sm:text-[9px] font-semibold leading-none pl-0.5 ${isSelected ? 'text-sky-300' : 'text-sky-700'}`}>
                            +{day.leaveCount} on leave
                          </div>
                        )}
                      </div>
                    </button>
                  );
                }
              })}
            </div>
          </div>

          {/* Clean Executive Legend Bar */}
          <div className="py-2.5 px-3 bg-white border-t border-slate-100 flex items-center justify-center gap-3 sm:gap-6 flex-wrap text-[10px] sm:text-[11px] font-bold text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-4 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200/90 flex items-center justify-center text-[9px] shadow-2xs">
                <Check className="w-2.5 h-2.5 stroke-[3]" />
              </span>
              <span>Present</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-4 rounded-full bg-amber-50 text-amber-600 border border-amber-200/90 flex items-center justify-center text-[9px] shadow-2xs">
                <Clock className="w-2.5 h-2.5 stroke-[3] animate-pulse" />
              </span>
              <span>Live On-Duty</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-4 rounded-full bg-sky-50 text-sky-600 border border-sky-200/90 flex items-center justify-center text-[9px] shadow-2xs">
                <Palmtree className="w-2.5 h-2.5 stroke-[3]" />
              </span>
              <span>Approved Leave</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-4 rounded-full bg-rose-50 text-rose-500 border border-rose-200/80 flex items-center justify-center text-[9px] shadow-2xs">
                <X className="w-2.5 h-2.5 stroke-[3]" />
              </span>
              <span>Absent</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-400 font-medium">
              <span className="w-2 h-2 rounded-full bg-slate-300"></span>
              <span>Sunday (Rest Day)</span>
            </span>
          </div>

        </div>

        {/* Right Column: Daily Shift Intelligence (Inspector) */}
        <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4 sticky top-4 ring-1 ring-slate-900/[0.03] transition-all">
          
          {selectedEmployee !== 'All' ? (
            /* Single Employee Shift Inspector */
            <div className="space-y-4">
              
              {/* Card Header with Bespoke Icon & Live Status */}
              <div className="border-b border-slate-100 pb-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-slate-900 text-white flex items-center justify-center shadow-2xs shrink-0">
                      <CalendarIcon className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block leading-none">
                        Shift Intelligence
                      </span>
                      <span className="text-[11px] font-bold text-slate-900 truncate block">
                        {selectedEmployee}
                      </span>
                    </div>
                  </div>

                  {selectedDayInfo?.isToday && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200/90 shadow-2xs shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      Today
                    </span>
                  )}
                </div>

                {/* Formatted Date */}
                <h3 className="text-base sm:text-lg font-extrabold text-slate-950 tracking-tight leading-snug pt-0.5">
                  {selectedDayInfo?.formattedDate}
                </h3>

                {/* Status Ribbon */}
                <div className="pt-0.5">
                  {selectedDayInfo?.status === 'present' && (
                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 flex items-center justify-between shadow-2xs">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-lg bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-2xs">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-emerald-950 leading-tight">Shift Completed</p>
                          <p className="text-[10px] font-medium text-emerald-700">Present • Both Punches Verified</p>
                        </div>
                      </div>
                      <span className="text-[10px] font-bold bg-white text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-md shadow-2xs">
                        100%
                      </span>
                    </div>
                  )}

                  {selectedDayInfo?.status === 'active' && (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 flex items-center justify-between shadow-2xs">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-2xs">
                          <Clock className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-amber-950 leading-tight flex items-center gap-1.5">
                            <span>On Duty</span>
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping" />
                          </p>
                          <p className="text-[10px] font-medium text-amber-700">Shift In Progress • Awaiting Sign Out</p>
                        </div>
                      </div>
                      <span className="text-[10px] font-extrabold uppercase tracking-wider bg-white text-amber-700 border border-amber-200 px-2 py-0.5 rounded-md shadow-2xs">
                        Live
                      </span>
                    </div>
                  )}

                  {selectedDayInfo?.status === 'leave' && (
                    <div className="bg-sky-50 border border-sky-200 rounded-xl px-3 py-2 flex items-center justify-between shadow-2xs">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-lg bg-sky-500 text-white flex items-center justify-center shrink-0 shadow-2xs">
                          <Palmtree className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-sky-950 leading-tight">
                            Official Leave
                          </p>
                          <p className="text-[10px] font-semibold text-sky-700">
                            Paid Leave (1 Day Monthly Quota)
                          </p>
                        </div>
                      </div>
                      <span className="text-[10px] font-bold bg-white text-sky-700 border border-sky-200 px-2 py-0.5 rounded-md shadow-2xs">
                        Approved (Paid)
                      </span>
                    </div>
                  )}

                  {selectedDayInfo?.status === 'holiday' && (
                    <div className="bg-purple-50 border border-purple-200 rounded-xl px-3 py-2 flex items-center justify-between shadow-2xs">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-lg bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                          <PartyPopper className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-purple-950 leading-tight">
                            Company Holiday: {selectedDayInfo.holiday?.name || 'Scheduled Holiday'}
                          </p>
                          <p className="text-[10px] font-medium text-purple-700">Official Company Rest Day • Zero Absent Penalty</p>
                        </div>
                      </div>
                      <span className="text-[10px] font-bold bg-white text-purple-700 border border-purple-200 px-2 py-0.5 rounded-md shadow-2xs">
                        Excused
                      </span>
                    </div>
                  )}

                  {selectedDayInfo?.status === 'absent' && (
                    <div className="bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 flex items-center justify-between shadow-2xs">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-lg bg-rose-500 text-white flex items-center justify-center shrink-0 shadow-2xs">
                          <AlertCircle className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-rose-950 leading-tight">
                            {selectedDayInfo.leave ? 'Absent (Loss of Pay / LOP)' : 'No Attendance Punch'}
                          </p>
                          <p className="text-[10px] font-medium text-rose-700">
                            {selectedDayInfo.leave 
                              ? 'Official Leave without Pay • Exceeds 1-Day Monthly Paid Quota' 
                              : 'Unexcused Absence • Scheduled Workday'}
                          </p>
                        </div>
                      </div>
                      <span className="text-[10px] font-bold bg-white text-rose-700 border border-rose-200 px-2 py-0.5 rounded-md shadow-2xs">
                        {selectedDayInfo.leave ? 'Absent (LOP)' : 'Absent'}
                      </span>
                    </div>
                  )}

                  {selectedDayInfo?.status === 'not_joined' && (
                    <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 flex items-center justify-between shadow-2xs">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-lg bg-slate-200 text-slate-600 flex items-center justify-center shrink-0 shadow-2xs">
                          <span className="text-xs font-bold leading-none select-none">—</span>
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-800 leading-tight">Prior to Joining / EMS Record</p>
                          <p className="text-[10px] font-medium text-slate-500">Not Joined • No Attendance Required</p>
                        </div>
                      </div>
                      <span className="text-[10px] font-bold bg-white text-slate-600 border border-slate-200 px-2 py-0.5 rounded-md shadow-2xs">
                        Not Joined
                      </span>
                    </div>
                  )}

                  {selectedDayInfo?.status === 'unmarked_today' && (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 flex items-center justify-between shadow-2xs">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-lg bg-amber-400 text-amber-950 flex items-center justify-center shrink-0 shadow-2xs">
                          <Clock className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-amber-950 leading-tight">Awaiting Check-In</p>
                          <p className="text-[10px] font-medium text-amber-700">Today's Shift Not Started Yet</p>
                        </div>
                      </div>
                      <span className="text-[10px] font-bold bg-white text-amber-700 border border-amber-200 px-2 py-0.5 rounded-md shadow-2xs">
                        Pending
                      </span>
                    </div>
                  )}

                  {selectedDayInfo?.status === 'weekend' && (
                    <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2 flex items-center gap-2.5 text-slate-700 shadow-2xs">
                      <div className="w-6 h-6 rounded-lg bg-slate-200 text-slate-600 flex items-center justify-center shrink-0">
                        <Coffee className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-900 leading-tight">Weekend • Rest Day</p>
                        <p className="text-[10px] font-medium text-slate-500">Scheduled Company Holiday</p>
                      </div>
                    </div>
                  )}

                  {selectedDayInfo?.status === 'future' && (
                    <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2 flex items-center gap-2.5 text-slate-700 shadow-2xs">
                      <div className="w-6 h-6 rounded-lg bg-slate-200 text-slate-500 flex items-center justify-center shrink-0">
                        <CalendarDays className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-800 leading-tight">Upcoming Workday</p>
                        <p className="text-[10px] font-medium text-slate-500">Scheduled in Monthly Roster</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Shift Details Content */}
              <div className="space-y-3.5">
                {/* When Attendance Record Exists */}
                {(selectedDayInfo?.status === 'present' || selectedDayInfo?.status === 'active') && selectedDayInfo.record && (
                  <div className="space-y-3">
                    {/* 3 Premium Telemetry Tiles */}
                    <div className="grid grid-cols-3 gap-2">
                      {/* Check-In Tile */}
                      <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-1 shadow-2xs hover:border-emerald-300 transition-all">
                        <div className="flex items-center gap-1 text-[10px] font-bold text-emerald-800 uppercase tracking-wider">
                          <LogIn className="w-3 h-3 text-emerald-600 shrink-0" />
                          <span>Check-In</span>
                        </div>
                        <p className="text-xs sm:text-sm font-extrabold text-slate-900 tracking-tight truncate">
                          {formatTime(selectedDayInfo.record.checkIn)}
                        </p>
                        <span className="text-[9px] font-semibold text-emerald-600/90 block leading-none">
                          Morning Punch
                        </span>
                      </div>

                      {/* Check-Out Tile */}
                      <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-1 shadow-2xs hover:border-slate-300 transition-all">
                        <div className="flex items-center gap-1 text-[10px] font-bold text-slate-600 uppercase tracking-wider">
                          <LogOut className="w-3 h-3 text-slate-500 shrink-0" />
                          <span>Check-Out</span>
                        </div>
                        <p className="text-xs sm:text-sm font-extrabold text-slate-900 tracking-tight truncate">
                          {selectedDayInfo.record.checkOut ? formatTime(selectedDayInfo.record.checkOut) : 'Working...'}
                        </p>
                        <span className="text-[9px] font-semibold text-slate-500 block leading-none">
                          {selectedDayInfo.record.checkOut ? 'Evening Punch' : 'Shift Active'}
                        </span>
                      </div>

                      {/* Duration Tile */}
                      <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-1 shadow-2xs hover:border-indigo-300 transition-all">
                        <div className="flex items-center gap-1 text-[10px] font-bold text-indigo-800 uppercase tracking-wider">
                          <Clock className="w-3 h-3 text-indigo-600 shrink-0" />
                          <span>Duration</span>
                        </div>
                        <p className="text-xs sm:text-sm font-extrabold text-indigo-950 tracking-tight truncate">
                          {selectedDayInfo.record.workingHours || (selectedDayInfo.status === 'active' ? 'Active' : '-')}
                        </p>
                        <span className="text-[9px] font-semibold text-indigo-600/90 block leading-none">
                          {selectedDayInfo.status === 'active' ? 'In Progress' : 'Total Time'}
                        </span>
                      </div>
                    </div>

                    {/* Auto Check Out Notification */}
                    {(selectedDayInfo.record.isAutoCheckOut || selectedDayInfo.record.checkOutLocation?.address?.includes('Auto Checked Out')) && (
                      <div className="p-2.5 bg-amber-50/90 border border-amber-200/90 rounded-xl flex items-center gap-2 text-[11px] font-medium text-amber-950 shadow-2xs">
                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>Auto check-out recorded at 8:00 PM shift end.</span>
                      </div>
                    )}

                    {/* GPS Verified Location Card */}
                    {selectedDayInfo.record.location?.address && (
                      <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-2 shadow-2xs">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <div className="w-5 h-5 rounded-md bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 shrink-0 shadow-2xs">
                              <MapPin className="w-3 h-3" />
                            </div>
                            <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider">
                              GPS Verified Geo-Tag
                            </span>
                          </div>
                          <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded shadow-2xs flex items-center gap-1">
                            <span className="w-1 h-1 rounded-full bg-emerald-500" />
                            Verified
                          </span>
                        </div>

                        <p className="text-[11px] sm:text-xs font-medium text-slate-800 leading-snug pl-0.5 break-words">
                          {selectedDayInfo.record.location.address}
                        </p>

                        {selectedDayInfo.record.location.lat && (
                          <div className="pt-0.5 flex items-center justify-between">
                            <span className="text-[10px] font-mono text-slate-400">
                              {Number(selectedDayInfo.record.location.lat).toFixed(4)}°, {Number(selectedDayInfo.record.location.lng).toFixed(4)}°
                            </span>
                            <a
                              href={`https://www.google.com/maps?q=${selectedDayInfo.record.location.lat},${selectedDayInfo.record.location.lng}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50/70 hover:bg-indigo-100/70 border border-indigo-200/70 px-2 py-0.5 rounded-lg transition-colors cursor-pointer"
                            >
                              <span>Open in Google Maps</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Biometric Photo Evidence Action Button */}
                    <button
                      type="button"
                      onClick={() => onViewPhoto && onViewPhoto(selectedDayInfo.record)}
                      className="w-full bg-slate-900 hover:bg-slate-800 active:bg-slate-950 text-white text-xs font-bold py-2.5 px-3.5 rounded-xl flex items-center justify-between shadow-xs hover:shadow-md transition-all active:scale-[0.99] group cursor-pointer border border-slate-800"
                    >
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-lg bg-white/10 text-white flex items-center justify-center shrink-0 group-hover:bg-white/20 transition-colors">
                          <Eye className="w-3.5 h-3.5" />
                        </div>
                        <span className="font-semibold text-slate-100 tracking-tight">View Check-In Photo Evidence</span>
                      </div>
                      <div className="flex items-center gap-1 text-[10px] font-bold text-slate-300 group-hover:text-white transition-colors">
                        <span>Audit Snapshot</span>
                        <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                      </div>
                    </button>
                  </div>
                )}

                {/* Leave Details & Admin Pay Manager */}
                {selectedDayInfo?.leave && (
                  <div className={`space-y-2.5 p-3 rounded-xl border ${selectedDayInfo.isLeavePaid ? 'bg-sky-50/70 border-sky-200/90' : 'bg-rose-50/70 border-rose-200/90'}`}>
                    <div className="flex items-center justify-between">
                      <div className={`flex items-center gap-1.5 font-bold text-xs ${selectedDayInfo.isLeavePaid ? 'text-sky-900' : 'text-rose-950'}`}>
                        {selectedDayInfo.isLeavePaid ? (
                          <Palmtree className="w-4 h-4 text-sky-600" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-rose-600" />
                        )}
                        <span>{selectedDayInfo.isLeavePaid ? selectedDayInfo.leave.leaveType : 'Absent (Loss of Pay / LOP)'}</span>
                      </div>
                      <span className={`text-[10px] font-black px-2 py-0.5 rounded-md border shadow-2xs ${
                        selectedDayInfo.isLeavePaid 
                          ? 'bg-sky-500 text-white border-sky-600' 
                          : 'bg-rose-500 text-white border-rose-600'
                      }`}>
                        {selectedDayInfo.isLeavePaid ? 'Paid Day' : 'Absent (LOP)'}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 space-y-1.5">
                      <p><span className="font-semibold text-slate-700">Total Duration:</span> {selectedDayInfo.leave.daysCount || 1} day(s)</p>
                      
                      {/* Explicit Mention of Policy Rule */}
                      <div className="p-2 rounded-lg bg-white/90 border border-slate-200/80 text-[11px] leading-relaxed">
                        <span className="font-extrabold text-slate-800 block mb-0.5">📌 Monthly Leave Quota Breakdown:</span>
                        <div className="flex items-center gap-2 font-bold text-slate-700">
                          <span className="text-sky-700">1 Paid Leave</span>
                          <span>•</span>
                          <span className="text-rose-700">{Math.max(0, (selectedDayInfo.leave.daysCount || 1) - 1)} Day(s) Absent (Loss of Pay)</span>
                        </div>
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          {selectedDayInfo.isLeavePaid 
                            ? 'This day is designated as the 1 allowed Paid Leave for the month.'
                            : 'This day exceeds the 1-day monthly paid quota and is treated as Absent (Loss of Pay).'}
                        </p>
                      </div>

                      {selectedDayInfo.leave.reason && (
                        <p><span className="font-semibold text-slate-700">Reason:</span> "{selectedDayInfo.leave.reason}"</p>
                      )}
                      <p className="text-[11px] text-emerald-700 font-bold flex items-center gap-1 pt-0.5">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Approved by Management
                      </p>
                    </div>

                    {/* Admin Management Section for Paid vs Unpaid */}
                    <div className="pt-2 border-t border-slate-200/80">
                      <div className="flex items-center justify-between text-[11px] mb-1.5">
                        <span className="font-extrabold text-slate-800">Admin Pay Status Setting:</span>
                        <span className="text-[10px] text-slate-500 font-medium font-mono">({selectedDateStr})</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={payAllocationLoading}
                          onClick={() => handleToggleDayPayStatus(selectedDayInfo.leave, selectedDateStr, true)}
                          className={`py-1.5 px-2 rounded-lg text-xs font-bold border transition-all flex items-center justify-center gap-1 cursor-pointer ${
                            selectedDayInfo.isLeavePaid
                              ? 'bg-sky-600 text-white border-sky-700 shadow-2xs ring-2 ring-sky-300'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-sky-50 hover:text-sky-700'
                          }`}
                        >
                          {payAllocationLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                          <span>Paid Leave</span>
                        </button>
                        <button
                          type="button"
                          disabled={payAllocationLoading}
                          onClick={() => handleToggleDayPayStatus(selectedDayInfo.leave, selectedDateStr, false)}
                          className={`py-1.5 px-2 rounded-lg text-xs font-bold border transition-all flex items-center justify-center gap-1 cursor-pointer ${
                            !selectedDayInfo.isLeavePaid
                              ? 'bg-rose-600 text-white border-rose-700 shadow-2xs ring-2 ring-rose-300'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-rose-50 hover:text-rose-800'
                          }`}
                        >
                          {payAllocationLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <X className="w-3 h-3" />}
                          <span>Absent (LOP)</span>
                        </button>
                      </div>
                      {payAllocationToast && (
                        <p className="text-[10px] font-bold text-emerald-700 mt-1 text-center animate-fade-in">
                          {payAllocationToast}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* Absent Notice */}
                {selectedDayInfo?.status === 'absent' && !selectedDayInfo.leave && (
                  <div className="p-3 bg-rose-50/70 border border-rose-200/80 rounded-xl space-y-2">
                    <div className="flex items-center gap-2 text-rose-900 font-bold text-xs">
                      <AlertCircle className="w-4 h-4 text-rose-600" />
                      <span>No Attendance Punch</span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Employee did not register a check-in punch for this scheduled workday.
                    </p>
                  </div>
                )}

                {/* Unmarked Today */}
                {selectedDayInfo?.status === 'unmarked_today' && (
                  <div className="p-3 bg-amber-50/80 border border-amber-200/90 rounded-xl space-y-2">
                    <div className="flex items-center gap-2 text-amber-900 font-bold text-xs">
                      <Clock className="w-4 h-4 text-amber-600" />
                      <span>Shift Awaiting Check-In</span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed font-medium">
                      Employee has not checked in for today yet.
                    </p>
                  </div>
                )}

                {/* Weekend */}
                {selectedDayInfo?.status === 'weekend' && (
                  <div className="p-3.5 bg-slate-50 border border-slate-200/70 rounded-xl text-center space-y-1">
                    <div className="w-8 h-8 rounded-full bg-slate-200/70 text-slate-600 flex items-center justify-center mx-auto">
                      <Coffee className="w-4 h-4" />
                    </div>
                    <h5 className="text-xs font-bold text-slate-800 pt-0.5">Weekly Rest Day</h5>
                    <p className="text-[11px] text-slate-500 font-medium">
                      Company scheduled weekend. No shift punch required.
                    </p>
                  </div>
                )}

                {/* Future Date */}
                {selectedDayInfo?.status === 'future' && (
                  <div className="p-3.5 bg-slate-50 border border-slate-200/70 rounded-xl text-center space-y-1">
                    <div className="w-8 h-8 rounded-full bg-slate-200/70 text-slate-600 flex items-center justify-center mx-auto">
                      <CalendarDays className="w-4 h-4" />
                    </div>
                    <h5 className="text-xs font-bold text-slate-800 pt-0.5">Upcoming Calendar Date</h5>
                    <p className="text-[11px] text-slate-500 font-medium">
                      Records will appear automatically once employee punches in.
                    </p>
                  </div>
                )}

              </div>
            </div>
          ) : (
            /* Team Overview Day Inspector & Roster */
            <div className="space-y-4">
              
              {/* Header */}
              <div className="border-b border-slate-100 pb-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-slate-900 text-white flex items-center justify-center shadow-2xs shrink-0">
                      <Users className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block leading-none">
                        Team Intelligence
                      </span>
                      <span className="text-[11px] font-bold text-slate-900 truncate block">
                        Organization Daily Roster
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {selectedDayInfo?.isHoliday ? (
                      <button
                        type="button"
                        onClick={() => onOpenHolidayModal && onOpenHolidayModal(selectedDayInfo?.dateStr)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-purple-100 hover:bg-purple-200 text-purple-800 border border-purple-300 shadow-2xs transition-colors cursor-pointer"
                        title="Edit this scheduled holiday"
                      >
                        <Palmtree className="w-3 h-3 text-purple-600" />
                        <span>Holiday</span>
                      </button>
                    ) : onOpenHolidayModal ? (
                      <button
                        type="button"
                        onClick={() => onOpenHolidayModal(selectedDayInfo?.dateStr)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold text-slate-500 hover:text-[#DC2C2B] hover:bg-rose-50 border border-slate-200 hover:border-rose-200 transition-colors cursor-pointer"
                        title="Mark this date as a Company Holiday"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Holiday</span>
                      </button>
                    ) : null}

                    {selectedDayInfo?.isToday && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200/90 shadow-2xs shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        Today
                      </span>
                    )}
                  </div>
                </div>

                <h3 className="text-base sm:text-lg font-extrabold text-slate-950 tracking-tight leading-snug pt-0.5">
                  {selectedDayInfo?.formattedDate}
                </h3>

                {/* Day Summary Metric Chips */}
                <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200/80 shadow-2xs">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    <span>{selectedDayInfo?.presentCount || 0} Present</span>
                  </span>
                  {(selectedDayInfo?.workingCount || 0) > 0 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-50 text-amber-900 border border-amber-200/80 shadow-2xs">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                      <span>{selectedDayInfo?.workingCount} On Duty</span>
                    </span>
                  )}
                  {(selectedDayInfo?.leaveCount || 0) > 0 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-sky-50 text-sky-800 border border-sky-200/80 shadow-2xs">
                      <Palmtree className="w-3 h-3 text-sky-600" />
                      <span>{selectedDayInfo?.leaveCount} On Leave</span>
                    </span>
                  )}
                  {selectedDayInfo?.isHoliday ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-purple-50 text-purple-800 border border-purple-200/80 shadow-2xs">
                      <Palmtree className="w-3 h-3 text-purple-600" />
                      <span>Holiday: {selectedDayInfo.holiday?.name} (Excused)</span>
                    </span>
                  ) : (
                    !selectedDayInfo?.isFuture && !selectedDayInfo?.isWeekend && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-rose-50 text-rose-800 border border-rose-200/80 shadow-2xs">
                        <AlertCircle className="w-3 h-3 text-rose-600" />
                        <span>{selectedDayInfo?.absentCount || 0} Absent</span>
                      </span>
                    )
                  )}
                </div>

                {/* Holiday Banner in Inspector */}
                {selectedDayInfo?.isHoliday && (
                  <div className="bg-purple-50 border border-purple-200 rounded-xl p-2.5 flex items-center justify-between text-purple-950 mt-1">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-purple-200 text-purple-700 flex items-center justify-center shrink-0">
                        <PartyPopper className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-xs font-bold leading-tight">Company Holiday: {selectedDayInfo.holiday?.name}</p>
                        <p className="text-[10px] text-purple-700 font-medium">All active employees are excused from attendance (0 Absent recorded)</p>
                      </div>
                    </div>
                    {onOpenHolidayModal && (
                      <button
                        type="button"
                        onClick={() => onOpenHolidayModal(selectedDayInfo?.dateStr)}
                        className="text-[10px] font-bold text-purple-700 hover:text-purple-950 underline shrink-0 cursor-pointer"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Search & Status Filters for Selected Day */}
              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={daySearchQuery}
                    onChange={(e) => setDaySearchQuery(e.target.value)}
                    placeholder="Search staff on this date..."
                    className="w-full text-xs font-semibold pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#DC2C2B] transition-colors"
                  />
                  {daySearchQuery && (
                    <button
                      onClick={() => setDaySearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold"
                    >
                      ×
                    </button>
                  )}
                </div>

                {/* Quick Status Filter Pills */}
                <div className="flex items-center gap-1 overflow-x-auto pb-1 text-[11px] font-bold">
                  {[
                    { id: 'All', label: 'All' },
                    { id: 'Present', label: 'Present' },
                    { id: 'Working', label: 'On Duty' },
                    { id: 'Leave', label: 'On Leave' },
                    ...(selectedDayInfo?.isHoliday ? [{ id: 'Holiday', label: 'Holiday' }] : []),
                    { id: 'Absent', label: 'Absent' }
                  ].map(f => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setDayStatusFilter(f.id)}
                      className={`px-2.5 py-1 rounded-lg transition-colors shrink-0 cursor-pointer ${
                        dayStatusFilter === f.id
                          ? 'bg-slate-900 text-white shadow-2xs'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Staff Roster List for Selected Day */}
              <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
                {filteredRoster.length === 0 ? (
                  <div className="p-6 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200 space-y-1">
                    <UserX className="w-6 h-6 text-slate-400 mx-auto" />
                    <p className="text-xs font-bold text-slate-700">No matching employees</p>
                    <p className="text-[11px] text-slate-500">Try adjusting your search query or status filter.</p>
                  </div>
                ) : (
                  filteredRoster.map(item => {
                    const emp = item.employee;
                    const r = item.record;
                    const leave = item.leave;
                    const isWorking = item.status === 'Working';
                    const isCheckedOut = item.status === 'Checked Out';
                    const isLeave = item.status === 'Leave';
                    const isHoliday = item.status === 'Holiday';
                    const isAbsent = item.status === 'Absent';
                    const isAwaiting = item.status === 'Awaiting Punch';

                    return (
                      <div
                        key={emp.employeeId}
                        className="p-3 bg-slate-50/80 hover:bg-slate-50 border border-slate-200/90 rounded-xl space-y-2 transition-colors"
                      >
                        {/* Top: Employee Info + Status Badge */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-7 h-7 rounded-full overflow-hidden bg-slate-900 text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                              {emp.profilePhoto ? (
                                <img src={emp.profilePhoto} alt={emp.name} className="w-full h-full object-cover" />
                              ) : (
                                <span>{(emp.name || 'E').charAt(0).toUpperCase()}</span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <h5 className="text-xs font-bold text-slate-950 truncate leading-snug">
                                {emp.name}
                              </h5>
                              <div className="flex items-center gap-1 text-[10px] text-slate-500 font-mono">
                                <span>{emp.employeeId}</span>
                                <span>•</span>
                                <span className="font-sans truncate">{emp.department}</span>
                              </div>
                            </div>
                          </div>

                          {/* Status Badge */}
                          <div className="shrink-0">
                            {isWorking && (
                              <span className="badge-warning text-[10px] py-0.5 px-2">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                                On Duty
                              </span>
                            )}
                            {isCheckedOut && (
                              <span className="badge-success text-[10px] py-0.5 px-2">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                Present
                              </span>
                            )}
                            {isLeave && (
                              <span className="badge-info text-[10px] py-0.5 px-2">
                                <Palmtree className="w-3 h-3 text-sky-600" />
                                Leave
                              </span>
                            )}
                            {isHoliday && (
                              <span className="text-[10px] font-extrabold py-0.5 px-2 rounded-full bg-purple-50 text-purple-700 border border-purple-200 flex items-center gap-1">
                                <Palmtree className="w-3 h-3 text-purple-600" />
                                Holiday
                              </span>
                            )}
                            {isAbsent && (
                              <span className="badge-danger text-[10px] py-0.5 px-2">
                                <AlertCircle className="w-3 h-3 text-rose-600" />
                                Absent
                              </span>
                            )}
                            {isAwaiting && (
                              <span className="badge-warning text-[10px] py-0.5 px-2">
                                <Clock className="w-3 h-3 text-amber-600" />
                                Pending
                              </span>
                            )}
                            {isAwaiting && (
                              <span className="badge-warning text-[10px] py-0.5 px-2">
                                <Clock className="w-3 h-3 text-amber-600" />
                                Pending
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Middle: Shift Punch Data if recorded */}
                        {r && (
                          <div className="grid grid-cols-3 gap-1.5 bg-white p-2 rounded-xl border border-slate-200/90 text-[11px] shadow-2xs">
                            <div className="pl-1">
                              <span className="text-[9px] font-bold text-slate-500 block uppercase tracking-wider">In</span>
                              <span className="font-extrabold text-slate-900 text-xs">{formatTime(r.checkIn)}</span>
                            </div>
                            <div className="border-x border-slate-100 px-1.5">
                              <span className="text-[9px] font-bold text-slate-500 block uppercase tracking-wider">Out</span>
                              <span className="font-extrabold text-slate-900 text-xs">{r.checkOut ? formatTime(r.checkOut) : 'Working...'}</span>
                            </div>
                            <div className="pl-1">
                              <span className="text-[9px] font-bold text-slate-500 block uppercase tracking-wider">Hours</span>
                              <span className="font-extrabold text-indigo-950 text-xs">{r.workingHours || (isWorking ? 'Active' : '--')}</span>
                            </div>
                          </div>
                        )}

                        {/* Location link if present */}
                        {r?.location?.address && (
                          <div className="text-[11px] text-slate-600 flex items-start gap-1 leading-snug">
                            <MapPin className="w-3 h-3 text-[#DC2C2B] shrink-0 mt-0.5" />
                            <a
                              href={r.location.lat ? `https://www.google.com/maps?q=${r.location.lat},${r.location.lng}` : '#'}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="hover:text-slate-950 hover:underline truncate font-medium"
                              title={r.location.address}
                            >
                              {r.location.address}
                            </a>
                          </div>
                        )}

                        {/* Leave details if present */}
                        {leave && (
                          <div className="text-[11px] text-sky-900 bg-sky-50/70 p-2 rounded-xl border border-sky-200/70 space-y-0.5 shadow-2xs">
                            <p className="font-bold">{leave.leaveType} ({leave.daysCount || 1} day)</p>
                            {leave.reason && <p className="text-slate-600 text-[10px]">"{leave.reason}"</p>}
                          </div>
                        )}

                        {/* Bottom Actions: View Evidence & Switch to Employee Month */}
                        <div className="flex items-center gap-1.5 pt-1">
                          {r && (
                            <button
                              type="button"
                              onClick={() => onViewPhoto && onViewPhoto(r)}
                              className="flex-1 py-1.5 px-2.5 text-[11px] font-bold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg shadow-2xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                              title="Audit Geo Tag Photo Evidence"
                            >
                              <Eye className="w-3.5 h-3.5 text-slate-500" />
                              <span>Audit Photo</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => onSelectEmployee(emp.employeeId)}
                            className="flex-1 py-1.5 px-2.5 text-[11px] font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg shadow-2xs inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer hover:shadow-xs active:scale-[0.99]"
                            title={`Inspect ${emp.name}'s Full Month Calendar`}
                          >
                            <CalendarIcon className="w-3.5 h-3.5 text-slate-300" />
                            <span>View Month</span>
                          </button>
                        </div>

                      </div>
                    );
                  })
                )}
              </div>

            </div>
          )}

        </div>

      </div>

    </div>
  );
};

export default AdminAttendanceCalendar;
