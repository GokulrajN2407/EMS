import mongoose from 'mongoose';

const payslipSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.Mixed,
    index: true
  },
  staffId: {
    type: String,
    trim: true,
    index: true
  },
  employeeId: {
    type: String,
    trim: true,
    index: true
  },
  employeeName: {
    type: String,
    trim: true
  },
  department: {
    type: String,
    default: ''
  },
  designation: {
    type: String,
    default: ''
  },
  month: {
    type: String, // format "YYYY-MM" e.g. "2026-07"
    required: true,
    index: true
  },
  monthYear: {
    type: String,
    index: true
  },
  basicSalary: {
    type: Number,
    default: 0
  },
  hra: {
    type: Number,
    default: 0
  },
  allowances: {
    type: Number,
    default: 0
  },
  bonus: {
    type: Number,
    default: 0
  },
  incentive: {
    type: Number,
    default: 0
  },
  deductions: {
    type: Number,
    default: 0
  },
  pf: {
    type: Number,
    default: 0
  },
  esi: {
    type: Number,
    default: 0
  },
  tds: {
    type: Number,
    default: 0
  },
  lopDays: {
    type: Number,
    default: 0
  },
  lopDeduction: {
    type: Number,
    default: 0
  },
  netSalary: {
    type: Number,
    required: true,
    default: 0
  },
  paymentMode: {
    type: String,
    default: 'Bank Transfer'
  },
  bankAccount: {
    type: String,
    default: ''
  },
  ifscCode: {
    type: String,
    default: ''
  },
  payDate: {
    type: String,
    default: ''
  },
  status: {
    type: String,
    enum: ['draft', 'pending', 'published', 'paid'],
    default: 'paid'
  },
  emailSent: {
    type: Boolean,
    default: false
  },
  emailSentAt: {
    type: Date
  },
  publishedAt: {
    type: Date
  },
  paymentDate: {
    type: Date,
    default: Date.now
  },
  generatedBy: {
    type: mongoose.Schema.Types.Mixed
  },
  generatedAt: {
    type: Date,
    default: Date.now
  },
  notes: {
    type: String,
    default: ''
  }
}, {
  timestamps: true
});

payslipSchema.index({ staffId: 1, month: 1 });
payslipSchema.index({ employeeId: 1, month: 1 });

export default mongoose.model('Payslip', payslipSchema);
