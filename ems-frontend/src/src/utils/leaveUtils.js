/**
 * Leave Policy & Pay Allocation Utilities for The SM Groups EMS
 * Company Policy: Exactly 1 Paid Leave entitled per month.
 * Any additional leave days in a month are designated as Absent (Loss of Pay / LOP),
 * unless explicitly customized or approved as paid by Admin.
 */

// Generate array of YYYY-MM-DD date strings between start and end inclusive
export const getDatesRangeArray = (start, end) => {
  if (!start || !end) return [];
  const dates = [];
  const cur = new Date(start);
  const e = new Date(end);
  while (cur <= e) {
    const y = cur.getFullYear();
    const m = String(cur.getMonth() + 1).padStart(2, '0');
    const d = String(cur.getDate()).padStart(2, '0');
    dates.push(`${y}-${m}-${d}`);
    cur.setDate(cur.getDate() + 1);
  }
  return dates;
};

/**
 * Determine whether a specific date (YYYY-MM-DD) for an approved leave is Paid or Absent (Loss of Pay)
 */
export const getLeaveDayPayStatus = (leave, dateStr) => {
  if (!leave) {
    return { isPaid: false, label: 'Absent (Loss of Pay)', tag: 'Absent (LOP)' };
  }

  // 1. Explicit Unpaid Leave types
  if (leave.leaveType === 'Loss of Pay (Unpaid)' || leave.leaveType === 'Unpaid Leave') {
    return { isPaid: false, label: 'Absent (Loss of Pay)', tag: 'Absent (LOP)' };
  }

  // 2. Explicit Admin custom-allocated dates
  if (Array.isArray(leave.unpaidDates) && leave.unpaidDates.includes(dateStr)) {
    return { isPaid: false, label: 'Absent (Loss of Pay)', tag: 'Absent (LOP)' };
  }
  if (Array.isArray(leave.paidDates) && leave.paidDates.includes(dateStr)) {
    return { isPaid: true, label: 'Paid Leave', tag: 'Paid Leave' };
  }

  // 3. Range-based order: Default 1 paid leave per monthly entitlement
  const allDates = getDatesRangeArray(leave.startDate, leave.endDate);
  const paidCount = typeof leave.paidDaysCount === 'number' ? leave.paidDaysCount : 1;
  const dayIndex = allDates.indexOf(dateStr);

  if (dayIndex !== -1 && dayIndex < paidCount) {
    return { isPaid: true, label: 'Paid Leave (Monthly Quota)', tag: 'Paid Leave' };
  } else {
    return { isPaid: false, label: 'Absent (Loss of Pay)', tag: 'Absent (LOP)' };
  }
};

/**
 * Compute monthly leave stats for a single employee (Total Leaves, Paid Days, Unpaid Days)
 */
export const computeEmployeeMonthlyLeaveStats = (calendarDays = []) => {
  let totalLeaveCount = 0;
  let paidDays = 0;
  let unpaidDays = 0;

  (calendarDays || []).forEach(day => {
    if (day.empty || day.isFuture) return;
    if (day.status === 'leave') {
      totalLeaveCount++;
      paidDays++;
    } else if (day.status === 'absent' && (day.leave || day.empLeave)) {
      unpaidDays++;
    }
  });

  return {
    totalLeaveCount,
    paidDays,
    unpaidDays
  };
};


