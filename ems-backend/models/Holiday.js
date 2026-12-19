import mongoose from 'mongoose';

const holidaySchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Holiday name is required'],
    trim: true
  },
  date: {
    type: String, // Format: YYYY-MM-DD
    required: [true, 'Holiday date is required'],
    unique: true,
    trim: true,
    index: true
  },
  type: {
    type: String,
    enum: ['Company Holiday', 'Public Holiday', 'Festival', 'Optional Holiday'],
    default: 'Company Holiday'
  },
  description: {
    type: String,
    trim: true,
    default: ''
  },
  createdBy: {
    type: String,
    default: 'Admin'
  }
}, {
  timestamps: true
});

// Case-insensitive sorting index on date
holidaySchema.index({ date: 1 });

export default mongoose.model('Holiday', holidaySchema);
