import mongoose from 'mongoose';

const manifestItemSchema = new mongoose.Schema({
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product'
  },
  name: {
    type: String,
    required: true
  },
  code: {
    type: String,
    default: ''
  },
  warehouseStock: {
    type: Number,
    default: 0
  },
  dispatchedQty: {
    type: Number,
    default: 0
  },
  balanceStock: {
    type: Number,
    default: 0
  },
  fkTsmg: { type: Number, default: 0 },
  azTsmg: { type: Number, default: 0 },
  fkSm: { type: Number, default: 0 },
  azSm: { type: Number, default: 0 },
  fkSri: { type: Number, default: 0 },
  azSri: { type: Number, default: 0 },
  marketing: { type: Number, default: 0 },
  totalDemand: { type: Number, default: 0 }
}, { _id: false });

const stoveManifestSchema = new mongoose.Schema({
  docNumber: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    index: true
  },
  date: {
    type: Date,
    default: Date.now,
    index: true
  },
  items: [manifestItemSchema],
  totalUnits: {
    type: Number,
    default: 0
  },
  vehicleNo: {
    type: String,
    default: '',
    trim: true
  },
  driverName: {
    type: String,
    default: '',
    trim: true
  },
  driverPhone: {
    type: String,
    default: '',
    trim: true
  },
  destination: {
    type: String,
    default: '',
    trim: true
  },
  notes: {
    type: String,
    default: ''
  },
  createdBy: {
    type: mongoose.Schema.Types.Mixed
  },
  createdByName: {
    type: String,
    default: 'Operations'
  }
}, {
  timestamps: true
});

export default mongoose.model('StoveManifest', stoveManifestSchema);
