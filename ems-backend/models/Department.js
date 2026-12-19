import mongoose from 'mongoose';

const departmentSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Department name is required'],
    trim: true
  },
  description: {
    type: String,
    trim: true,
    default: ''
  },
  color: {
    type: String,
    default: '#DC2C2B'
  },
  head: {
    type: String,
    trim: true,
    default: ''
  },
  teamLeader: {
    type: String,
    trim: true,
    default: ''
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Case-insensitive index on name
departmentSchema.index({ name: 1 }, { collation: { locale: 'en', strength: 2 } });

export default mongoose.model('Department', departmentSchema);
