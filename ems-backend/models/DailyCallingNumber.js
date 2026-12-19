import mongoose from 'mongoose';

const dailyCallingNumberSchema = new mongoose.Schema({
  employee: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    required: true
  },
  employeeName: {
    type: String,
    default: ''
  },
  employeeId: {
    type: String,
    default: ''
  },
  date: {
    type: String, // YYYY-MM-DD (IST)
    required: true,
    index: true
  },
  phoneNumber: {
    type: String,
    required: true,
    trim: true
  }
}, { timestamps: true });

dailyCallingNumberSchema.index({ employee: 1, date: 1 }, { unique: true });

export default mongoose.model('DailyCallingNumber', dailyCallingNumberSchema);
