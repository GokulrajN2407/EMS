import mongoose from 'mongoose';

const flipkartOrderSchema = new mongoose.Schema({
  accountKey: {
    type: String,
    enum: ['sritech', 'tsmg', 'sm'],
    required: true,
    index: true
  },
  accountLabel: {
    type: String,
    default: ''
  },
  orderId: {
    type: String,
    default: '',
    trim: true,
    index: true
  },
  orderItemId: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    index: true
  },
  shipmentId: {
    type: String,
    default: '',
    trim: true
  },
  status: {
    type: String,
    default: 'PENDING',
    trim: true,
    index: true
  },
  sku: {
    type: String,
    default: '',
    trim: true
  },
  fsn: {
    type: String,
    default: '',
    trim: true
  },
  title: {
    type: String,
    default: '',
    trim: true
  },
  quantity: {
    type: Number,
    default: 1,
    min: 1
  },
  sellingPrice: {
    type: Number,
    default: 0
  },
  totalPrice: {
    type: Number,
    default: 0
  },
  paymentType: {
    type: String,
    default: ''
  },
  buyerName: {
    type: String,
    default: ''
  },
  buyerCity: {
    type: String,
    default: ''
  },
  buyerState: {
    type: String,
    default: ''
  },
  trackingId: {
    type: String,
    default: ''
  },
  courierName: {
    type: String,
    default: ''
  },
  orderDate: {
    type: Date,
    default: null,
    index: true
  },
  dispatchByDate: {
    type: Date,
    default: null
  },
  syncedAt: {
    type: Date,
    default: Date.now
  },
  raw: {
    type: mongoose.Schema.Types.Mixed,
    default: null
  }
}, { timestamps: true });

flipkartOrderSchema.index({ accountKey: 1, orderDate: -1 });

export default mongoose.model('FlipkartOrder', flipkartOrderSchema);
