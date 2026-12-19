import mongoose from 'mongoose';

const complaintSchema = new mongoose.Schema({
  ticketId: {
    type: String,
    required: true,
    unique: true
  },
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
      'Workplace Environment',
      'Harassment or Discrimination',
      'Management & Leadership',
      'Payroll & Compensation',
      'Facility & Equipment',
      'Workload & Overtime',
      'Interpersonal Conflict',
      'IT & Systems',
      'Health & Safety',
      'Other'
    ],
    default: 'Workplace Environment'
  },
  priority: {
    type: String,
    enum: ['Low', 'Medium', 'High', 'Urgent'],
    default: 'Medium'
  },
  description: {
    type: String,
    required: true,
    trim: true
  },
  isAnonymous: {
    type: Boolean,
    default: false
  },
  attachmentUrl: {
    type: String,
    default: ''
  },
  status: {
    type: String,
    enum: ['Open', 'Under Investigation', 'Resolved', 'Closed'],
    default: 'Open'
  },
  adminResponse: {
    type: String,
    default: ''
  },
  resolvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Admin'
  },
  resolvedAt: {
    type: Date
  },
  statusHistory: [
    {
      status: String,
      note: String,
      updatedBy: String,
      updatedAt: {
        type: Date,
        default: Date.now
      }
    }
  ]
}, { timestamps: true });

complaintSchema.index({ employee: 1, status: 1 });
complaintSchema.index({ status: 1, createdAt: -1 });

export default mongoose.model('Complaint', complaintSchema);
