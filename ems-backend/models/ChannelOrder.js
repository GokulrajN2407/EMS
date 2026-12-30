import mongoose from 'mongoose';

const channelOrderItemSchema = new mongoose.Schema({
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    default: null
  },
  sku: {
    type: String,
    default: '',
    trim: true
  },
  productName: {
    type: String,
    required: true,
    trim: true
  },
  qty: {
    type: Number,
    required: true,
    min: 1,
    default: 1
  },
  unitPrice: {
    type: Number,
    default: 0
  },
  costPrice: {
    type: Number,
    default: 0
  }
}, { _id: false });

const channelOrderSchema = new mongoose.Schema({
  orderNumber: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    index: true
  },
  leadId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Lead',
    default: null,
    index: true
  },
  assignedStaffId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    default: null
  },
  assignedStaffName: {
    type: String,
    default: ''
  },
  platform: {
    type: String,
    enum: ['Amazon', 'Flipkart', 'JioMart', 'IndiaMART', 'Toolsvilla', 'Other'],
    default: 'Other',
    index: true
  },
  platformOrderId: {
    type: String,
    default: '',
    trim: true
  },
  orderDate: {
    type: Date,
    default: Date.now,
    index: true
  },
  requirementDate: {
    type: Date,
    default: null
  },
  placeOfSupply: {
    type: String,
    default: '',
    trim: true
  },
  invoiceNumber: {
    type: String,
    default: '',
    trim: true
  },
  fulfillmentStage: {
    type: String,
    enum: ['Requirement', 'ProofUploaded', 'InTransit', 'Delivered', 'Cancelled'],
    default: 'Requirement',
    index: true
  },
  proofStockPhoto: {
    type: String,
    default: ''
  },
  proofMedia: [{
    type: String
  }],
  proofUploadedAt: {
    type: Date,
    default: null
  },
  proofUploadedBy: {
    type: String,
    default: ''
  },
  shippingLabelUrl: {
    type: String,
    default: ''
  },
  shippingLabelUrls: [{
    type: String
  }],
  customerName: {
    type: String,
    required: true,
    trim: true
  },
  phone: {
    type: String,
    default: '',
    trim: true
  },
  city: {
    type: String,
    default: '',
    trim: true
  },
  pincode: {
    type: String,
    default: '',
    trim: true
  },
  address: {
    type: String,
    default: '',
    trim: true
  },
  items: [channelOrderItemSchema],
  grossAmount: {
    type: Number,
    default: 0
  },
  costAmount: {
    type: Number,
    default: 0
  },
  platformFee: {
    type: Number,
    default: 0
  },
  shippingCost: {
    type: Number,
    default: 0
  },
  otherCost: {
    type: Number,
    default: 0
  },
  netProfit: {
    type: Number,
    default: 0
  },
  orderStatus: {
    type: String,
    enum: ['New', 'Confirmed', 'Packing', 'Dispatched', 'Delivered', 'Returned', 'Cancelled'],
    default: 'New',
    index: true
  },
  packingDetails: {
    courierPartner: { type: String, default: '', trim: true },
    awbNumber: { type: String, default: '', trim: true },
    boxCount: { type: Number, default: 1 },
    weightKg: { type: Number, default: 0 },
    packedAt: { type: Date, default: null },
    dispatchedAt: { type: Date, default: null },
    remarks: { type: String, default: '', trim: true }
  },
  paymentDetails: {
    paymentMode: {
      type: String,
      enum: ['Prepaid', 'COD', 'UPI', 'Bank', 'Marketplace Payout'],
      default: 'Marketplace Payout'
    },
    settlementStatus: {
      type: String,
      enum: ['Pending', 'Partial', 'Settled', 'Refunded'],
      default: 'Pending',
      index: true
    },
    amountReceived: { type: Number, default: 0 },
    pendingAmount: { type: Number, default: 0 },
    settlementRef: { type: String, default: '', trim: true },
    settledAt: { type: Date, default: null }
  },
  stockDeducted: {
    type: Boolean,
    default: false
  },
  notes: {
    type: String,
    default: '',
    trim: true
  },
  createdByName: {
    type: String,
    default: ''
  }
}, {
  timestamps: true
});

export default mongoose.model('ChannelOrder', channelOrderSchema);
