import mongoose from 'mongoose';

const attachmentSchema = new mongoose.Schema({
  filename: { type: String, required: true },
  originalName: { type: String, required: true },
  mimeType: { type: String, default: '' },
  size: { type: Number, default: 0 },
  url: { type: String, required: true },
  remark: { type: String, default: '' },
  remarked: { type: Boolean, default: false },
  remarkedBy: { type: String, default: '' }
}, { _id: false });

const approvalEntrySchema = new mongoose.Schema({
  stage: {
    type: String,
    enum: ['department_head', 'support_head', 'member_action'],
    required: true
  },
  action: {
    type: String,
    enum: ['approved', 'rejected', 'assigned', 'resolved'],
    required: true
  },
  byName: { type: String, default: '' },
  byId: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee' },
  remarks: { type: String, default: '' },
  at: { type: Date, default: Date.now }
}, { _id: false });

const supportRequestSchema = new mongoose.Schema({
  requestNumber: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  title: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    required: true,
    trim: true
  },
  referenceData: {
    type: String,
    default: '',
    trim: true
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    default: 'medium'
  },
  department: {
    type: String,
    required: true,
    trim: true
  },
  requesterDepartment: {
    type: String,
    default: '',
    trim: true
  },
  departmentHeadName: {
    type: String,
    default: '',
    trim: true
  },
  supportTeamHeadName: {
    type: String,
    default: '',
    trim: true
  },
  targetTeamLeaderName: {
    type: String,
    default: '',
    trim: true
  },
  assignedMember: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    default: null
  },
  assignedMemberName: {
    type: String,
    default: '',
    trim: true
  },
  attachments: {
    type: [attachmentSchema],
    default: []
  },
  proofAttachments: {
    type: [attachmentSchema],
    default: []
  },
  proofDriveLink: {
    type: String,
    default: '',
    trim: true
  },
  proofRemark: {
    type: String,
    default: '',
    trim: true
  },
  dataRemark: {
    type: String,
    default: '',
    trim: true
  },
  dataRemarkBy: {
    type: String,
    default: '',
    trim: true
  },
  dataRemarkAt: {
    type: Date,
    default: null
  },
  dataRemarkPending: {
    type: Boolean,
    default: false
  },
  dataRemarkResponse: {
    type: String,
    default: '',
    trim: true
  },
  dataRemarkResolvedAt: {
    type: Date,
    default: null
  },
  status: {
    type: String,
    enum: [
      'pending_dept_head',
      'pending_support_head',
      'approved_for_member',
      'in_progress',
      'pending_requester_verify',
      'pending_admin_approval',
      'resolved',
      'rejected'
    ],
    default: 'pending_dept_head'
  },
  rejectionReason: {
    type: String,
    default: '',
    trim: true
  },
  approvalHistory: {
    type: [approvalEntrySchema],
    default: []
  },
  requestedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    required: true
  },
  requestedByName: {
    type: String,
    default: '',
    trim: true
  }
}, {
  timestamps: true
});

export default mongoose.model('SupportRequest', supportRequestSchema);
