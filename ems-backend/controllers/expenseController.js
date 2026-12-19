import Expense from '../models/Expense.js';
import Employee from '../models/Employee.js';
import ActivityLog from '../models/ActivityLog.js';

// @desc    Get logged in employee's expenses + summary
// @route   GET /api/expenses/my
// @access  Private/Employee
export const getMyExpenses = async (req, res) => {
  try {
    const expenses = await Expense.find({ employee: req.user._id })
      .sort({ createdAt: -1 })
      .lean();

    const summary = {
      totalClaimed: expenses.reduce((sum, item) => sum + (item.amount || 0), 0),
      approvedAmount: expenses
        .filter(item => item.status === 'Approved' || item.status === 'Paid')
        .reduce((sum, item) => sum + (item.amount || 0), 0),
      pendingAmount: expenses
        .filter(item => item.status === 'Pending')
        .reduce((sum, item) => sum + (item.amount || 0), 0),
      reimbursedAmount: expenses
        .filter(item => item.status === 'Paid')
        .reduce((sum, item) => sum + (item.amount || 0), 0),
      pendingCount: expenses.filter(item => item.status === 'Pending').length,
      approvedCount: expenses.filter(item => item.status === 'Approved').length,
      paidCount: expenses.filter(item => item.status === 'Paid').length,
      rejectedCount: expenses.filter(item => item.status === 'Rejected').length,
    };

    res.json({ expenses, summary });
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
    const { title, category, amount, expenseDate, description, receiptUrl } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ message: 'Expense title / purpose is required.' });
    }

    if (!amount || Number(amount) <= 0) {
      return res.status(400).json({ message: 'A valid expense amount is required.' });
    }

    const expense = await Expense.create({
      employee: req.user._id,
      title: title.trim(),
      category: category || 'Other',
      amount: Number(amount),
      expenseDate: expenseDate ? new Date(expenseDate) : new Date(),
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
        description: `Submitted expense claim of ₹${Number(amount).toLocaleString('en-IN')} for "${title.trim()}".`
      });
    } catch (logErr) {
      console.error('Activity Log Error:', logErr);
    }

    res.status(201).json({ message: 'Expense claim submitted successfully!', expense });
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

    // Check ownership if not admin
    const isAdmin = req.user.role === 'admin';
    if (!isAdmin && expense.employee.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to delete this expense.' });
    }

    // Only allow deletion if pending (or if admin)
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

    const expenses = await Expense.find(filter)
      .sort({ createdAt: -1 })
      .populate('employee', 'name employeeId department designation profilePhoto email phone')
      .populate('reviewedBy', 'name email')
      .lean();

    const summary = {
      totalClaimed: expenses.reduce((sum, item) => sum + (item.amount || 0), 0),
      pendingCount: expenses.filter(item => item.status === 'Pending').length,
      approvedCount: expenses.filter(item => item.status === 'Approved').length,
      paidCount: expenses.filter(item => item.status === 'Paid').length,
      rejectedCount: expenses.filter(item => item.status === 'Rejected').length,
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

    // Normalize status to handle verb/noun forms and casing robustly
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

    expense.status = status;
    if (adminRemarks !== undefined) expense.adminRemarks = adminRemarks.trim();
    expense.reviewedBy = req.user._id;
    expense.reviewedAt = new Date();

    if (status === 'Paid') {
      expense.paidAt = new Date();
    }

    await expense.save();

    // Log Activity asynchronously (non-blocking for high speed)
    ActivityLog.create({
      action: `EXPENSE_${status.toUpperCase()}`,
      performedBy: `Admin: ${req.user.name}`,
      employeeId: expense.employee?._id,
      description: `Marked expense "₹${expense.amount} - ${expense.title}" as ${status}.${adminRemarks ? ` Remarks: ${adminRemarks}` : ''}`
    }).catch(logErr => console.error('Activity Log Error:', logErr));

    return res.json({ message: `Expense marked as ${status}!`, expense });
  } catch (error) {
    console.error('Update Expense Status Error:', error);
    return res.status(500).json({ message: 'Failed to update expense status.' });
  }
};
