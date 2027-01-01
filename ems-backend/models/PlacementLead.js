import mongoose from 'mongoose';

export const PLACEMENT_LEAD_TYPES = ['Company', 'College'];

export const PLACEMENT_LEAD_STATUSES = [
  'New',
  'Contacted',
  'Follow-up',
  'Proposal Sent',
  'Interested',
  'Confirmed / MoU',
  'On Hold',
  'Closed / Not Interested'
];

export const PLACEMENT_LEAD_PRIORITIES = ['Normal', 'High', 'Urgent'];

const documentSchema = new mongoose.Schema({
  originalName: { type: String, required: true, trim: true },
  fileName: { type: String, required: true, trim: true },
  url: { type: String, required: true, trim: true },
  mimeType: { type: String, default: '' },
  size: { type: Number, default: 0 },
  uploadedByName: { type: String, default: '' },
  uploadedAt: { type: Date, default: Date.now }
}, { _id: true });

const interactionSchema = new mongoose.Schema({
  activityDate: { type: Date, default: Date.now },
  performedBy: { type: String, required: true, trim: true, default: 'Placement Team' },
  performedById: { type: mongoose.Schema.Types.ObjectId },
  performedByRole: { type: String, default: 'employee' },
  previousStatus: { type: String, default: '' },
  newStatus: { type: String, required: true, trim: true },
  remarks: { type: String, required: true, trim: true },
  nextFollowUpDate: { type: Date, default: null }
}, { _id: true });

const placementLeadSchema = new mongoose.Schema({
  entityType: {
    type: String,
    enum: PLACEMENT_LEAD_TYPES,
    required: [true, 'Please select Company or College'],
    index: true
  },
  name: {
    type: String,
    required: [true, 'Company / College name is required'],
    trim: true
  },
  websiteUrl: {
    type: String,
    default: '',
    trim: true
  },
  contactPerson: {
    type: String,
    default: '',
    trim: true
  },
  designation: {
    type: String,
    default: '',
    trim: true
  },
  phoneNumber: {
    type: String,
    default: '',
    trim: true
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
  domain: {
    type: String,
    default: '',
    trim: true
  },
  purpose: {
    type: String,
    required: [true, 'Purpose details are required'],
    trim: true
  },
  expectedCount: {
    type: String,
    default: '',
    trim: true
  },
  priority: {
    type: String,
    enum: PLACEMENT_LEAD_PRIORITIES,
    default: 'Normal'
  },
  status: {
    type: String,
    enum: PLACEMENT_LEAD_STATUSES,
    default: 'New',
    index: true
  },
  nextFollowUpDate: {
    type: Date,
    default: null,
    index: true
  },
  latestRemarks: {
    type: String,
    default: '',
    trim: true
  },
  documents: {
    type: [documentSchema],
    default: []
  },
  interactions: {
    type: [interactionSchema],
    default: []
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    required: true
  },
  createdByName: {
    type: String,
    default: '',
    trim: true
  },
  createdByEmployeeId: {
    type: String,
    default: '',
    trim: true
  },
  createdByRole: {
    type: String,
    enum: ['admin', 'employee'],
    default: 'employee'
  },
  lastUpdatedByName: {
    type: String,
    default: '',
    trim: true
  },
  lastActivityAt: {
    type: Date,
    default: Date.now,
    index: true
  }
}, { timestamps: true });

placementLeadSchema.index({ entityType: 1, status: 1, lastActivityAt: -1 });
placementLeadSchema.index({ name: 'text', location: 'text', contactPerson: 'text', domain: 'text', purpose: 'text' });

const PlacementLead = mongoose.model('PlacementLead', placementLeadSchema);
export default PlacementLead;
