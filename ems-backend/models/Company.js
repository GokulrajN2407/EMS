import mongoose from 'mongoose';

const companySchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    unique: true
  },
  logo: {
    type: String,
    default: ''
  },
  address: {
    type: String,
    default: '',
    trim: true
  },
  gst: {
    type: String,
    default: '',
    trim: true
  },
  phone: {
    type: String,
    default: '',
    trim: true
  },
  email: {
    type: String,
    default: '',
    trim: true
  },
  bankDetails: {
    accountName: { type: String, default: '' },
    bankName: { type: String, default: '' },
    accountNumber: { type: String, default: '' },
    ifscCode: { type: String, default: '' },
    branchName: { type: String, default: '' }
  },
  signature: {
    type: String,
    default: ''
  },
  upiQr: {
    type: String,
    default: ''
  },
  themeColor: {
    type: String,
    default: '#d60000'
  },
  defaultDiscount: {
    type: Number,
    default: 0
  },
  defaultGstRate: {
    type: Number,
    default: 0
  },
  defaultHsn: {
    type: String,
    default: '7321'
  },
  isDefault: {
    type: Boolean,
    default: false,
    index: true
  }
}, {
  timestamps: true
});

export default mongoose.model('Company', companySchema);
