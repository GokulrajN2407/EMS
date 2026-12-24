import mongoose from 'mongoose';

const chatMessageSchema = new mongoose.Schema({
  senderId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    index: true
  },
  senderName: {
    type: String,
    required: true,
    trim: true
  },
  senderRole: {
    type: String,
    default: 'employee'
  },
  senderEmployeeId: {
    type: String,
    default: ''
  },
  senderDepartment: {
    type: String,
    default: ''
  },
  text: {
    type: String,
    required: [true, 'Message text is required'],
    trim: true,
    maxlength: 2000
  }
}, { timestamps: true });

chatMessageSchema.index({ createdAt: -1 });

export default mongoose.model('ChatMessage', chatMessageSchema);
