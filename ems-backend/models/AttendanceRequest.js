import mongoose from 'mongoose';

const attendanceRequestSchema = new mongoose.Schema({
  employeeId: {
    type: String,
    required: true,
    index: true
  },
  employee: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    required: true
  },
  department: {
    type: String,
    required: true
  },
  date: {
    type: String,
    required: true,
    index: true // Format: YYYY-MM-DD
  },
  checkInTime: {
    type: String,
    default: '09:30 AM'
  },
  checkOutTime: {
    type: String,
    default: '06:30 PM'
  },
  reason: {
    type: String,
    required: true,
    enum: [
      'Forgot to punch in',
      'System / Camera issue',
      'On-duty / Client visit',
      'Network / Technical issue',
      'Emergency / Personal delay',
      'Other'
    ],
    default: 'Forgot to punch in'
  },
  explanation: {
    type: String,
    trim: true,
    default: ''
  },
  status: {
    type: String,
    enum: ['Pending', 'Approved', 'Rejected'],
    default: 'Pending',
    index: true
  },
  adminRemarks: {
    type: String,
    default: ''
  },
  approvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Admin'
  },
  actionDate: {
    type: Date
  }
}, {
  timestamps: true
});

attendanceRequestSchema.index({ employeeId: 1, date: 1, status: 1 });

export default mongoose.model('AttendanceRequest', attendanceRequestSchema);
