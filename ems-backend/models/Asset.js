import mongoose from 'mongoose';

export const ASSET_CATEGORIES = [
  'Laptop / PC',
  'Monitor / TV',
  'Printer / Scanner',
  'Furniture',
  'AC / Electrical',
  'Networking',
  'Tools / Machinery',
  'Mobile / Tablet',
  'Other'
];

export const ASSET_STATUSES = [
  'Active',
  'In Use',
  'Spare',
  'Under Maintenance',
  'Retired / Disposed'
];

export const ASSET_CONDITIONS = [
  'Excellent',
  'Good',
  'Needs Repair',
  'Damaged'
];

const assetSchema = new mongoose.Schema({
  assetId: {
    type: String,
    required: true,
    unique: true,
    uppercase: true,
    trim: true,
    index: true
  },
  name: {
    type: String,
    required: [true, 'Asset name is required'],
    trim: true
  },
  category: {
    type: String,
    enum: ASSET_CATEGORIES,
    default: 'Laptop / PC',
    trim: true
  },
  brand: { type: String, default: '', trim: true },
  model: { type: String, default: '', trim: true },
  serialNumber: { type: String, default: '', trim: true },
  purchaseDate: { type: Date, default: Date.now },
  purchaseValue: { type: Number, default: 0, min: 0 },
  vendor: { type: String, default: '', trim: true },
  warrantyUntil: { type: Date, default: null },
  location: { type: String, default: 'Salem Office', trim: true },
  assignedTo: { type: String, default: '', trim: true },
  department: { type: String, default: '', trim: true },
  condition: {
    type: String,
    enum: ASSET_CONDITIONS,
    default: 'Good'
  },
  status: {
    type: String,
    enum: ASSET_STATUSES,
    default: 'Active',
    index: true
  },
  companyKey: { type: String, default: 'sm-groups', trim: true },
  companyName: { type: String, default: 'THE SM GROUPS®', trim: true },
  companyLogo: { type: String, default: '/sm-groups-hd-logo.png', trim: true },
  footerText: { type: String, default: 'PROPERTY OF THE SM GROUPS®', trim: true },
  notes: { type: String, default: '', trim: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, required: true },
  createdByName: { type: String, default: '', trim: true }
}, { timestamps: true });

assetSchema.index({ name: 'text', assetId: 'text', brand: 'text', serialNumber: 'text', location: 'text', assignedTo: 'text' });

const Asset = mongoose.model('Asset', assetSchema);
export default Asset;
