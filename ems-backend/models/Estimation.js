import mongoose from 'mongoose';

const estimationItemSchema = new mongoose.Schema({
  description: {
    type: String,
    required: true,
    trim: true
  },
  hsn: {
    type: String,
    default: '',
    trim: true
  },
  quantity: {
    type: Number,
    required: true,
    min: 0,
    default: 1
  },
  unitPrice: {
    type: Number,
    required: true,
    min: 0,
    default: 0
  },
  discountPercent: {
    type: Number,
    min: 0,
    max: 100,
    default: 0
  },
  taxPercent: {
    type: Number,
    min: 0,
    max: 100,
    default: 18
  },
  lineTotal: {
    type: Number,
    default: 0
  }
}, { _id: false });

const estimationSchema = new mongoose.Schema({
  estimationNumber: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  company: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    required: true
  },
  client: {
    name: { type: String, required: true, trim: true },
    email: { type: String, default: '', trim: true },
    phone: { type: String, default: '', trim: true },
    company: { type: String, default: '', trim: true },
    address: { type: String, default: '', trim: true },
    gst: { type: String, default: '', trim: true }
  },
  items: {
    type: [estimationItemSchema],
    validate: {
      validator: (arr) => Array.isArray(arr) && arr.length > 0,
      message: 'At least one line item is required'
    }
  },
  subtotal: { type: Number, default: 0 },
  discountTotal: { type: Number, default: 0 },
  taxTotal: { type: Number, default: 0 },
  grandTotal: { type: Number, default: 0 },
  validUntil: { type: Date },
  priority: {
    type: String,
    enum: ['Normal', 'Urgent'],
    default: 'Normal'
  },
  requiredWithinDate: {
    type: Date,
    default: null
  },
  notes: { type: String, default: '', trim: true },
  terms: { type: String, default: '', trim: true },
  status: {
    type: String,
    enum: ['draft', 'pending_team_head', 'pending_accounts', 'sent', 'approved', 'rejected'],
    default: 'pending_team_head'
  },
  createdByDepartment: {
    type: String,
    default: '',
    trim: true
  },
  teamHeadApproval: {
    byName: { type: String, default: '', trim: true },
    byId: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', default: null },
    remark: { type: String, default: '', trim: true },
    action: { type: String, enum: ['', 'approved', 'rejected'], default: '' },
    at: { type: Date, default: null }
  },
  accountsApproval: {
    byName: { type: String, default: '', trim: true },
    byId: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', default: null },
    processWithinDate: { type: Date, default: null },
    remark: { type: String, default: '', trim: true },
    action: { type: String, enum: ['', 'approved', 'rejected'], default: '' },
    at: { type: Date, default: null }
  },
  rejectionReason: {
    type: String,
    default: '',
    trim: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    required: true
  },
  createdByName: {
    type: String,
    default: '',
    trim: true
  }
}, {
  timestamps: true
});

/**
 * Recomputes line totals, subtotal, discountTotal, taxTotal, and grandTotal
 * from the raw item quantities, unit prices, discounts, and tax rates.
 */
export function calculateEstimationTotals(items = []) {
  let subtotal = 0;
  let discountTotal = 0;
  let taxTotal = 0;

  const computedItems = items.map((item) => {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const price = Math.max(0, Number(item.unitPrice) || 0);
    const discPct = Math.min(100, Math.max(0, Number(item.discountPercent) || 0));
    const taxPct = Math.min(100, Math.max(0, Number(item.taxPercent) || 0));

    const base = qty * price;
    const discAmt = (base * discPct) / 100;
    const taxable = base - discAmt;
    const taxAmt = (taxable * taxPct) / 100;
    const lineTotal = Math.round((taxable + taxAmt) * 100) / 100;

    subtotal += base;
    discountTotal += discAmt;
    taxTotal += taxAmt;

    return {
      description: item.description,
      hsn: item.hsn || '',
      quantity: qty,
      unitPrice: price,
      discountPercent: discPct,
      taxPercent: taxPct,
      lineTotal
    };
  });

  const round2 = (n) => Math.round(n * 100) / 100;
  const grandTotal = round2(subtotal - discountTotal + taxTotal);

  return {
    items: computedItems,
    subtotal: round2(subtotal),
    discountTotal: round2(discountTotal),
    taxTotal: round2(taxTotal),
    grandTotal
  };
}

export default mongoose.model('Estimation', estimationSchema);
