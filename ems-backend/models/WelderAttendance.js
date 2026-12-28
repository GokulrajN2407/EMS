import mongoose from 'mongoose';

const welderAttendanceSchema = new mongoose.Schema({
  welderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Welder',
    required: true,
    index: true
  },
  date: {
    type: String, // YYYY-MM-DD
    required: true,
    trim: true,
    index: true
  },
  status: {
    type: String,
    enum: ['Present', 'Half Day', 'Absent'],
    required: true,
    default: 'Present'
  },
  dailyAmount: {
    type: Number,
    default: 0,
    min: 0
  },
  photoUrl: {
    type: String,
    default: '',
    trim: true
  },
  photoUrl2: {
    type: String,
    default: '',
    trim: true
  },
  stoveModel: {
    type: String,
    default: '',
    trim: true
  },
  // Welder self check-in / check-out tracking
  checkInAt: {
    type: Date,
    default: null
  },
  checkInPhotoUrl: {
    type: String,
    default: '',
    trim: true
  },
  checkInLat: {
    type: Number,
    default: null
  },
  checkInLng: {
    type: Number,
    default: null
  },
  checkInAddress: {
    type: String,
    default: '',
    trim: true
  },
  checkOutAt: {
    type: Date,
    default: null
  },
  checkOutPhotoUrl: {
    type: String,
    default: '',
    trim: true
  },
  checkOutLat: {
    type: Number,
    default: null
  },
  checkOutLng: {
    type: Number,
    default: null
  },
  checkOutAddress: {
    type: String,
    default: '',
    trim: true
  },
  workingMinutes: {
    type: Number,
    default: 0,
    min: 0
  },
  source: {
    type: String,
    enum: ['admin', 'welder'],
    default: 'admin'
  },
  // Admin Extra Time / Overtime entry
  extraHours: {
    type: Number,
    default: 0,
    min: 0
  },
  extraAmount: {
    type: Number,
    default: 0,
    min: 0
  },
  extraRemark: {
    type: String,
    default: '',
    trim: true
  },
  notes: {
    type: String,
    default: '',
    trim: true
  },
  markedBy: {
    type: mongoose.Schema.Types.ObjectId,
    default: null
  },
  markedByName: {
    type: String,
    default: ''
  },
  isPaid: {
    type: Boolean,
    default: false,
    index: true
  },
  paidAt: {
    type: Date,
    default: null
  },
  paymentMode: {
    type: String,
    enum: ['Cash', 'UPI', 'Bank', ''],
    default: ''
  },
  paymentProofUrl: {
    type: String,
    default: '',
    trim: true
  },
  paymentRef: {
    type: String,
    default: '',
    trim: true
  },
  settledWeekEnd: {
    type: String,
    default: ''
  }
}, { timestamps: true });

welderAttendanceSchema.index({ welderId: 1, date: 1 }, { unique: true });

export default mongoose.model('WelderAttendance', welderAttendanceSchema);
