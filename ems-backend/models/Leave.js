import mongoose from 'mongoose';

const leaveSchema = new mongoose.Schema({
  employee: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    required: true
  },
  leaveType: {
    type: String,
    enum: [
      'Paid Leave',
      'Emergency Leave',
      'Half-Day Paid Leave',
      'Loss of Pay (Unpaid)',
      'Casual Leave',
      'Sick Leave',
      'Earned Leave',
      'Unpaid Leave',
      'Compensatory Off',
      'Maternity / Paternity Leave'
    ],
    required: true
  },
  startDate: {
    type: Date,
    required: true
  },
  endDate: {
    type: Date,
    required: true
  },
  daysCount: {
    type: Number,
    required: true,
    default: 1
  },
  paidDaysCount: {
    type: Number,
    default: 1
  },
  unpaidDaysCount: {
    type: Number,
    default: 0
  },
  paidDates: [{
    type: String // YYYY-MM-DD
  }],
  unpaidDates: [{
    type: String // YYYY-MM-DD
  }],
  adminCustomizedPay: {
    type: Boolean,
    default: false
  },
  isHalfDay: {
    type: Boolean,
    default: false
  },
  halfDayPeriod: {
    type: String,
    enum: ['First Half', 'Second Half', 'None'],
    default: 'None'
  },
  reason: {
    type: String,
    required: true,
    trim: true
  },
  emergencyContact: {
    type: String,
    trim: true,
    default: ''
  },
  documentUrl: {
    type: String, // Base64 or URL
    default: ''
  },
  status: {
    type: String,
    enum: ['Pending', 'Approved', 'Rejected', 'Cancelled'],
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
  }
}, { timestamps: true });

leaveSchema.index({ employee: 1, status: 1 });
leaveSchema.index({ status: 1, startDate: 1 });

export default mongoose.model('Leave', leaveSchema);
