import mongoose from 'mongoose';

const PhotoSchema = new mongoose.Schema({
  url: {
    type: String,
    required: true
  },
  caption: {
    type: String,
    default: ''
  },
  uploadedAt: {
    type: Date,
    default: Date.now
  }
});

const ReactionSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false
  },
  employeeId: {
    type: String,
    default: ''
  },
  userName: {
    type: String,
    default: 'Staff Member'
  },
  emoji: {
    type: String,
    enum: ['❤️', '🎉', '👏', '🔥', '✨', '😍', '🙌'],
    default: '❤️'
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

const MemoryAlbumSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Album title is required'],
      trim: true
    },
    festivalName: {
      type: String,
      default: 'Festival Celebration',
      trim: true
    },
    eventDate: {
      type: String, // YYYY-MM-DD
      required: [true, 'Event date is required']
    },
    description: {
      type: String,
      default: ''
    },
    coverImage: {
      type: String,
      default: ''
    },
    photos: [PhotoSchema],
    showPopup: {
      type: Boolean,
      default: true
    },
    popupDurationDays: {
      type: Number,
      default: 2
    },
    popupExpiresAt: {
      type: Date
    },
    reactions: [ReactionSchema],
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    creatorName: {
      type: String,
      default: 'Admin'
    },
    pinned: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true
  }
);

// Auto-calculate popupExpiresAt before saving if not explicitly set
MemoryAlbumSchema.pre('save', function (next) {
  if (this.showPopup && !this.popupExpiresAt) {
    const duration = this.popupDurationDays || 2;
    // Set expiry from now or event date + duration
    this.popupExpiresAt = new Date(Date.now() + duration * 24 * 60 * 60 * 1000);
  }
  // If no cover image set but photos exist, use the first photo as cover
  if (!this.coverImage && this.photos && this.photos.length > 0) {
    this.coverImage = this.photos[0].url;
  }
  if (typeof next === 'function') {
    next();
  }
});

// Index for fast query of active popups & gallery sorting
MemoryAlbumSchema.index({ showPopup: 1, popupExpiresAt: 1 });
MemoryAlbumSchema.index({ eventDate: -1 });

export default mongoose.model('MemoryAlbum', MemoryAlbumSchema);
