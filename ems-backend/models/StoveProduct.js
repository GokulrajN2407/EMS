import mongoose from 'mongoose';

const stoveImageSchema = new mongoose.Schema({
  url: {
    type: String,
    required: true
  },
  thumbnailUrl: {
    type: String,
    required: true
  },
  filename: {
    type: String,
    required: true
  },
  originalName: {
    type: String,
    default: ''
  },
  size: {
    type: Number,
    default: 0
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
}, { _id: true });

const stoveVideoSchema = new mongoose.Schema({
  url: {
    type: String,
    required: true
  },
  filename: {
    type: String,
    required: true
  },
  originalName: {
    type: String,
    default: ''
  },
  title: {
    type: String,
    default: ''
  },
  size: {
    type: Number,
    default: 0
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
}, { _id: true });

const stoveProductSchema = new mongoose.Schema({
  productId: {
    type: String,
    trim: true,
    index: true,
    default: function() {
      return this._id ? this._id.toString() : `stove_${Date.now()}`;
    }
  },
  name: {
    type: String,
    required: true,
    trim: true,
    index: true
  },
  shortName: {
    type: String,
    default: '',
    trim: true
  },
  modelCode: {
    type: String,
    default: '',
    trim: true
  },
  category: {
    type: String,
    default: 'Rocket Stoves',
    trim: true
  },
  rawCategory: {
    type: String,
    default: 'stoves',
    trim: true
  },
  price: {
    type: Number,
    default: 0
  },
  formattedPrice: {
    type: String,
    default: '₹0'
  },
  status: {
    type: String,
    enum: ['Standard', 'New Arrival', 'Popular', 'In Stock', 'Out of Stock'],
    default: 'Standard'
  },
  description: {
    type: String,
    default: '',
    trim: true
  },
  order: {
    type: Number,
    default: 0,
    index: true
  },
  images: [stoveImageSchema],
  videos: [stoveVideoSchema]
}, {
  timestamps: true
});

export default mongoose.model('StoveProduct', stoveProductSchema);
