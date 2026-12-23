import mongoose from 'mongoose';

const productSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    index: true
  },
  barcode: {
    type: String,
    unique: true,
    sparse: true,
    trim: true,
    index: true
  },
  category: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Category',
    index: true
  },
  categoryName: {
    type: String,
    default: ''
  },
  price: {
    type: Number,
    default: 0
  },
  costPrice: {
    type: Number,
    default: 0
  },
  stock: {
    type: Number,
    default: 0
  },
  openingStock: {
    type: Number,
    default: 0
  },
  stockIn: {
    type: Number,
    default: 0
  },
  stockOut: {
    type: Number,
    default: 0
  },
  salesCount: {
    type: Number,
    default: 0
  },
  transitCount: {
    type: Number,
    default: 0
  },
  deliveredCount: {
    type: Number,
    default: 0
  },
  requirements: {
    type: Number,
    default: 0
  },
  stoveUnits: [{
    unitName: { type: String, required: true, trim: true },
    status: { type: String, enum: ['In Stock', 'In Transit', 'Delivered'], default: 'In Stock' },
    addedBy: { type: String, default: '' },
    addedAt: { type: Date, default: Date.now },
    note: { type: String, default: '' }
  }],
  stockLogs: [{
    action: { type: String, enum: ['opening', 'in', 'out', 'requirement'], default: 'in' },
    quantity: { type: Number, default: 0 },
    note: { type: String, default: '' },
    performedBy: { type: String, default: '' },
    date: { type: Date, default: Date.now }
  }],
  unit: {
    type: String,
    default: 'pcs'
  },
  isAutoCreated: {
    type: Boolean,
    default: false
  },
  warehouseStock: {
    type: Number,
    default: 0
  },
  flipkartDemand: {
    type: Number,
    default: 0
  },
  amazonDemand: {
    type: Number,
    default: 0
  },
  marketingDemand: {
    type: Number,
    default: 0
  },
  multichannelDemand: {
    fkTsmg: { type: Number, default: 0 },
    azTsmg: { type: Number, default: 0 },
    fkSm: { type: Number, default: 0 },
    azSm: { type: Number, default: 0 },
    fkSri: { type: Number, default: 0 },
    azSri: { type: Number, default: 0 },
    marketing: { type: Number, default: 0 }
  },
  modelCode: {
    type: String,
    default: ''
  },
  externalId: {
    type: String,
    index: true,
    sparse: true
  },
  sku: {
    type: String,
    default: '',
    trim: true,
    index: true
  },
  slug: {
    type: String,
    default: '',
    trim: true
  },
  mrp: {
    type: Number,
    default: 0
  },
  discountPercent: {
    type: Number,
    default: 0
  },
  gstPercent: {
    type: Number,
    default: 0
  },
  shippingCharge: {
    type: Number,
    default: 0
  },
  source: {
    type: String,
    default: 'local'
  },
  lastSyncedAt: {
    type: Date
  },
  notes: {
    type: String,
    default: ''
  },
  image: {
    type: String,
    default: ''
  },
  images: [{
    type: String
  }],
  createdBy: {
    type: mongoose.Schema.Types.Mixed
  }
}, {
  timestamps: true
});

productSchema.index({ name: 'text', barcode: 'text', modelCode: 'text' });

export default mongoose.model('Product', productSchema);
