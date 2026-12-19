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

const leadInteractionSchema = new mongoose.Schema({
  activityDate: {
    type: Date,
    default: Date.now
  },
  discussionRemarks: {
    type: String,
    default: 'Lead activity recorded',
    trim: true
  },
  previousStatus: {
    type: String,
    default: ''
  },
  newStatus: {
    type: String,
    default: 'New Lead'
  },
  performedBy: {
    type: String,
    default: ''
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
  nextFollowUpDate: {
    type: Date,
    default: null
  }
}, { _id: true, timestamps: false });

const leadSchema = new mongoose.Schema({
  customerName: {
    type: String,
    required: [true, 'Customer name is required'],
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
  customerLocation: {
    type: String,
    default: '',
    trim: true
  },
  deliveryAddress: {
    type: String,
    default: '',
    trim: true
  },
  placeOfSupply: {
    type: String,
    default: '',
    trim: true
  },
  pincode: {
    type: String,
    default: '',
    trim: true
  },
  orderQuantity: {
    type: Number,
    default: 1
  },
  requirementDate: {
    type: Date,
    default: null
  },
  generateInvoice: {
    type: Boolean,
    default: false
  },
  invoiceNumber: {
    type: String,
    default: '',
    trim: true
  },
  fulfillmentStatus: {
    type: String,
    enum: ['None', 'Requirement', 'ProofUploaded', 'InTransit', 'Delivered'],
    default: 'None',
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
  courierOrderPlacedAt: {
    type: Date,
    default: null
  },
  channelOrderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ChannelOrder',
    default: null
  },
  purchasePurpose: {
    type: String,
    enum: [
      'Home / Personal Use',
      'Hotel / Restaurant',
      'Catering',
      'Commercial Use',
      'Reselling / Dealer',
      'Other'
    ],
    default: 'Home / Personal Use'
  },
  stoveModel: {
    type: String,
    default: '',
    trim: true
  },
  customStovePrice: {
    type: Number,
    default: null
  },
  isCustomizedStove: {
    type: Boolean,
    default: false
  },
  customStoveNote: {
    type: String,
    default: '',
    trim: true
  },
  status: {
    type: String,
    default: 'New Lead',
    trim: true,
    index: true
  },
  priority: {
    type: String,
    enum: ['Urgent', 'High', 'Medium', 'Low'],
    default: 'Medium'
  },
  remarks: {
    type: String,
    default: '',
    trim: true
  },
  leadDate: {
    type: Date,
    default: Date.now,
    index: true
  },
  nextFollowUpDate: {
    type: Date,
    default: null,
    index: true
  },
  assignedTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    required: true,
    index: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    refPath: 'createdByType'
  },
  createdByType: {
    type: String,
    enum: ['Admin', 'Employee'],
    default: 'Employee'
  },
  createdByName: {
    type: String,
    default: ''
  },
  createdByEmployeeId: {
    type: String,
    default: ''
  },
  preferredLanguage: {
    type: String,
    default: '',
    trim: true
  },
  forwardedFrom: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    default: null
  },
  forwardedFromName: {
    type: String,
    default: '',
    trim: true
  },
  forwardedAt: {
    type: Date,
    default: null
  },
  forwardReason: {
    type: String,
    default: '',
    trim: true
  },
  pendingForward: {
    status: {
      type: String,
      enum: ['None', 'Pending', 'Approved', 'Rejected'],
      default: 'None'
    },
    targetEmployee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      default: null
    },
    targetEmployeeName: {
      type: String,
      default: ''
    },
    targetEmployeeId: {
      type: String,
      default: ''
    },
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      default: null
    },
    requestedByName: {
      type: String,
      default: ''
    },
    language: {
      type: String,
      default: ''
    },
    note: {
      type: String,
      default: ''
    },
    requestedAt: {
      type: Date,
      default: null
    },
    reviewedByName: {
      type: String,
      default: ''
    },
    reviewedAt: {
      type: Date,
      default: null
    },
    rejectionReason: {
      type: String,
      default: ''
    }
  },
  // Delivery & Dispatch tracking (e.g. Shiprocket, ST Courier, Professional, etc.)
  deliveryDetails: {
    deliveryMethod: {
      type: String,
      default: '',
      trim: true
    },
    trackingNumber: {
      type: String,
      default: '',
      trim: true
    },
    trackingUrl: {
      type: String,
      default: '',
      trim: true
    },
    dispatchedDate: {
      type: Date,
      default: null
    },
    deliveredDate: {
      type: Date,
      default: null
    },
    deliveryNotes: {
      type: String,
      default: '',
      trim: true
    }
  },
  // Confirmed Order Bill / Invoice document
  billDocument: {
    url: {
      type: String,
      default: ''
    },
    filename: {
      type: String,
      default: ''
    },
    originalName: {
      type: String,
      default: ''
    },
    size: {
      type: Number,
      default: 0
    },
    mimetype: {
      type: String,
      default: ''
    },
    uploadedAt: {
      type: Date,
      default: null
    },
    uploadedBy: {
      type: String,
      default: ''
    }
  },
  // Confirmed Order Payment details & proof
  paymentDetails: {
    paymentStatus: {
      type: String,
      enum: ['Unpaid / Pending', 'Advance Paid', 'Fully Paid', 'Cash on Delivery (COD)', ''],
      default: 'Unpaid / Pending'
    },
    totalAmount: {
      type: Number,
      default: 0
    },
    amountPaid: {
      type: Number,
      default: 0
    },
    balanceDue: {
      type: Number,
      default: 0
    },
    paymentMode: {
      type: String,
      default: '',
      trim: true
    },
    transactionId: {
      type: String,
      default: '',
      trim: true
    },
    paymentDate: {
      type: Date,
      default: null
    },
    paymentProofUrl: {
      type: String,
      default: ''
    },
    paymentProofFilename: {
      type: String,
      default: ''
    },
    paymentProofOriginalName: {
      type: String,
      default: ''
    },
    paymentProofSize: {
      type: Number,
      default: 0
    },
    paymentProofMimeType: {
      type: String,
      default: ''
    },
    paymentProofUploadedAt: {
      type: Date,
      default: null
    },
    paymentProofUploadedBy: {
      type: String,
      default: ''
    },
    paymentNotes: {
      type: String,
      default: '',
      trim: true
    }
  },
  interactionHistory: [leadInteractionSchema]
}, {
  timestamps: true
});

// Indexes for fast lookup, duplicate checking, and role-based filtering
leadSchema.index({ assignedTo: 1, status: 1 });
leadSchema.index({ assignedTo: 1, nextFollowUpDate: 1 });
leadSchema.index({ normalizedPhone: 1 });
leadSchema.index({ createdAt: -1 });

// Ensure normalizedPhone is always maintained and +91 prefix is automatically applied
leadSchema.pre('validate', function() {
  if (this.phoneNumber) {
    this.normalizedPhone = normalizePhoneNumber(this.phoneNumber);
    if (this.normalizedPhone && this.normalizedPhone.length === 10) {
      this.phoneNumber = `+91 ${this.normalizedPhone}`;
    }
  }
});

export default mongoose.model('Lead', leadSchema);

