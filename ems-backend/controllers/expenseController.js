import Expense from '../models/Expense.js';
import Employee from '../models/Employee.js';
import Attendance from '../models/Attendance.js';
import ActivityLog from '../models/ActivityLog.js';

export const DAILY_ALLOWANCE_LIMIT = 300;
export const ADVANCE_MONTHLY_MAX_COUNT = 2;
export const ADVANCE_MONTHLY_MAX_AMOUNT = 5000;
export const ADVANCE_SINGLE_MAX_AMOUNT = 3000;
export const ADVANCE_NOTICE_DAYS = 2;
export const ADVANCE_MIN_ATTENDANCE_PERCENT = 80; // strictly above 80%

const startOfDay = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

const addDays = (d, days) => {
  const x = startOfDay(d);
  x.setDate(x.getDate() + days);
  return x;
};

const formatDateShort = (d) => {
  const x = new Date(d);
  if (Number.isNaN(x.getTime())) return '';
  return x.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const getMonthBounds = (refDate = new Date()) => {
  const y = refDate.getFullYear();
  const m = refDate.getMonth();
  const start = new Date(y, m, 1, 0, 0, 0, 0);
  const end = new Date(y, m + 1, 0, 23, 59, 59, 999);
  const prefix = `${y}-${String(m + 1).padStart(2, '0')}`;
  return { start, end, prefix, year: y, month: m };
};

const countWorkingDaysUpToToday = (refDate = new Date()) => {
  const y = refDate.getFullYear();
  const m = refDate.getMonth();
  const lastDay = refDate.getDate();
  let workingDays = 0;
  for (let day = 1; day <= lastDay; day++) {
    const cur = new Date(y, m, day);
    if (cur.getDay() !== 0) workingDays += 1; // exclude Sunday
  }
  return Math.max(1, workingDays);
};

export const getEmployeeAdvancePolicy = async (employeeId, refDate = new Date()) => {
  const { start, end, prefix } = getMonthBounds(refDate);

  // 1. Attendance percentage for current month (Present / Checked Out / Regularized)
  const attendanceRecords = await Attendance.find({
    employee: employeeId,
    date: new RegExp(`^${prefix}-`),
    status: { $in: ['Present', 'Checked Out', 'Regularized'] }
  })
    .select('date')
    .lean();

  const presentDates = new Set(attendanceRecords.map((a) => a.date));
  const presentDays = presentDates.size;
  const workingDaysSoFar = countWorkingDaysUpToToday(refDate);
  const attendancePercent = Math.min(100, Math.round((presentDays / workingDaysSoFar) * 100));
  const attendanceEligible = attendancePercent > ADVANCE_MIN_ATTENDANCE_PERCENT;

  // 2. Monthly advance claims (exclude Rejected)
  const monthlyAdvances = await Expense.find({
    employee: employeeId,
    category: 'Advance',
    status: { $ne: 'Rejected' },
    createdAt: { $gte: start, $lte: end }
  })
    .select('amount status createdAt requiredDate')
    .lean();

  const monthlyAdvanceCount = monthlyAdvances.length;
  const monthlyAdvanceUsed = monthlyAdvances.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const monthlyAdvanceRemaining = Math.max(0, ADVANCE_MONTHLY_MAX_AMOUNT - monthlyAdvanceUsed);
  const minRequiredDate = addDays(refDate, ADVANCE_NOTICE_DAYS);

  return {
    dailyAllowanceLimit: DAILY_ALLOWANCE_LIMIT,
    advanceMonthlyMaxCount: ADVANCE_MONTHLY_MAX_COUNT,
    advanceMonthlyMaxAmount: ADVANCE_MONTHLY_MAX_AMOUNT,
    advanceSingleMaxAmount: ADVANCE_SINGLE_MAX_AMOUNT,
    advanceNoticeDays: ADVANCE_NOTICE_DAYS,
    advanceMinAttendancePercent: ADVANCE_MIN_ATTENDANCE_PERCENT,
    presentDays,
    workingDaysSoFar,
    attendancePercent,
    attendanceEligible,
    monthlyAdvanceCount,
    monthlyAdvanceRemainingCount: Math.max(0, ADVANCE_MONTHLY_MAX_COUNT - monthlyAdvanceCount),
    monthlyAdvanceUsed,
    monthlyAdvanceRemaining,
    minRequiredDate: minRequiredDate.toISOString().split('T')[0],
    canRequestAdvance:
      attendanceEligible &&
      monthlyAdvanceCount < ADVANCE_MONTHLY_MAX_COUNT &&
      monthlyAdvanceRemaining > 0
  };
};

const attachAdvanceWaitMeta = (item) => {
  if (item.category !== 'Advance') return item;
  const today = startOfDay(new Date());
  const requestedAt = item.createdAt ? startOfDay(item.createdAt) : today;
  const eligibleByCreated = addDays(requestedAt, ADVANCE_NOTICE_DAYS);
  const eligibleByReqDate = item.requiredDate ? startOfDay(item.requiredDate) : eligibleByCreated;
  const advanceEligibleDate = eligibleByReqDate > eligibleByCreated ? eligibleByReqDate : eligibleByCreated;
  const diffMs = advanceEligibleDate.getTime() - today.getTime();
  const waitDaysLeft = diffMs > 0 ? Math.ceil(diffMs / (1000 * 60 * 60 * 24)) : 0;

  return {
    ...item,
    advanceEligibleDate,
    waitDaysLeft,
    isAdvanceReady: waitDaysLeft === 0
  };
};

// @desc    Get expense & advance policy status for logged-in employee
// @route   GET /api/expenses/policy
// @access  Private/Employee
export const getExpensePolicy = async (req, res) => {
  try {
    const policy = await getEmployeeAdvancePolicy(req.user._id);
    res.json(policy);
  } catch (error) {
    console.error('Get Expense Policy Error:', error);
    res.status(500).json({ message: 'Failed to load expense policy.' });
  }
};

// @desc    Get logged in employee's expenses + summary
// @route   GET /api/expenses/my
// @access  Private/Employee
export const getMyExpenses = async (req, res) => {
  try {
    const [rawExpenses, policy] = await Promise.all([
      Expense.find({ employee: req.user._id })
        .sort({ createdAt: -1 })
        .lean(),
      getEmployeeAdvancePolicy(req.user._id)
    ]);

    const expenses = rawExpenses.map(attachAdvanceWaitMeta);

    const summary = {
      totalClaimed: expenses.reduce((sum, item) => sum + (item.amount || 0), 0),
      approvedAmount: expenses
        .filter((item) => item.status === 'Approved' || item.status === 'Paid')
        .reduce((sum, item) => sum + (item.amount || 0), 0),
      pendingAmount: expenses
        .filter((item) => item.status === 'Pending')
        .reduce((sum, item) => sum + (item.amount || 0), 0),
      reimbursedAmount: expenses
        .filter((item) => item.status === 'Paid')
        .reduce((sum, item) => sum + (item.amount || 0), 0),
      pendingCount: expenses.filter((item) => item.status === 'Pending').length,
      approvedCount: expenses.filter((item) => item.status === 'Approved').length,
      paidCount: expenses.filter((item) => item.status === 'Paid').length,
      rejectedCount: expenses.filter((item) => item.status === 'Rejected').length
    };

    res.json({ expenses, summary, policy });
  } catch (error) {
    console.error('Get My Expenses Error:', error);
    res.status(500).json({ message: 'Server error retrieving expenses.' });
  }
};

// @desc    Create a new expense claim
// @route   POST /api/expenses
// @access  Private/Employee
export const createExpense = async (req, res) => {
  try {
    const { title, category, amount, expenseDate, requiredDate, description, receiptUrl } = req.body;
    const claimCategory = category || 'Other';
    const claimAmount = Number(amount);

    if (!title || !title.trim()) {
      return res.status(400).json({ message: 'Expense title / purpose is required.' });
    }

    if (!claimAmount || Number.isNaN(claimAmount) || claimAmount <= 0) {
      return res.status(400).json({ message: 'A valid expense amount is required.' });
    }

    const parsedExpenseDate = expenseDate ? new Date(expenseDate) : new Date();
    let parsedRequiredDate;

    // Daily Allowance Validation (Max ₹300/day, once per day)
    if (claimCategory === 'Daily Allowance') {
      if (claimAmount > DAILY_ALLOWANCE_LIMIT) {
        return res.status(400).json({
          message: `Daily Allowance limit is ₹${DAILY_ALLOWANCE_LIMIT} per day.`
        });
      }

      const dayStart = startOfDay(parsedExpenseDate);
      const dayEnd = new Date(dayStart);
      dayEnd.setHours(23, 59, 59, 999);

      const alreadyClaimed = await Expense.findOne({
        employee: req.user._id,
        category: 'Daily Allowance',
        status: { $ne: 'Rejected' },
        expenseDate: { $gte: dayStart, $lte: dayEnd }
      }).lean();

      if (alreadyClaimed) {
        return res.status(400).json({
          message: `You already claimed Daily Allowance for ${formatDateShort(parsedExpenseDate)} (max ₹${DAILY_ALLOWANCE_LIMIT}/day).`
        });
      }
    }

    // Advance Validation (attendance > 80%, 2 times/month, ₹3000 max single, ₹5000 max monthly, 2 days notice)
    if (claimCategory === 'Advance') {
      const policy = await getEmployeeAdvancePolicy(req.user._id);

      if (!policy.attendanceEligible) {
        return res.status(400).json({
          message: `Advance requires attendance above ${ADVANCE_MIN_ATTENDANCE_PERCENT}%. Your current attendance is ${policy.attendancePercent}% (${policy.presentDays}/${policy.workingDaysSoFar} working days).`
        });
      }

      if (policy.monthlyAdvanceCount >= ADVANCE_MONTHLY_MAX_COUNT) {
        return res.status(400).json({
          message: `Advance can only be claimed ${ADVANCE_MONTHLY_MAX_COUNT} times per month. You have already used ${policy.monthlyAdvanceCount}/${ADVANCE_MONTHLY_MAX_COUNT} this month.`
        });
      }

      if (claimAmount > ADVANCE_SINGLE_MAX_AMOUNT) {
        return res.status(400).json({
          message: `Maximum limit for a single Advance request is ₹${ADVANCE_SINGLE_MAX_AMOUNT.toLocaleString('en-IN')}.`
        });
      }

      if (policy.monthlyAdvanceUsed + claimAmount > ADVANCE_MONTHLY_MAX_AMOUNT) {
        return res.status(400).json({
          message: `Monthly Advance limit is ₹${ADVANCE_MONTHLY_MAX_AMOUNT.toLocaleString('en-IN')}. You have ₹${policy.monthlyAdvanceRemaining.toLocaleString('en-IN')} remaining this month.`
        });
      }

      const today = startOfDay(new Date());
      const minDate = addDays(today, ADVANCE_NOTICE_DAYS);
      parsedRequiredDate = requiredDate ? startOfDay(new Date(requiredDate)) : minDate;

      if (Number.isNaN(parsedRequiredDate.getTime()) || parsedRequiredDate < minDate) {
        return res.status(400).json({
          message: `Advance must be requested at least ${ADVANCE_NOTICE_DAYS} days in advance. Please select ${formatDateShort(minDate)} or later.`
        });
      }
    }

    const expense = await Expense.create({
      employee: req.user._id,
      title: title.trim(),
      category: claimCategory,
      amount: claimAmount,
      expenseDate: parsedExpenseDate,
      ...(parsedRequiredDate ? { requiredDate: parsedRequiredDate } : {}),
      description: description ? description.trim() : '',
      receiptUrl: receiptUrl || '',
      status: 'Pending'
    });

    // Log Activity
    try {
      await ActivityLog.create({
        action: 'SUBMIT_EXPENSE',
        performedBy: `Employee: ${req.user.name} (${req.user.employeeId})`,
        employeeId: req.user._id,
        description: `Submitted ${claimCategory} claim of ₹${claimAmount.toLocaleString('en-IN')} for "${title.trim()}".`
      });
    } catch (logErr) {
      console.error('Activity Log Error:', logErr);
    }

    const enriched = attachAdvanceWaitMeta(expense.toObject());
    res.status(201).json({
      message:
        claimCategory === 'Advance' && enriched.waitDaysLeft > 0
          ? `Advance request submitted! Wait ${enriched.waitDaysLeft} day(s) for approval (eligible on ${formatDateShort(enriched.advanceEligibleDate)}).`
          : 'Expense claim submitted successfully!',
      expense: enriched
    });
  } catch (error) {
    console.error('Create Expense Error:', error);
    res.status(500).json({ message: 'Failed to submit expense claim.' });
  }
};

// @desc    Delete / Cancel a pending expense
// @route   DELETE /api/expenses/:id
// @access  Private
export const deleteExpense = async (req, res) => {
  try {
    const expense = await Expense.findById(req.params.id);

    if (!expense) {
      return res.status(404).json({ message: 'Expense record not found.' });
    }

    const isAdmin = req.user.role === 'admin';
    if (!isAdmin && expense.employee.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to delete this expense.' });
    }

    if (!isAdmin && expense.status !== 'Pending') {
      return res.status(400).json({ message: 'Only pending expenses can be cancelled.' });
    }

    await Expense.findByIdAndDelete(req.params.id);

    res.json({ message: 'Expense claim cancelled successfully.' });
  } catch (error) {
    console.error('Delete Expense Error:', error);
    res.status(500).json({ message: 'Failed to delete expense.' });
  }
};

// @desc    Get all expenses (Admin)
// @route   GET /api/expenses
// @access  Private/Admin
export const getAllExpenses = async (req, res) => {
  try {
    const { status, category } = req.query;
    const filter = {};

    if (status && status !== 'All') {
      filter.status = status;
    }
    if (category && category !== 'All') {
      filter.category = category;
    }

    const rawExpenses = await Expense.find(filter)
      .sort({ createdAt: -1 })
      .populate('employee', 'name employeeId department designation profilePhoto email phone')
      .populate('reviewedBy', 'name email')
      .lean();

    const expenses = rawExpenses.map(attachAdvanceWaitMeta);

    const summary = {
      totalClaimed: expenses.reduce((sum, item) => sum + (item.amount || 0), 0),
      pendingCount: expenses.filter((item) => item.status === 'Pending').length,
      approvedCount: expenses.filter((item) => item.status === 'Approved').length,
      paidCount: expenses.filter((item) => item.status === 'Paid').length,
      rejectedCount: expenses.filter((item) => item.status === 'Rejected').length
    };

    res.json({ expenses, summary });
  } catch (error) {
    console.error('Get All Expenses Error:', error);
    res.status(500).json({ message: 'Server error fetching expenses.' });
  }
};

// @desc    Update expense status (Approve, Reject, Pay)
// @route   PUT /api/expenses/:id/status
// @access  Private/Admin
export const updateExpenseStatus = async (req, res) => {
  try {
    let { status, adminRemarks } = req.body;

    if (typeof status === 'string') {
      const s = status.trim().toLowerCase();
      if (s === 'approve' || s === 'approved') status = 'Approved';
      else if (s === 'reject' || s === 'rejected') status = 'Rejected';
      else if (s === 'paid' || s === 'pay') status = 'Paid';
      else if (s === 'pending') status = 'Pending';
    }

    if (!['Pending', 'Approved', 'Rejected', 'Paid'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status provided.' });
    }

    const expense = await Expense.findById(req.params.id).populate('employee', 'name employeeId');

    if (!expense) {
      return res.status(404).json({ message: 'Expense record not found.' });
    }

    // Enforce 2-day waiting period before Admin can Approve or Pay an Advance
    if (expense.category === 'Advance' && (status === 'Approved' || status === 'Paid')) {
      const meta = attachAdvanceWaitMeta(expense.toObject());
      if (meta.waitDaysLeft > 0) {
        return res.status(400).json({
          message: `Advance waiting period not completed. Please wait ${meta.waitDaysLeft} more day(s) (eligible on ${formatDateShort(meta.advanceEligibleDate)}).`
        });
      }
    }

    expense.status = status;
    if (adminRemarks !== undefined) expense.adminRemarks = adminRemarks.trim();
    expense.reviewedBy = req.user._id;
    expense.reviewedAt = new Date();

    if (status === 'Paid') {
      expense.paidAt = new Date();
    }

    await expense.save();

    ActivityLog.create({
      action: `EXPENSE_${status.toUpperCase()}`,
      performedBy: `${req.user.role === 'admin' ? 'Admin' : 'Accounts'}: ${req.user.name}`,
      employeeId: expense.employee?._id,
      description: `Marked ${expense.category} "₹${expense.amount} - ${expense.title}" as ${status}.${adminRemarks ? ` Remarks: ${adminRemarks}` : ''}`
    }).catch((logErr) => console.error('Activity Log Error:', logErr));

    return res.json({ message: `Expense marked as ${status}!`, expense: attachAdvanceWaitMeta(expense.toObject()) });
  } catch (error) {
    console.error('Update Expense Status Error:', error);
    return res.status(500).json({ message: 'Failed to update expense status.' });
  }
};
