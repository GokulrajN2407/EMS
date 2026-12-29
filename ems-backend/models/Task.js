import mongoose from 'mongoose';

const taskSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true
  },
  description: {
    type: String,
    required: true
  },
  assignedTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    required: false
  },
  department: {
    type: String,
    trim: true,
    default: ''
  },
  points: {
    type: Number,
    required: true
  },
  priority: {
    type: String,
    enum: ['Low', 'Medium', 'High', 'Urgent'],
    default: 'Medium'
  },
  dueDate: {
    type: Date,
    required: true
  },
  referenceDocs: {
    type: [{
      filename: String,
      originalName: String,
      mimeType: String,
      size: Number,
      url: String,
      uploadedByName: { type: String, default: '' },
      uploadedAt: { type: Date, default: null }
    }],
    default: []
  },
  attachments: {
    type: [{
      filename: String,
      originalName: String,
      mimeType: String,
      size: Number,
      url: String,
      remark: { type: String, default: '' },
      remarked: { type: Boolean, default: false },
      remarkedBy: { type: String, default: '' },
      uploadedByName: { type: String, default: '' },
      uploadedByRole: { type: String, default: '' },
      uploadedAt: { type: Date, default: null }
    }],
    default: []
  },
  status: {
    type: String,
    enum: ['Pending', 'In Progress', 'Pending Review', 'Completed', 'Cancelled'],
    default: 'In Progress'
  },
  completedAt: {
    type: Date
  },
  assignedByName: {
    type: String,
    default: ''
  },
  assignedByRole: {
    type: String,
    default: ''
  },
  approvedByName: {
    type: String,
    default: ''
  },
  approvedAt: {
    type: Date
  },
  labels: {
    type: [{
      name: { type: String, required: true, trim: true },
      color: { type: String, default: '#2563eb' }
    }],
    default: []
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Admin',
    required: true
  }
}, { timestamps: true });

taskSchema.index({ assignedTo: 1, status: 1 });
taskSchema.index({ status: 1 });

export default mongoose.model('Task', taskSchema);
