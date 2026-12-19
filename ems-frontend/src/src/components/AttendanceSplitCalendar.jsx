import React, { useState, useMemo } from 'react';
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
  ShieldCheck,
  ExternalLink,
  LogIn,
  LogOut,
  Timer,
  Sparkles,
  PartyPopper,
  Check,
  X
} from 'lucide-react';
import API from '../services/api';
import { getLeaveDayPayStatus } from '../utils/leaveUtils';

const DAYS_SHORT = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAYS_FULL = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

/**
 * AttendanceSplitCalendar
 * Premium Minimal Design: Airy whitespace, jewel micro-dots, unified executive metric strip,
 * and high-contrast selected day inspector with full holiday support.
 */
const AttendanceSplitCalendar = ({
  history = [],
  todayData = null,
  leaves = [],
  holidays: initialHolidays = null,
  joiningDate = null,
  onViewPhoto,
  onCheckInClick,
  onRequestRegularize
}) => {
  // Today's local date YYYY-MM-DD
  const now = new Date();
  const todayStr = useMemo(() => {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }, []);

  // Standardize joining date YYYY-MM-DD
  const joiningDateStr = useMemo(() => {
    if (!joiningDate) return null;
    if (typeof joiningDate === 'string' && joiningDate.includes('T')) {
      return joiningDate.split('T')[0];
    }
    try {
      const d = new Date(joiningDate);
      if (isNaN(d.getTime())) return null;
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    } catch {
      return null;
    }
  }, [joiningDate]);

  const [currentYear, setCurrentYear] = useState(now.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(now.getMonth());
  const [selectedDateStr, setSelectedDateStr] = useState(todayStr);
  const [internalHolidays, setInternalHolidays] = useState([]);

  // Fetch holidays if not provided by parent or if initial array is empty
  React.useEffect(() => {
    if (initialHolidays && initialHolidays.length > 0) return;
    let isMounted = true;
    API.get('/holidays', { headers: { 'x-skip-cache': 'true' } })
      .then(res => {
        if (isMounted) {
          const list = Array.isArray(res.data) ? res.data : (res.data?.holidays || []);
          setInternalHolidays(list);
        }
      })
      .catch(err => {
        console.warn('Could not fetch holidays for employee calendar:', err.message);
      });
    return () => { isMounted = false; };
  }, [initialHolidays]);

  const activeHolidays = (initialHolidays && initialHolidays.length > 0) ? initialHolidays : internalHolidays;

  // Map holidays by YYYY-MM-DD
  const holidayMap = useMemo(() => {
    const map = {};
    (activeHolidays || []).forEach(h => {
      if (h && h.date) {
        const dStr = h.date.includes('T') ? h.date.split('T')[0] : h.date;
        map[dStr] = h;
      }
    });
    return map;
  }, [activeHolidays]);

  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear(prev => prev - 1);
    } else {
      setCurrentMonth(prev => prev - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear(prev => prev + 1);
    } else {
      setCurrentMonth(prev => prev + 1);
    }
  };

  const handleJumpToToday = () => {
    setCurrentYear(now.getFullYear());
    setCurrentMonth(now.getMonth());
    setSelectedDateStr(todayStr);
  };

  // Map attendance records by YYYY-MM-DD
  const attendanceMap = useMemo(() => {
    const map = {};
    (history || []).forEach(record => {
      if (record && record.date) {
        const dStr = record.date.includes('T') ? record.date.split('T')[0] : record.date;
        map[dStr] = record;
      }
    });

    if (todayData && todayData.date) {
      const dStr = todayData.date.includes('T') ? todayData.date.split('T')[0] : todayData.date;
      map[dStr] = { ...(map[dStr] || {}), ...todayData };
    }
    return map;
  }, [history, todayData]);

  // Map approved leaves by YYYY-MM-DD
  const leaveMap = useMemo(() => {
    const map = {};
    (leaves || []).forEach(leave => {
      if (leave && leave.status === 'Approved' && leave.startDate && leave.endDate) {
        const start = new Date(leave.startDate);
        const end = new Date(leave.endDate);
        const cur = new Date(start);
        while (cur <= end) {
          const y = cur.getFullYear();
          const m = String(cur.getMonth() + 1).padStart(2, '0');
          const d = String(cur.getDate()).padStart(2, '0');
          map[`${y}-${m}-${d}`] = leave;
          cur.setDate(cur.getDate() + 1);
        }
      }
    });
    return map;
  }, [leaves]);

  // Attendance Status Calculator with September Cutoff & Joining Date logic
  const calculateDayStatus = useMemo(() => {
    return (dStr, record, leave, isHoliday, isFuture, isWeekend) => {
      if (record) {
        if (record.status === 'Present' || record.checkIn) {
          return record.checkOut ? 'present' : 'active';
        }
      }
      if (leave) {
        const payInfo = getLeaveDayPayStatus(leave, dStr);
        return payInfo.isPaid ? 'leave' : 'absent';
      }
      if (isHoliday) return 'holiday';
      if (isFuture) return 'future';
      if (isWeekend) return 'weekend';

      // September 2026 Cutoff Rule:
      // 1. Employees joined before Sept 2026: before 2026-09-01 only show present if punched, otherwise NOT absent ('not_joined' / dash)
      // 2. Employees joined in/after Sept 2026: before joining date NOT absent ('not_joined' / dash)
      const EMS_CUTOFF = '2026-09-01';
      const joinedBeforeSept = !joiningDateStr || joiningDateStr < EMS_CUTOFF;

      if (joinedBeforeSept) {
        if (dStr < EMS_CUTOFF) {
          return 'not_joined';
        }
      } else {
        if (dStr < joiningDateStr) {
          return 'not_joined';
        }
      }

      if (dStr < todayStr) return 'absent';
      if (dStr === todayStr) return 'unmarked_today';
      return 'none';
    };
  }, [joiningDateStr, todayStr]);

  // Calendar cells matrix calculation
  const calendarDays = useMemo(() => {
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const firstDayIndex = new Date(currentYear, currentMonth, 1).getDay();
    const startOffset = (firstDayIndex + 6) % 7;

    const days = [];

    // Empty leading slots
    for (let i = 0; i < startOffset; i++) {
      days.push({ empty: true, key: `empty-${i}` });
    }

    // Days in month
    for (let d = 1; d <= daysInMonth; d++) {
      const dayNumStr = String(d).padStart(2, '0');
      const monthNumStr = String(currentMonth + 1).padStart(2, '0');
      const dateStr = `${currentYear}-${monthNumStr}-${dayNumStr}`;

      const dayOfWeek = new Date(currentYear, currentMonth, d).getDay();
      const isWeekend = dayOfWeek === 0; // Saturday is working day, only Sunday (0) is rest day
      const isToday = dateStr === todayStr;
      const isFuture = dateStr > todayStr;

      const record = attendanceMap[dateStr];
      const leave = leaveMap[dateStr];
      const holiday = holidayMap[dateStr];
      const isHoliday = Boolean(holiday);

      const status = calculateDayStatus(dateStr, record, leave, isHoliday, isFuture, isWeekend);
      const leavePayInfo = leave ? getLeaveDayPayStatus(leave, dateStr) : null;
      const isLeavePaid = Boolean(leavePayInfo?.isPaid);

      days.push({
        dayNumber: d,
        dateStr,
        isWeekend,
        isToday,
        isFuture,
        isHoliday,
        holiday,
        status,
        record,
        leave,
        isLeavePaid,
        leavePayInfo,
        key: dateStr
      });
    }

    return days;
  }, [currentYear, currentMonth, attendanceMap, leaveMap, holidayMap, todayStr, calculateDayStatus]);

  // Statistics calculation for current month
  const monthStats = useMemo(() => {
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
        if (day.leave) unpaidLeaveDays++;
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
  }, [calendarDays]);

  // Selected Day Details
  const selectedDayInfo = useMemo(() => {
    if (!selectedDateStr) return null;

    const [y, m, d] = selectedDateStr.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    const dayOfWeek = dateObj.getDay();
    const isWeekend = dayOfWeek === 0; // Saturday is working day, only Sunday (0) is rest day
    const isToday = selectedDateStr === todayStr;
    const isFuture = selectedDateStr > todayStr;

    const record = attendanceMap[selectedDateStr];
    const leave = leaveMap[selectedDateStr];
    const holiday = holidayMap[selectedDateStr];
    const isHoliday = Boolean(holiday);

    const status = calculateDayStatus(selectedDateStr, record, leave, isHoliday, isFuture, isWeekend);
    const leavePayInfo = leave ? getLeaveDayPayStatus(leave, selectedDateStr) : null;

    const formattedDate = dateObj.toLocaleDateString('en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });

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
      record,
      leave,
      isLeavePaid: Boolean(leavePayInfo?.isPaid),
      leavePayInfo
    };
  }, [selectedDateStr, attendanceMap, leaveMap, holidayMap, todayStr, calculateDayStatus]);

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

      {/* 1. Header: Month Navigation & Today Jump */}
      <div className="flex items-center justify-between gap-2 pb-1">

        {/* Month Navigator Pill */}
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center bg-slate-50 border border-slate-200/90 rounded-xl p-0.5 shadow-2xs">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Previous Month"
              className="p-1.5 hover:bg-white text-slate-600 hover:text-slate-900 rounded-lg transition-colors active:scale-95 shadow-2xs"
            >
              <ChevronLeft className="w-4 h-4 stroke-[2.2]" />
            </button>

            <span className="px-3 py-1 text-xs sm:text-sm font-bold text-slate-900 min-w-[125px] sm:min-w-[140px] text-center select-none tracking-tight">
              {MONTH_NAMES[currentMonth]} {currentYear}
            </span>

            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Next Month"
              className="p-1.5 hover:bg-white text-slate-600 hover:text-slate-900 rounded-lg transition-colors active:scale-95 shadow-2xs"
            >
              <ChevronRight className="w-4 h-4 stroke-[2.2]" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleJumpToToday}
            className="text-xs font-bold px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl shadow-2xs transition-all active:scale-95 inline-flex items-center gap-1.5"
          >
            <CalendarIcon className="w-3.5 h-3.5" />
            <span>Today</span>
          </button>
        </div>

      </div>

      {/* 2. Unified Minimalist Metric Strip */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-3 sm:p-4 shadow-2xs">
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

            {monthStats.holidayCount > 0 && (
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-purple-500"></span>
                <span className="text-slate-600 font-medium">Holidays:</span>
                <strong className="text-purple-700 font-bold font-mono">{monthStats.holidayCount}</strong>
              </div>
            )}
          </div>

          <div className="text-[11px] font-semibold text-slate-500">
            Monthly Attendance Rate: <span className="font-bold text-slate-900 font-mono">{monthStats.completionRate}%</span>
          </div>
        </div>
      </div>

      {/* 3. Main Split-View Grid: Calendar on Left, Inspector on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">

        {/* Left Column: Calendar Matrix */}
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

            {/* Calendar Day Cells */}
            <div className="grid grid-cols-7 gap-1.5 sm:gap-2 p-2.5 sm:p-3.5 bg-slate-50/40">
              {calendarDays.map((day) => {
                if (day.empty) {
                  return (
                    <div
                      key={day.key}
                      className="min-h-[64px] sm:min-h-[72px] rounded-xl bg-transparent"
                    />
                  );
                }
                const isSelected = day.dateStr === selectedDateStr;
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
                    className={`min-h-[64px] sm:min-h-[72px] rounded-xl p-2 flex flex-col justify-between transition-all select-none relative active:scale-95 cursor-pointer text-left ${isSelected
                      ? 'bg-slate-900 text-white shadow-md ring-2 ring-slate-900 scale-[1.02] z-10'
                      : day.isToday
                        ? 'bg-white ring-2 ring-[#DC2C2B] text-slate-900 shadow-2xs'
                        : isHoliday
                          ? 'bg-purple-50/70 border border-purple-200/80 text-purple-900 hover:bg-purple-100/60 shadow-2xs'
                          : isWeekend
                            ? 'bg-slate-100/70 border border-slate-200/50 text-slate-400 hover:bg-slate-100'
                            : isNotJoined
                              ? 'bg-slate-50/70 border border-slate-200/50 text-slate-400 hover:bg-slate-100/60'
                              : isFuture
                                ? 'bg-white/60 border border-slate-200/50 text-slate-300'
                                : 'bg-white border border-slate-200/80 hover:border-slate-300 hover:bg-slate-50/80 text-slate-800 shadow-2xs'
                      }`}
                    title={`${day.dateStr} - ${isNotJoined ? 'Not Joined (Pre-EMS)' : day.status.toUpperCase()}${isHoliday && day.holiday?.name ? ` (${day.holiday.name})` : ''}`}
                  >
                    {/* Top Row: Date Number & Today marker */}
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
                    </div>

                    {/* Middle/Bottom: Modern Clean Icon Badge (No Colored Bars) */}
                    <div className="w-full flex items-center justify-center py-0.5">
                      {isPresent && (
                        <div
                          title="Present • Shift Completed"
                          className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center transition-all ${isSelected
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
                          className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center transition-all ${isSelected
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
                          className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center transition-all ${isSelected
                            ? 'bg-sky-500 text-white shadow-xs'
                            : 'bg-sky-50 text-sky-600 border border-sky-200/90 shadow-2xs'
                            }`}
                        >
                          <Palmtree className="w-3.5 h-3.5 stroke-[2.5]" />
                        </div>
                      )}

                      {isHoliday && (
                        <div
                          title={`Holiday: ${day.holiday?.name || 'Company Holiday'}`}
                          className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center transition-all ${isSelected
                            ? 'bg-purple-600 text-white shadow-xs'
                            : 'bg-purple-50 text-purple-700 border border-purple-200/90 shadow-2xs'
                            }`}
                        >
                          <PartyPopper className="w-3.5 h-3.5 stroke-[2.2]" />
                        </div>
                      )}

                      {isAbsent && (
                        <div
                          title={day.leave ? "Absent • Loss of Pay (Unpaid Leave)" : "Absent • No Attendance Punch"}
                          className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center transition-all ${isSelected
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
                          className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center transition-all ${isSelected
                            ? 'bg-slate-700 text-slate-200 shadow-xs'
                            : 'bg-slate-50 text-slate-400 border border-slate-200/70 shadow-2xs'
                            }`}
                        >
                          <span className="text-xs font-bold leading-none select-none">—</span>
                        </div>
                      )}

                      {isWeekend && (
                        <span className="text-[10px] font-semibold text-slate-400">
                          Off
                        </span>
                      )}

                      {isFuture && (
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-200" />
                      )}
                    </div>
                  </button>
                );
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
              <span className="w-4 h-4 rounded-full bg-purple-50 text-purple-600 border border-purple-200/90 flex items-center justify-center text-[9px] shadow-2xs">
                <PartyPopper className="w-2.5 h-2.5 stroke-[2.5]" />
              </span>
              <span>Company Holiday</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-4 rounded-full bg-rose-50 text-rose-500 border border-rose-200/80 flex items-center justify-center text-[9px] shadow-2xs">
                <X className="w-2.5 h-2.5 stroke-[3]" />
              </span>
              <span>Absent</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-500 font-medium">
              <span className="w-4 h-4 rounded-full bg-slate-50 text-slate-400 border border-slate-200/80 flex items-center justify-center text-[10px] font-bold shadow-2xs">
                —
              </span>
              <span>Not Joined / Pre-EMS</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-400 font-medium">
              <span className="w-2 h-2 rounded-full bg-slate-300"></span>
              <span>Sunday (Rest Day)</span>
            </span>
          </div>

        </div>

        {/* Right Column: Daily Shift Intelligence (Inspector) */}
        <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4 sticky top-4 ring-1 ring-slate-900/[0.03] transition-all">

          {/* Card Header with Bespoke Icon & Live Status */}
          <div className="border-b border-slate-100 pb-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-slate-900 text-white flex items-center justify-center shadow-2xs shrink-0">
                  <CalendarIcon className="w-3.5 h-3.5" />
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block leading-none">
                    Shift Intelligence
                  </span>
                  <span className="text-[11px] font-semibold text-slate-700">
                    Audit Inspector
                  </span>
                </div>
              </div>

              {selectedDayInfo?.isToday && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200/90 shadow-2xs">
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
                        Paid Leave (Monthly Quota)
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
                        {selectedDayInfo.holiday?.name || 'Company Holiday'}
                      </p>
                      <p className="text-[10px] font-medium text-purple-700">
                        {selectedDayInfo.holiday?.type || 'Official Holiday'} • Excused (Not Absent)
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold bg-white text-purple-700 border border-purple-200 px-2 py-0.5 rounded-md shadow-2xs">
                    Holiday
                  </span>
                </div>
              )}

              {selectedDayInfo?.status === 'absent' && (
                <div className="space-y-2">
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
                            ? 'Leave without Pay • Exceeds 1-Day Monthly Paid Quota'
                            : 'Unexcused Absence • Scheduled Workday'}
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold bg-white text-rose-700 border border-rose-200 px-2 py-0.5 rounded-md shadow-2xs">
                      {selectedDayInfo.leave ? 'Absent (LOP)' : 'Absent'}
                    </span>
                  </div>
                  {onRequestRegularize && !selectedDayInfo.leave && (
                    <button
                      type="button"
                      onClick={() => onRequestRegularize(selectedDateStr)}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-950 text-xs font-bold transition-all shadow-2xs cursor-pointer active:scale-95"
                    >
                      <Clock className="w-3.5 h-3.5 text-amber-700" />
                      <span>Forgot to punch? Request Attendance</span>
                    </button>
                  )}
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
                    <p className="text-xs font-bold text-slate-900 leading-tight">Sunday • Rest Day</p>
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

            {/* When Attendance Exists */}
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
                    <span>Auto check-out logged at 8:00 PM shift end.</span>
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
                  onClick={() => onViewPhoto && onViewPhoto(selectedDayInfo.record._id || selectedDayInfo.record)}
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

            {/* Leave Details */}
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
                  <span className={`text-[10px] font-black px-2 py-0.5 rounded-md border shadow-2xs ${selectedDayInfo.isLeavePaid
                    ? 'bg-sky-500 text-white border-sky-600'
                    : 'bg-rose-500 text-white border-rose-600'
                    }`}>
                    {selectedDayInfo.isLeavePaid ? 'Paid Day' : 'Absent (LOP)'}
                  </span>
                </div>

                <div className="text-xs text-slate-600 space-y-1.5">
                  <p><span className="font-semibold text-slate-700">Days:</span> {selectedDayInfo.leave.daysCount || 1} day(s)</p>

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
                        ? 'This day is counted as your 1 allowed Paid Leave for the month.'
                        : 'This day exceeds the 1-day monthly paid quota and is designated as Absent (Loss of Pay).'}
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
              </div>
            )}

            {/* Holiday Notice */}
            {selectedDayInfo?.status === 'holiday' && (
              <div className="p-3.5 bg-purple-50/70 border border-purple-200/80 rounded-xl space-y-2">
                <div className="flex items-center gap-2 text-purple-950 font-bold text-xs">
                  <PartyPopper className="w-4 h-4 text-purple-600" />
                  <span>{selectedDayInfo.holiday?.name || 'Company Holiday'}</span>
                </div>
                <p className="text-xs text-purple-900/85 leading-relaxed font-medium">
                  {selectedDayInfo.holiday?.description || 'This day is designated as an official company holiday. No punch is required and it will not count against your attendance.'}
                </p>
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-purple-700 pt-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-purple-600" />
                  <span>Official Company Holiday (Zero Absence Impact)</span>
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
                  No check-in was registered for this scheduled workday.
                </p>
                <div className="pt-0.5">
                  <a
                    href="/employee/leave-request"
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#DC2C2B] hover:underline"
                  >
                    <span>Submit Regularization / Leave</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            )}

            {/* Not Joined Notice */}
            {selectedDayInfo?.status === 'not_joined' && (
              <div className="p-3 bg-slate-50/80 border border-slate-200/80 rounded-xl space-y-1">
                <div className="flex items-center gap-2 text-slate-700 font-bold text-xs">
                  <span className="w-4 h-4 rounded-full bg-slate-200 text-slate-600 flex items-center justify-center text-[10px] font-bold leading-none select-none">—</span>
                  <span>Prior to Joining Date</span>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  This date precedes the employee's official joining date or EMS launch. No attendance punch was required.
                </p>
              </div>
            )}

            {/* Unmarked Today */}
            {selectedDayInfo?.status === 'unmarked_today' && (
              <div className="p-3 bg-amber-50/80 border border-amber-200/90 rounded-xl space-y-2.5">
                <div className="flex items-center gap-2 text-amber-900 font-bold text-xs">
                  <Clock className="w-4 h-4 text-amber-600" />
                  <span>Shift Awaiting Check-In</span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed font-medium">
                  You haven't marked your attendance for today yet. Use your live camera or upload your Geo Tag photo above.
                </p>
                {onCheckInClick && (
                  <button
                    type="button"
                    onClick={onCheckInClick}
                    className="w-full btn-brand text-xs py-2 rounded-xl flex items-center justify-center gap-1.5 font-bold shadow-2xs"
                  >
                    <span>Check In Now</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* Weekend */}
            {selectedDayInfo?.status === 'weekend' && (
              <div className="p-3.5 bg-slate-50 border border-slate-200/70 rounded-xl text-center space-y-1">
                <div className="w-8 h-8 rounded-full bg-slate-200/70 text-slate-600 flex items-center justify-center mx-auto">
                  <Coffee className="w-4 h-4" />
                </div>
                <h5 className="text-xs font-bold text-slate-800 pt-0.5">Sunday Rest Day</h5>
                <p className="text-[11px] text-slate-500 font-medium">
                  Company scheduled weekly rest day. No shift punch required.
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
                  Records will be created automatically once you check in on this day.
                </p>
              </div>
            )}

          </div>

        </div>

      </div>
    </div>
  );
};

export default AttendanceSplitCalendar;
