import mongoose from 'mongoose';

const invoiceItemSchema = new mongoose.Schema({
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product'
  },
  name: {
    type: String,
    required: true
  },
  price: {
    type: Number,
    required: true,
    default: 0
  },
  qty: {
    type: Number,
    required: true,
    default: 1
  },
  total: {
    type: Number,
    required: true,
    default: 0
  },
  hsn: {
    type: String,
    default: ''
  },
  gstPercent: {
    type: Number,
    default: 0
  },
  unit: {
    type: String,
    default: 'pcs'
  }
}, { _id: true });

const invoiceSchema = new mongoose.Schema({
  invoiceNumber: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    index: true
  },
  customerName: {
    type: String,
    required: true,
    trim: true
  },
  customerPhone: {
    type: String,
    default: '',
    trim: true
  },
  customerEmail: {
    type: String,
    default: '',
    trim: true
  },
  customerAddress: {
    type: String,
    default: '',
    trim: true
  },
  customerGst: {
    type: String,
    default: '',
    trim: true
  },
  customerIdNumber: {
    type: String,
    default: '',
    trim: true
  },
  placeOfSupply: {
    type: String,
    default: '',
    trim: true
  },
  items: [invoiceItemSchema],
  subtotal: {
    type: Number,
    default: 0
  },
  taxableValue: {
    type: Number,
    default: 0
  },
  hsnCode: {
    type: String,
    default: '7321'
  },
  taxRate: {
    type: Number,
    default: 0
  },
  tax: {
    type: Number,
    default: 0
  },
  cgst: {
    type: Number,
    default: 0
  },
  sgst: {
    type: Number,
    default: 0
  },
  igst: {
    type: Number,
    default: 0
  },
  discount: {
    type: Number,
    default: 0
  },
  grandTotal: {
    type: Number,
    required: true,
    default: 0
  },
  advanceAmount: {
    type: Number,
    default: 0
  },
  codAmount: {
    type: Number,
    default: 0
  },
  paymentStatus: {
    type: String,
    enum: ['pending', 'paid', 'partially_paid', 'cancelled', 'approved', 'rejected'],
    default: 'pending'
  },
  requirementStatus: {
    type: String,
    enum: ['', 'Requirement', 'ProofUploaded', 'ReadyForPickup', 'InTransit', 'Delivered'],
    default: ''
  },
  type: {
    type: String,
    enum: ['invoice', 'quotation'],
    default: 'invoice',
    index: true
  },
  companyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company'
  },
  company: {
    type: mongoose.Schema.Types.Mixed
  },
  createdBy: {
    type: mongoose.Schema.Types.Mixed
  },
  creatorName: {
    type: String,
    default: 'Admin'
  },
  creatorStaffId: {
    type: String,
    default: '',
    trim: true
  },
  approvalPhoto: {
    type: String,
    default: ''
  },
  invoiceDate: {
    type: Date,
    default: Date.now,
    index: true
  },
  validUntil: {
    type: Date
  },
  notes: {
    type: String,
    default: ''
  },
  terms: {
    type: String,
    default: ''
  },
  qtyLabel: {
    type: String,
    default: 'Qty'
  },
  companyPhone: {
    type: String,
    default: ''
  },
  bankDetails: {
    accountName: { type: String, default: '' },
    bankName: { type: String, default: '' },
    accountNumber: { type: String, default: '' },
    ifscCode: { type: String, default: '' },
    branchName: { type: String, default: '' }
  },
  challanNumber: {
    type: String,
    default: ''
  },
  challanDate: {
    type: String,
    default: ''
  },
  courierName: {
    type: String,
    default: ''
  },
  trackingId: {
    type: String,
    default: ''
  },
  amountInWords: {
    type: String,
    default: ''
  }
}, {
  timestamps: true
});

invoiceSchema.index({ type: 1, invoiceDate: -1 });
invoiceSchema.index({ customerName: 'text', customerPhone: 'text', invoiceNumber: 'text' });

export default mongoose.model('Invoice', invoiceSchema);
