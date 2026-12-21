import mongoose from 'mongoose';

const welderSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Welder name is required'],
    trim: true,
    index: true
  },
  phone: {
    type: String,
    default: '',
    trim: true
  },
  defaultDailyWage: {
    type: Number,
    default: 0,
    min: 0
  },
  notes: {
    type: String,
    default: '',
    trim: true
  },
  isActive: {
    type: Boolean,
    default: true,
    index: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    default: null
  },
  createdByName: {
    type: String,
    default: ''
  }
}, { timestamps: true });

export default mongoose.model('Welder', welderSchema);
