import mongoose from 'mongoose';

const chatMessageSchema = new mongoose.Schema({
  roomType: {
    type: String,
    enum: ['global', 'team', 'direct'],
    default: 'global',
    index: true
  },
  roomKey: {
    type: String,
    default: 'global',
    index: true
  },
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
  recipientId: {
    type: mongoose.Schema.Types.ObjectId,
    default: null
  },
  recipientName: {
    type: String,
    default: ''
  },
  text: {
    type: String,
    required: [true, 'Message text is required'],
    trim: true,
    maxlength: 2000
  },
  readBy: [{
    type: mongoose.Schema.Types.ObjectId
  }]
}, { timestamps: true });

chatMessageSchema.index({ roomKey: 1, createdAt: -1 });
chatMessageSchema.index({ recipientId: 1, createdAt: -1 });

export default mongoose.model('ChatMessage', chatMessageSchema);
