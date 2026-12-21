import mongoose from 'mongoose';

const welderAdvanceSchema = new mongoose.Schema({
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
  amount: {
    type: Number,
    required: [true, 'Advance amount is required'],
    min: [1, 'Advance amount must be greater than 0']
  },
  paymentMode: {
    type: String,
    enum: ['Cash', 'UPI', 'Bank'],
    default: 'Cash'
  },
  notes: {
    type: String,
    default: '',
    trim: true
  },
  givenBy: {
    type: mongoose.Schema.Types.ObjectId,
    default: null
  },
  givenByName: {
    type: String,
    default: ''
  },
  isDeducted: {
    type: Boolean,
    default: false,
    index: true
  },
  settledWeekEnd: {
    type: String,
    default: ''
  }
}, { timestamps: true });

export default mongoose.model('WelderAdvance', welderAdvanceSchema);
