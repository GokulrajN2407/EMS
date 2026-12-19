import mongoose from 'mongoose';

export const normalizePhoneNumber = (phone) => {
  if (!phone) return '';
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  if (digits.length > 10) {
    return digits.slice(-10);
  }
  return digits;
};

const coiInteractionSchema = new mongoose.Schema({
  activityDate: {
    type: Date,
    default: Date.now
  },
  performedBy: {
    type: String,
    required: true,
    trim: true,
    default: 'COI Team'
  },
  performedById: {
    type: mongoose.Schema.Types.ObjectId,
    refPath: 'performedByModel'
  },
  performedByModel: {
    type: String,
    enum: ['Admin', 'Employee'],
    default: 'Employee'
  },
  previousStatus: {
    type: String,
    default: ''
  },
  newStatus: {
    type: String,
    required: true
  },
  salaryDiscussed: {
    type: String,
    default: '',
    trim: true
  },
  discussionRemarks: {
    type: String,
    required: true,
    trim: true
  },
  nextFollowUpDate: {
    type: Date,
    default: null
  }
}, { _id: true, timestamps: false });

const coiLeadSchema = new mongoose.Schema({
  trainerName: {
    type: String,
    required: [true, 'Trainer / Candidate name is required'],
    trim: true
  },
  phoneNumber: {
    type: String,
    required: [true, 'Phone number is required'],
    trim: true
  },
  normalizedPhone: {
    type: String,
    required: true,
    trim: true,
    index: true
  },
  email: {
    type: String,
    default: '',
    trim: true,
    lowercase: true
  },
  location: {
    type: String,
    default: '',
    trim: true
  },
  company: {
    type: String,
    enum: ['The SM Groups', 'Chemy Reach Pvt Ltd'],
    default: 'The SM Groups',
    trim: true,
    index: true
  },
  trainerCategory: {
    type: String,
    enum: ['New Trainer', 'Old Trainer'],
    default: 'New Trainer',
    trim: true,
    index: true
  },
  domain: {
    type: String,
    default: '',
    trim: true
  },
  aadharNumber: {
    type: String,
    default: '',
    trim: true
  },
  panNumber: {
    type: String,
    default: '',
    trim: true,
    uppercase: true
  },
  tretQualified: {
    type: String,
    enum: ['Qualified', 'Not Qualified', 'Not Applicable'],
    default: 'Not Qualified',
    trim: true,
    index: true
  },
  leadType: {
    type: String,
    default: 'Trainer Hiring',
    trim: true
  },
  experienceYears: {
    type: String,
    default: '',
    trim: true
  },
  salaryAmount: {
    type: Number,
    default: 0
  },
  salaryType: {
    type: String,
    default: 'Monthly',
    trim: true
  },
  salaryRemarks: {
    type: String,
    default: '',
    trim: true
  },
  status: {
    type: String,
    default: 'New Inquiry / Profile',
    trim: true,
    index: true
  },
  assignedTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    default: null
  },
  assignedPersonName: {
    type: String,
    default: '',
    trim: true
  },
  assignedPersonStaffId: {
    type: String,
    default: '',
    trim: true
  },
  initialContactDate: {
    type: Date,
    default: Date.now
  },
  nextFollowUpDate: {
    type: Date,
    default: null
  },
  remarks: {
    type: String,
    default: '',
    trim: true
  },
  resumeUrl: {
    type: String,
    default: '',
    trim: true
  },
  interactionHistory: [coiInteractionSchema],
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    refPath: 'createdByModel'
  },
  createdByModel: {
    type: String,
    enum: ['Admin', 'Employee'],
    default: 'Employee'
  },
  createdByName: {
    type: String,
    default: ''
  }
}, {
  timestamps: true
});

// Indexes for fast searching & filtering
coiLeadSchema.index({ trainerName: 'text', company: 'text', panNumber: 'text', aadharNumber: 'text', email: 'text', location: 'text', remarks: 'text' });
coiLeadSchema.index({ status: 1 });
coiLeadSchema.index({ assignedTo: 1 });
coiLeadSchema.index({ createdAt: -1 });

// Helper to auto-normalize phone number before validation
coiLeadSchema.pre('validate', function() {
  if (this.phoneNumber) {
    this.normalizedPhone = normalizePhoneNumber(this.phoneNumber);
  }
});

const CoiLead = mongoose.models.CoiLead || mongoose.model('CoiLead', coiLeadSchema);

export default CoiLead;
