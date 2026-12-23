import mongoose from 'mongoose';

const expenseSchema = new mongoose.Schema({
  employee: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    required: true
  },
  title: {
    type: String,
    required: true,
    trim: true
  },
  category: {
    type: String,
    enum: [
      'Daily Allowance',
      'Advance',
      'Travel & Commute',
      'Meals & Entertainment',
      'Office Supplies',
      'Client Meeting',
      'Equipment & Hardware',
      'Training & Courses',
      'Internet & Phone',
      'Medical',
      'Other'
    ],
    default: 'Other'
  },
  amount: {
    type: Number,
    required: true,
    min: 1
  },
  expenseDate: {
    type: Date,
    default: Date.now
  },
  requiredDate: {
    type: Date
  },
  description: {
    type: String,
    trim: true,
    default: ''
  },
  receiptUrl: {
    type: String, // Base64 or image URL
    default: ''
  },
  status: {
    type: String,
    enum: ['Pending', 'Approved', 'Rejected', 'Paid'],
    default: 'Pending'
  },
  adminRemarks: {
    type: String,
    default: ''
  },
  reviewedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Admin'
  },
  reviewedAt: {
    type: Date
  },
  paidAt: {
    type: Date
  }
}, { timestamps: true });

expenseSchema.index({ employee: 1, status: 1 });
expenseSchema.index({ status: 1, createdAt: -1 });

export default mongoose.model('Expense', expenseSchema);
