import Leave from '../models/Leave.js';
import Employee from '../models/Employee.js';
import ActivityLog from '../models/ActivityLog.js';

// Helper to generate dates array from start to end (inclusive)
export const getDatesRangeArray = (start, end) => {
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

// Helper to enrich a leave record with 1-paid-leave monthly quota breakdown
export const enrichLeaveWithPayBreakdown = (leave) => {
  if (!leave) return leave;
  const l = typeof leave.toObject === 'function' ? leave.toObject() : { ...leave };

  const allDates = getDatesRangeArray(l.startDate, l.endDate);
  const totalDays = l.daysCount || allDates.length || 1;
  const isExplicitUnpaid = l.leaveType === 'Loss of Pay (Unpaid)' || l.leaveType === 'Unpaid Leave';

  if (isExplicitUnpaid) {
    l.paidDaysCount = 0;
    l.unpaidDaysCount = totalDays;
    l.paidDates = [];
    l.unpaidDates = allDates;
    return l;
  }

  // If already customized by admin
  if (l.adminCustomizedPay && (Array.isArray(l.paidDates) || Array.isArray(l.unpaidDates))) {
    l.paidDaysCount = typeof l.paidDaysCount === 'number' ? l.paidDaysCount : (l.paidDates?.length || 1);
    l.unpaidDaysCount = typeof l.unpaidDaysCount === 'number' ? l.unpaidDaysCount : (l.unpaidDates?.length || 0);
    l.paidDates = Array.isArray(l.paidDates) ? l.paidDates : allDates.slice(0, l.paidDaysCount);
    l.unpaidDates = Array.isArray(l.unpaidDates) ? l.unpaidDates : allDates.slice(l.paidDaysCount);
    return l;
  }

  // Default Company Policy: Exactly 1 Paid Leave per month quota
  const paidCount = typeof l.paidDaysCount === 'number' && l.adminCustomizedPay 
    ? l.paidDaysCount 
    : Math.min(totalDays, 1);
  const unpaidCount = Math.max(0, totalDays - paidCount);

  l.paidDaysCount = paidCount;
  l.unpaidDaysCount = unpaidCount;
  l.paidDates = Array.isArray(l.paidDates) && l.paidDates.length > 0 ? l.paidDates : allDates.slice(0, paidCount);
  l.unpaidDates = Array.isArray(l.unpaidDates) && l.unpaidDates.length > 0 ? l.unpaidDates : allDates.slice(paidCount);

  return l;
};

// Calculate days between two dates inclusive
const calculateDays = (start, end, isHalfDay) => {
  if (isHalfDay) return 0.5;
  const s = new Date(start);
  const e = new Date(end);
  const diffTime = Math.abs(e - s);
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
  return diffDays > 0 ? diffDays : 1;
};

// @desc    Get logged in employee's leave requests & annual balances
// @route   GET /api/leaves/my
// @access  Private/Employee
export const getMyLeaves = async (req, res) => {
  try {
    const rawLeaves = await Leave.find({ employee: req.user._id })
      .sort({ createdAt: -1 })
      .lean();

    const leaves = rawLeaves.map(enrichLeaveWithPayBreakdown);

    // Standard Annual Quotas
    const currentYear = new Date().getFullYear();
    const startOfYear = new Date(currentYear, 0, 1);
    const endOfYear = new Date(currentYear, 11, 31, 23, 59, 59);

    // Filter approved leaves in current year
    const approvedThisYear = leaves.filter(l => 
      l.status === 'Approved' && 
      new Date(l.startDate) >= startOfYear && 
      new Date(l.startDate) <= endOfYear
    );

    const now = new Date();
    const currentMonth = now.getMonth();
    const startOfMonth = new Date(currentYear, currentMonth, 1);
    const endOfMonth = new Date(currentYear, currentMonth + 1, 0, 23, 59, 59);

    // Leaves in current calendar month
    const approvedThisMonth = approvedThisYear.filter(l =>
      new Date(l.startDate) >= startOfMonth &&
      new Date(l.startDate) <= endOfMonth
    );

    // 1. Monthly Paid Leave: 1 day per month entitlement
    const paidLeavesThisMonth = approvedThisMonth
      .filter(l => l.leaveType === 'Paid Leave' || l.leaveType === 'Half-Day Paid Leave' || l.leaveType === 'Casual Leave')
      .reduce((sum, l) => sum + (Number(l.paidDaysCount) || 1), 0);
    const monthlyPaidTotal = 1;
    const monthlyPaidAvailable = Math.max(0, monthlyPaidTotal - paidLeavesThisMonth);

    // 2. Annual Paid Leave: 12 days per year total (1 credited per month)
    const paidLeavesThisYear = approvedThisYear
      .filter(l => l.leaveType === 'Paid Leave' || l.leaveType === 'Half-Day Paid Leave' || l.leaveType === 'Casual Leave' || l.leaveType === 'Earned Leave')
      .reduce((sum, l) => sum + (Number(l.paidDaysCount) || 1), 0);
    const annualPaidTotal = 12;
    const annualPaidAvailable = Math.max(0, annualPaidTotal - paidLeavesThisYear);

    // 3. Emergency Leaves availed
    const emergencyLeavesThisYear = approvedThisYear
      .filter(l => l.leaveType === 'Emergency Leave')
      .reduce((sum, l) => sum + (Number(l.daysCount) || 1), 0);

    // 4. Loss of Pay (Unpaid / LOP)
    const lopLeavesThisYear = approvedThisYear
      .filter(l => l.leaveType === 'Loss of Pay (Unpaid)' || l.leaveType === 'Unpaid Leave')
      .reduce((sum, l) => sum + (Number(l.daysCount) || 1), 0);

    const balances = [
      {
        id: 'monthly_paid',
        type: 'Paid Leave (This Month)',
        total: monthlyPaidTotal,
        used: paidLeavesThisMonth,
        available: monthlyPaidAvailable,
        unit: 'day',
        policyNote: '1 paid leave entitled per month'
      },
      {
        id: 'annual_paid',
        type: 'Paid Leave (Annual)',
        total: annualPaidTotal,
        used: paidLeavesThisYear,
        available: annualPaidAvailable,
        unit: 'days',
        policyNote: '12 days total per year (1/month)'
      },
      {
        id: 'emergency_leave',
        type: 'Emergency Leave',
        total: null,
        used: emergencyLeavesThisYear,
        available: emergencyLeavesThisYear,
        unit: 'days',
        policyNote: 'Manager notice & proof required'
      },
      {
        id: 'loss_of_pay',
        type: 'Loss of Pay (LOP)',
        total: null,
        used: lopLeavesThisYear,
        available: lopLeavesThisYear,
        unit: 'days',
        policyNote: 'Leaves without permission / extra'
      }
    ];

    const summary = {
      totalApplications: leaves.length,
      pendingCount: leaves.filter(l => l.status === 'Pending').length,
      approvedCount: leaves.filter(l => l.status === 'Approved').length,
      rejectedCount: leaves.filter(l => l.status === 'Rejected').length,
      totalDaysTaken: approvedThisYear.reduce((sum, l) => sum + (Number(l.daysCount) || 1), 0),
      currentMonthName: now.toLocaleString('en-IN', { month: 'long' }),
      balances
    };

    res.json({ leaves, summary });
  } catch (error) {
    console.error('Get My Leaves Error:', error);
    res.status(500).json({ message: 'Server error retrieving leaves.' });
  }
};

// @desc    Submit a new leave application
// @route   POST /api/leaves
// @access  Private/Employee
export const createLeave = async (req, res) => {
  try {
    const { 
      leaveType, 
      startDate, 
      endDate, 
      isHalfDay, 
      halfDayPeriod, 
      reason, 
      emergencyContact, 
      documentUrl 
    } = req.body;

    if (!leaveType) {
      return res.status(400).json({ message: 'Leave type is required.' });
    }

    if (!startDate || !endDate) {
      return res.status(400).json({ message: 'Start date and end date are required.' });
    }

    if (!reason || !reason.trim()) {
      return res.status(400).json({ message: 'Reason for leave is required.' });
    }

    const start = new Date(startDate);
    const end = new Date(endDate);

    if (end < start) {
      return res.status(400).json({ message: 'End date cannot be earlier than start date.' });
    }

    const daysCount = calculateDays(start, end, Boolean(isHalfDay));
    const allDates = getDatesRangeArray(start, end);
    const isExplicitUnpaid = leaveType === 'Loss of Pay (Unpaid)' || leaveType === 'Unpaid Leave';

    // 1 paid leave entitled per month policy
    const paidDaysCount = isExplicitUnpaid ? 0 : Math.min(daysCount, 1);
    const unpaidDaysCount = isExplicitUnpaid ? daysCount : Math.max(0, daysCount - 1);
    const paidDates = isExplicitUnpaid ? [] : allDates.slice(0, 1);
    const unpaidDates = isExplicitUnpaid ? allDates : allDates.slice(1);

    const leave = await Leave.create({
      employee: req.user._id,
      leaveType,
      startDate: start,
      endDate: end,
      daysCount,
      paidDaysCount,
      unpaidDaysCount,
      paidDates,
      unpaidDates,
      isHalfDay: Boolean(isHalfDay),
      halfDayPeriod: isHalfDay ? (halfDayPeriod || 'First Half') : 'None',
      reason: reason.trim(),
      emergencyContact: emergencyContact ? emergencyContact.trim() : '',
      documentUrl: documentUrl || '',
      status: 'Pending'
    });

    // Log Activity
    try {
      await ActivityLog.create({
        action: 'APPLY_LEAVE',
        performedBy: `Employee: ${req.user.name} (${req.user.employeeId})`,
        employeeId: req.user._id,
        description: `Applied for ${daysCount} day(s) ${leaveType} from ${start.toISOString().split('T')[0]} to ${end.toISOString().split('T')[0]}.`
      });
    } catch (logErr) {
      console.error('Activity Log Error:', logErr);
    }

    res.status(201).json({ message: 'Leave request submitted successfully!', leave });
  } catch (error) {
    console.error('Create Leave Error:', error);
    res.status(500).json({ message: 'Failed to submit leave application.' });
  }
};

// @desc    Cancel / Withdraw pending leave application
// @route   DELETE /api/leaves/:id
// @access  Private
export const deleteLeave = async (req, res) => {
  try {
    const leave = await Leave.findById(req.params.id);

    if (!leave) {
      return res.status(404).json({ message: 'Leave record not found.' });
    }

    const isAdmin = req.user.role === 'admin';
    if (!isAdmin && leave.employee.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to withdraw this leave.' });
    }

    if (!isAdmin && leave.status !== 'Pending') {
      return res.status(400).json({ message: 'Only pending leave requests can be cancelled.' });
    }

    await Leave.findByIdAndDelete(req.params.id);

    res.json({ message: 'Leave request cancelled successfully.' });
  } catch (error) {
    console.error('Delete Leave Error:', error);
    res.status(500).json({ message: 'Failed to delete leave request.' });
  }
};

// @desc    Get all leave applications (Admin)
// @route   GET /api/leaves
// @access  Private/Admin
export const getAllLeaves = async (req, res) => {
  try {
    const { status, leaveType } = req.query;
    const filter = {};

    if (status && status !== 'All') {
      filter.status = status;
    }
    if (leaveType && leaveType !== 'All') {
      filter.leaveType = leaveType;
    }

    const leaves = await Leave.find(filter)
      .sort({ createdAt: -1 })
      .populate('employee', 'name employeeId department designation profilePhoto email phone')
      .populate('reviewedBy', 'name email')
      .lean();

    const enrichedLeaves = leaves.map(enrichLeaveWithPayBreakdown);

    const summary = {
      totalApplications: enrichedLeaves.length,
      pendingCount: enrichedLeaves.filter(l => l.status === 'Pending').length,
      approvedCount: enrichedLeaves.filter(l => l.status === 'Approved').length,
      rejectedCount: enrichedLeaves.filter(l => l.status === 'Rejected').length,
    };

    res.json({ leaves: enrichedLeaves, summary });
  } catch (error) {
    console.error('Get All Leaves Error:', error);
    res.status(500).json({ message: 'Server error fetching leave records.' });
  }
};

// @desc    Update leave status (Approve / Reject)
// @route   PUT /api/leaves/:id/status
// @access  Private/Admin
export const updateLeaveStatus = async (req, res) => {
  try {
    let { status, adminRemarks } = req.body;

    // Normalize status to handle verb/noun forms and casing robustly
    if (typeof status === 'string') {
      const s = status.trim().toLowerCase();
      if (s === 'approve' || s === 'approved') status = 'Approved';
      else if (s === 'reject' || s === 'rejected') status = 'Rejected';
      else if (s === 'cancel' || s === 'cancelled' || s === 'canceled') status = 'Cancelled';
      else if (s === 'pending') status = 'Pending';
    }

    if (!['Pending', 'Approved', 'Rejected', 'Cancelled'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status provided.' });
    }

    const leave = await Leave.findById(req.params.id).populate('employee', 'name employeeId');

    if (!leave) {
      return res.status(404).json({ message: 'Leave request not found.' });
    }

    leave.status = status;
    if (adminRemarks !== undefined) leave.adminRemarks = adminRemarks.trim();
    leave.reviewedBy = req.user._id;
    leave.reviewedAt = new Date();

    await leave.save();

    // Log Activity asynchronously (non-blocking for high speed)
    ActivityLog.create({
      action: `LEAVE_${status.toUpperCase()}`,
      performedBy: `Admin: ${req.user.name}`,
      employeeId: leave.employee?._id,
      description: `Marked ${leave.employee?.name}'s leave (${leave.daysCount} days, ${leave.leaveType}) as ${status}.${adminRemarks ? ` Remarks: ${adminRemarks}` : ''}`
    }).catch(logErr => console.error('Activity Log Error:', logErr));

    const enriched = enrichLeaveWithPayBreakdown(leave);
    return res.json({ message: `Leave request ${status.toLowerCase()} successfully!`, leave: enriched });
  } catch (error) {
    console.error('Update Leave Status Error:', error);
    return res.status(500).json({ message: 'Failed to update leave request.' });
  }
};

// @desc    Update paid vs unpaid days allocation for a leave (Admin)
// @route   PUT /api/leaves/:id/pay-allocation
// @access  Private/Admin
export const updateLeavePayAllocation = async (req, res) => {
  try {
    const { paidDaysCount, unpaidDaysCount, paidDates, unpaidDates, toggleDate, adminRemarks } = req.body;
    const leave = await Leave.findById(req.params.id).populate('employee', 'name employeeId');

    if (!leave) {
      return res.status(404).json({ message: 'Leave record not found.' });
    }

    const allDates = getDatesRangeArray(leave.startDate, leave.endDate);

    // If Admin is toggling a specific date between Paid and Unpaid
    if (toggleDate) {
      let currentPaidDates = Array.isArray(leave.paidDates) && leave.paidDates.length > 0 
        ? [...leave.paidDates] 
        : allDates.slice(0, Math.min(leave.daysCount, 1));
      let currentUnpaidDates = Array.isArray(leave.unpaidDates) && leave.unpaidDates.length > 0 
        ? [...leave.unpaidDates] 
        : allDates.slice(Math.min(leave.daysCount, 1));

      const isCurrentlyPaid = currentPaidDates.includes(toggleDate);

      if (isCurrentlyPaid) {
        // Switch to unpaid
        currentPaidDates = currentPaidDates.filter(d => d !== toggleDate);
        if (!currentUnpaidDates.includes(toggleDate)) currentUnpaidDates.push(toggleDate);
      } else {
        // Switch to paid
        currentUnpaidDates = currentUnpaidDates.filter(d => d !== toggleDate);
        if (!currentPaidDates.includes(toggleDate)) currentPaidDates.push(toggleDate);
      }

      leave.paidDates = currentPaidDates;
      leave.unpaidDates = currentUnpaidDates;
      leave.paidDaysCount = currentPaidDates.length;
      leave.unpaidDaysCount = currentUnpaidDates.length;
      leave.adminCustomizedPay = true;
    } else {
      if (Array.isArray(paidDates)) leave.paidDates = paidDates;
      if (Array.isArray(unpaidDates)) leave.unpaidDates = unpaidDates;

      if (paidDaysCount !== undefined) {
        const pCount = Math.max(0, Math.min(leave.daysCount || 1, Number(paidDaysCount)));
        leave.paidDaysCount = pCount;
        leave.unpaidDaysCount = Math.max(0, (leave.daysCount || 1) - pCount);
        leave.paidDates = allDates.slice(0, pCount);
        leave.unpaidDates = allDates.slice(pCount);
      }
      leave.adminCustomizedPay = true;
    }

    if (adminRemarks !== undefined) leave.adminRemarks = adminRemarks.trim();
    leave.reviewedBy = req.user._id;
    leave.reviewedAt = new Date();

    await leave.save();

    // Log Activity
    ActivityLog.create({
      action: 'UPDATE_LEAVE_PAY_ALLOCATION',
      performedBy: `Admin: ${req.user.name}`,
      employeeId: leave.employee?._id,
      description: `Updated pay breakdown for ${leave.employee?.name}'s leave: ${leave.paidDaysCount} Paid Day(s), ${leave.unpaidDaysCount} Unpaid (LOP) Day(s).`
    }).catch(err => console.error(err));

    const enriched = enrichLeaveWithPayBreakdown(leave);
    return res.json({ 
      message: `Leave pay allocation updated: ${leave.paidDaysCount} Paid Day(s), ${leave.unpaidDaysCount} Unpaid (LOP) Day(s).`,
      leave: enriched 
    });
  } catch (error) {
    console.error('Update Leave Pay Allocation Error:', error);
    return res.status(500).json({ message: 'Failed to update leave pay allocation.' });
  }
};

