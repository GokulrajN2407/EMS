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
  settledWeekEnd: {
    type: String,
    default: ''
  }
}, { timestamps: true });

welderAttendanceSchema.index({ welderId: 1, date: 1 }, { unique: true });

export default mongoose.model('WelderAttendance', welderAttendanceSchema);
