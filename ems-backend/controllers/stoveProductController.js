import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import sharp from 'sharp';
import StoveProduct from '../models/StoveProduct.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Base directories for stove assets on the server disk
export const STOVE_UPLOAD_BASE = path.join(__dirname, '..', 'uploads', 'stoves');
export const STOVE_IMAGES_DIR = path.join(STOVE_UPLOAD_BASE, 'images');
export const STOVE_VIDEOS_DIR = path.join(STOVE_UPLOAD_BASE, 'videos');
export const STOVE_CATALOGUE_DIR = path.join(STOVE_UPLOAD_BASE, 'catalogue');

// Ensure directories exist on startup
[STOVE_UPLOAD_BASE, STOVE_IMAGES_DIR, STOVE_VIDEOS_DIR, STOVE_CATALOGUE_DIR].forEach(dir => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

// Official catalogue of 15 stove products ordered from M1 to M10, then Commercial Dosa Tawas
export const DEFAULT_STOVE_PRODUCTS = [
  {
    order: 1,
    productId: 'rs-m1-eco',
    name: 'TSMG RS M1 L - SHAPE ROCKET STOVE ECO MODEL (WITHOUT FAN)',
    shortName: 'TSMG RS M1 (L-Shape Eco Without Fan)',
    modelCode: 'M1',
    category: 'Rocket Stoves',
    rawCategory: 'stoves',
    price: 4000,
    formattedPrice: '₹4,000',
    status: 'Standard',
    description: 'TSMG RS M1 Eco model rocket stove without fan. Fuel-efficient wood burning stove designed for domestic eco-friendly cooking.'
  },
  {
    order: 2,
    productId: 'rs-m2-turbo',
    name: 'TSMG RS M2 L Shape Rocket Stove Turbo Model (With Square Type Fan)',
    shortName: 'TSMG RS M2 (L-Shape Turbo With Fan)',
    modelCode: 'M2',
    category: 'Rocket Stoves',
    rawCategory: 'stoves',
    price: 5250,
    formattedPrice: '₹5,250',
    status: 'Standard',
    description: 'TSMG RS M2 L-Shape Turbo Model equipped with high-airflow square fan for rapid flame generation and smoke-free cooking.'
  },
  {
    order: 3,
    productId: 'rs-m3-eco',
    name: 'TSMG RS M3 Normal Stove Eco Model (Without Fan)',
    shortName: 'TSMG RS M3 (Normal Eco Without Fan)',
    modelCode: 'M3',
    category: 'Rocket Stoves',
    rawCategory: 'stoves',
    price: 3500,
    formattedPrice: '₹3,500',
    status: 'Standard',
    description: 'TSMG RS M3 Normal Stove Eco Model without fan. Heavy-gauge durable steel construction for standard home and catering use.'
  },
  {
    order: 4,
    productId: 'rs-m4-noframe',
    name: 'TSMG RS M4 6” Double Layer Turbo Model (Without Frame)',
    shortName: 'TSMG RS M4 (6" Double Layer Without Frame)',
    modelCode: 'M4',
    category: 'Rocket Stoves',
    rawCategory: 'stoves',
    price: 9000,
    formattedPrice: '₹9,000',
    status: 'Standard',
    description: '6-inch double layer combustion chamber without outer frame. High thermal insulation and maximum heat concentration.'
  },
  {
    order: 5,
    productId: 'rs-m5-engraving',
    name: 'TSMG RS M5 6” Single Layer Turbo Model',
    shortName: 'TSMG RS M5 (6" Single Layer Turbo)',
    modelCode: 'M5',
    category: 'Rocket Stoves',
    rawCategory: 'engraving products',
    price: 8500,
    formattedPrice: '₹8,500',
    status: 'Standard',
    description: 'TSMG RS M5 6-inch Single Layer Turbo Model with custom engraving capability. Fast combustion with forced air turbo assistance.'
  },
  {
    order: 6,
    productId: 'rs-m5-frame',
    name: 'TSMG RS M5 6” Double Layer Turbo Model (With Frame)',
    shortName: 'TSMG RS M5 (6" Double Layer With Frame)',
    modelCode: 'M5',
    category: 'Rocket Stoves',
    rawCategory: 'stoves',
    price: 10000,
    formattedPrice: '₹10,000',
    status: 'Standard',
    description: 'TSMG RS M5 6-inch double layer combustion chamber with reinforced protective frame. Ideal for outdoor cooking and durability.'
  },
  {
    order: 7,
    productId: 'rs-m6',
    name: 'TSMG RS M6 6” Double Layer Dual Turbo Model',
    shortName: 'TSMG RS M6 (6" Double Layer Dual Turbo)',
    modelCode: 'M6',
    category: 'Rocket Stoves',
    rawCategory: 'stoves',
    price: 24000,
    formattedPrice: '₹24,000',
    status: 'Standard',
    description: 'Dual burner 6-inch single layer turbo rocket stove. Run two cooking operations simultaneously with synchronized turbo airflow.'
  },
  {
    order: 8,
    productId: 'rs-m7',
    name: 'TSMG RS M7 8” Double Layer Turbo Model',
    shortName: 'TSMG RS M7 (8" Double Layer Turbo)',
    modelCode: 'M7',
    category: 'Rocket Stoves',
    rawCategory: 'stoves',
    price: 17100,
    formattedPrice: '₹17,100',
    status: 'Standard',
    description: '8-inch heavy duty double layer turbo model. Engineered for medium-sized eateries, small hotels, and high-heat cooking.'
  },
  {
    order: 9,
    productId: 'rs-m8',
    name: 'TSMG RS M8 10” Double Layer Turbo Model',
    shortName: 'TSMG RS M8 (10" Double Layer Turbo)',
    modelCode: 'M8',
    category: 'Rocket Stoves',
    rawCategory: 'stoves',
    price: 22700,
    formattedPrice: '₹22,700',
    status: 'Standard',
    description: '10-inch extra large double layer combustion stove. Powerful commercial heating output with minimal biomass fuel consumption.'
  },
  {
    order: 10,
    productId: 'rs-m9',
    name: 'TSMG RS M9 12” Double Layer Turbo Model',
    shortName: 'TSMG RS M9 (12" Double Layer Turbo)',
    modelCode: 'M9',
    category: 'Rocket Stoves',
    rawCategory: 'stoves',
    price: 28500,
    formattedPrice: '₹28,500',
    status: 'Standard',
    description: '12-inch commercial monster burner. Double-layer heat insulation with high-velocity blower for massive commercial cauldrons.'
  },
  {
    order: 11,
    productId: 'rs-m10',
    name: 'TSMG RS M10 8" & 10" Double Layer , Dual Stove Turbo Model',
    shortName: 'TSMG RS M10 (8" & 10" Double Layer Dual Turbo)',
    modelCode: 'M10',
    category: 'Rocket Stoves',
    rawCategory: 'stoves',
    price: 40000,
    formattedPrice: '₹40,000',
    status: 'Standard',
    description: 'Combined 8-inch and 10-inch dual cooking stations with independent turbo blowers. The ultimate all-in-one catering workstation.'
  },
  {
    order: 12,
    productId: 'dosa-2-2',
    name: "2' x 2' Dosa Tawa – Suitable for High-Volume Commercial Cooking",
    shortName: "2' x 2' Dosa Tawa (Commercial Cooking)",
    modelCode: 'Dosa 2x2',
    category: 'Commercial Dosa Tawas',
    rawCategory: 'stoves',
    price: 30000,
    formattedPrice: '₹30,000',
    status: 'New Arrival',
    description: '2x2 feet heavy duty cast iron / carbon steel commercial Dosa plate with high thermal retention.'
  },
  {
    order: 13,
    productId: 'dosa-2-3',
    name: "2' x 3' Dosa Tawa – Suitable for Commercial Cooking",
    shortName: "2' x 3' Dosa Tawa (Commercial Cooking)",
    modelCode: 'Dosa 2x3',
    category: 'Commercial Dosa Tawas',
    rawCategory: 'stoves',
    price: 35000,
    formattedPrice: '₹35,000',
    status: 'New Arrival',
    description: '2x3 feet commercial Dosa tawa with uniform heat dispersion across the entire griddle surface.'
  },
  {
    order: 14,
    productId: 'dosa-2-4',
    name: "2' x 4' Dosa Tawa – Suitable for Commercial Cooking",
    shortName: "2' x 4' Dosa Tawa (Commercial Cooking)",
    modelCode: 'Dosa 2x4',
    category: 'Commercial Dosa Tawas',
    rawCategory: 'stoves',
    price: 40000,
    formattedPrice: '₹40,000',
    status: 'New Arrival',
    description: '2x4 feet extended commercial Dosa plate for busy restaurants and high-volume breakfast service.'
  },
  {
    order: 15,
    productId: 'dosa-2-1-5-5',
    name: "2.5' x 4' Dosa Tawa – Suitable for High-Volume Commercial Cooking",
    shortName: "2.5' x 4' Dosa Tawa (High-Volume)",
    modelCode: 'Dosa 2.5x4',
    category: 'Commercial Dosa Tawas',
    rawCategory: 'stoves',
    price: 45000,
    formattedPrice: '₹45,000',
    status: 'New Arrival',
    description: '2.5x5 feet flagship extra-large commercial Dosa tawa for grand banquets and heavy commercial operations.'
  }
];

// Seed default stoves into MongoDB if collection is empty, and sync missing productIds
export const seedDefaultStovesIfNeeded = async () => {
  try {
    for (const item of DEFAULT_STOVE_PRODUCTS) {
      const existing = await StoveProduct.findOne({
        $or: [{ productId: item.productId }, { name: item.name }]
      });
      if (!existing) {
        await StoveProduct.create(item);
      } else {
        const updates = {};
        if (!existing.productId) updates.productId = item.productId;
        if (!existing.modelCode) updates.modelCode = item.modelCode;
        if (!existing.shortName) updates.shortName = item.shortName;
        if (existing.order === undefined || existing.order === null) updates.order = item.order;
        if (Object.keys(updates).length > 0) {
          await StoveProduct.findByIdAndUpdate(existing._id, { $set: updates });
        }
      }
    }
  } catch (err) {
    console.error('Error seeding default stove products:', err.message);
  }
};

// @desc    Get all stove products (sorted M1 -> M10 -> Dosa Tawas)
// @route   GET /api/stoves
// @access  Private (Admin & Employees)
export const getAllStoves = async (req, res) => {
  try {
    await seedDefaultStovesIfNeeded();
    const stoves = await StoveProduct.find().sort({ order: 1, createdAt: 1 });
    res.json({ success: true, count: stoves.length, stoves });
  } catch (error) {
    console.error('Get All Stoves Error:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve stove products.' });
  }
};

// @desc    Get single stove product by ID or productId
// @route   GET /api/stoves/:id
// @access  Private (Admin & Employees)
export const getStoveById = async (req, res) => {
  try {
    const { id } = req.params;
    let stove = null;
    if (id.match(/^[0-9a-fA-F]{24}$/)) {
      stove = await StoveProduct.findById(id);
    }
    if (!stove) {
      stove = await StoveProduct.findOne({ productId: id });
    }
    if (!stove) {
      return res.status(404).json({ success: false, message: 'Stove product not found.' });
    }
    res.json({ success: true, stove });
  } catch (error) {
    console.error('Get Stove By ID Error:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve stove product.' });
  }
};

// @desc    Upload images for a stove (processed with sharp for ultra-fast serving, stored on server disk)
// @route   POST /api/stoves/:id/images
// @access  Private (Admin only)
export const uploadStoveImages = async (req, res) => {
  try {
    const { id } = req.params;
    const stove = await StoveProduct.findById(id) || await StoveProduct.findOne({ productId: id });
    if (!stove) {
      return res.status(404).json({ success: false, message: 'Stove product not found.' });
    }

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ success: false, message: 'No images provided for upload.' });
    }

    const uploadedImages = [];

    for (const file of req.files) {
      const uniqueId = `${Date.now()}_${Math.round(Math.random() * 1e6)}`;
      const baseFilename = `stove_${stove.modelCode || 'model'}_${uniqueId}`;
      const mainFilename = `${baseFilename}.webp`;
      const thumbFilename = `thumb_${baseFilename}.webp`;

      const mainFilePath = path.join(STOVE_IMAGES_DIR, mainFilename);
      const thumbFilePath = path.join(STOVE_IMAGES_DIR, thumbFilename);

      // Fast image processing with Sharp:
      // 1. Full Image: compressed WebP, max 1600x1600, quality 82 (ultra fast, high clarity)
      await sharp(file.buffer)
        .rotate() // auto-orient based on EXIF
        .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82, effort: 4 })
        .toFile(mainFilePath);

      // 2. Thumbnail: fast loading, max 400x400, quality 75
      await sharp(file.buffer)
        .rotate()
        .resize(400, 400, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 75, effort: 3 })
        .toFile(thumbFilePath);

      const mainStats = fs.statSync(mainFilePath);

      const imageRecord = {
        url: `/uploads/stoves/images/${mainFilename}`,
        thumbnailUrl: `/uploads/stoves/images/${thumbFilename}`,
        filename: mainFilename,
        originalName: file.originalname || mainFilename,
        size: mainStats.size,
        createdAt: new Date()
      };

      stove.images.push(imageRecord);
      uploadedImages.push(imageRecord);
    }

    // Ensure productId exists before saving
    if (!stove.productId) {
      const match = DEFAULT_STOVE_PRODUCTS.find(p => p.name === stove.name);
      stove.productId = match?.productId || `stove_${stove._id}`;
    }

    const updatedStove = await StoveProduct.findByIdAndUpdate(
      stove._id,
      {
        $set: { productId: stove.productId },
        $push: { images: { $each: uploadedImages } }
      },
      { new: true, runValidators: false }
    );

    res.json({
      success: true,
      message: `Successfully uploaded and optimized ${uploadedImages.length} image(s).`,
      stove: updatedStove || stove,
      newImages: uploadedImages
    });
  } catch (error) {
    console.error('Upload Stove Images Error:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to upload stove images.' });
  }
};

// @desc    Upload videos for a stove (stored on server disk)
// @route   POST /api/stoves/:id/videos
// @access  Private (Admin only)
export const uploadStoveVideos = async (req, res) => {
  try {
    const { id } = req.params;
    const stove = await StoveProduct.findById(id) || await StoveProduct.findOne({ productId: id });
    if (!stove) {
      return res.status(404).json({ success: false, message: 'Stove product not found.' });
    }

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ success: false, message: 'No video files provided for upload.' });
    }

    const uploadedVideos = [];

    for (const file of req.files) {
      const videoRecord = {
        url: `/uploads/stoves/videos/${file.filename}`,
        filename: file.filename,
        originalName: file.originalname || file.filename,
        title: req.body.title || file.originalname || 'Demo Video',
        size: file.size,
        createdAt: new Date()
      };

      stove.videos.push(videoRecord);
      uploadedVideos.push(videoRecord);
    }

    // Ensure productId exists before saving
    if (!stove.productId) {
      const match = DEFAULT_STOVE_PRODUCTS.find(p => p.name === stove.name);
      stove.productId = match?.productId || `stove_${stove._id}`;
    }

    const updatedStove = await StoveProduct.findByIdAndUpdate(
      stove._id,
      {
        $set: { productId: stove.productId },
        $push: { videos: { $each: uploadedVideos } }
      },
      { new: true, runValidators: false }
    );

    res.json({
      success: true,
      message: `Successfully uploaded ${uploadedVideos.length} video(s).`,
      stove: updatedStove || stove,
      newVideos: uploadedVideos
    });

    res.json({
      success: true,
      message: `Successfully uploaded ${uploadedVideos.length} video(s).`,
      stove,
      newVideos: uploadedVideos
    });
  } catch (error) {
    console.error('Upload Stove Videos Error:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to upload stove videos.' });
  }
};

// @desc    Delete an image from a stove (deletes from server disk and removes from DB)
// @route   DELETE /api/stoves/:id/images/:imageId
// @access  Private (Admin only)
export const deleteStoveImage = async (req, res) => {
  try {
    const { id, imageId } = req.params;
    const stove = await StoveProduct.findById(id) || await StoveProduct.findOne({ productId: id });
    if (!stove) {
      return res.status(404).json({ success: false, message: 'Stove product not found.' });
    }

    const image = stove.images.id(imageId);
    if (!image) {
      return res.status(404).json({ success: false, message: 'Image not found on this stove.' });
    }

    // Remove files from disk safely
    try {
      if (image.filename) {
        const fullPath = path.join(STOVE_IMAGES_DIR, image.filename);
        if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);

        const thumbFilename = `thumb_${image.filename}`;
        const thumbPath = path.join(STOVE_IMAGES_DIR, thumbFilename);
        if (fs.existsSync(thumbPath)) fs.unlinkSync(thumbPath);
      }
    } catch (fsErr) {
      console.warn('Warning: Could not remove image file from disk:', fsErr.message);
    }

    stove.images.pull(imageId);
    await stove.save();

    res.json({ success: true, message: 'Image deleted successfully from server disk.', stove });
  } catch (error) {
    console.error('Delete Stove Image Error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete stove image.' });
  }
};

// @desc    Delete a video from a stove (deletes from server disk and removes from DB)
// @route   DELETE /api/stoves/:id/videos/:videoId
// @access  Private (Admin only)
export const deleteStoveVideo = async (req, res) => {
  try {
    const { id, videoId } = req.params;
    const stove = await StoveProduct.findById(id) || await StoveProduct.findOne({ productId: id });
    if (!stove) {
      return res.status(404).json({ success: false, message: 'Stove product not found.' });
    }

    const video = stove.videos.id(videoId);
    if (!video) {
      return res.status(404).json({ success: false, message: 'Video not found on this stove.' });
    }

    // Remove file from disk safely
    try {
      if (video.filename) {
        const fullPath = path.join(STOVE_VIDEOS_DIR, video.filename);
        if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
      }
    } catch (fsErr) {
      console.warn('Warning: Could not remove video file from disk:', fsErr.message);
    }

    stove.videos.pull(videoId);
    await stove.save();

    res.json({ success: true, message: 'Video deleted successfully from server disk.', stove });
  } catch (error) {
    console.error('Delete Stove Video Error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete stove video.' });
  }
};

// @desc    Update stove product details (price, status, description)
// @route   PUT /api/stoves/:id
// @access  Private (Admin only)
export const updateStoveDetails = async (req, res) => {
  try {
    const { id } = req.params;
    const { price, status, description, shortName } = req.body;

    const stove = await StoveProduct.findById(id) || await StoveProduct.findOne({ productId: id });
    if (!stove) {
      return res.status(404).json({ success: false, message: 'Stove product not found.' });
    }

    if (price !== undefined && !isNaN(price)) {
      stove.price = Number(price);
      stove.formattedPrice = `₹${stove.price.toLocaleString('en-IN')}`;
    }
    if (status !== undefined) stove.status = status;
    if (description !== undefined) stove.description = description;
    if (shortName !== undefined) stove.shortName = shortName;

    await stove.save();
    res.json({ success: true, message: 'Stove updated successfully.', stove });
  } catch (error) {
    console.error('Update Stove Error:', error);
    res.status(500).json({ success: false, message: 'Failed to update stove product.' });
  }
};

// @desc    Direct image streaming endpoint (public with CORS so images always load)
// @route   GET /api/stoves/media/image/:filename
// @access  Public
export const getStoveImageMedia = (req, res) => {
  try {
    const rawParam = req.params.filename || '';
    const filename = path.basename(rawParam);
    if (!filename) {
      return res.status(400).send('Filename is required.');
    }

    const filePath = path.join(STOVE_IMAGES_DIR, filename);

    // 1. Check primary image location
    if (fs.existsSync(filePath)) {
      const ext = path.extname(filename).toLowerCase();
      const mimeTypes = {
        '.webp': 'image/webp',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.png': 'image/png',
        '.gif': 'image/gif',
        '.svg': 'image/svg+xml'
      };
      const headers = {
        'Content-Type': mimeTypes[ext] || 'image/webp',
        'Cache-Control': 'public, max-age=604800, stale-while-revalidate=86400',
        'Access-Control-Allow-Origin': '*'
      };
      if (req.query.download === 'true' || req.query.dl === '1') {
        headers['Content-Disposition'] = `attachment; filename="${filename}"`;
      }
      res.set(headers);
      return fs.createReadStream(filePath).pipe(res);
    }

    // 2. If thumbnail was requested (e.g. thumb_stove_...) but missing, fallback to full image
    if (filename.startsWith('thumb_')) {
      const nonThumbFilename = filename.replace(/^thumb_/, '');
      const nonThumbPath = path.join(STOVE_IMAGES_DIR, nonThumbFilename);
      if (fs.existsSync(nonThumbPath)) {
        const headers = {
          'Content-Type': 'image/webp',
          'Cache-Control': 'public, max-age=604800, stale-while-revalidate=86400',
          'Access-Control-Allow-Origin': '*'
        };
        if (req.query.download === 'true' || req.query.dl === '1') {
          headers['Content-Disposition'] = `attachment; filename="${nonThumbFilename}"`;
        }
        res.set(headers);
        return fs.createReadStream(nonThumbPath).pipe(res);
      }
    }

    // 3. Fallback: check STOVE_UPLOAD_BASE directly
    const fallbackPath = path.join(STOVE_UPLOAD_BASE, filename);
    if (fs.existsSync(fallbackPath)) {
      const headers = {
        'Content-Type': 'image/webp',
        'Cache-Control': 'public, max-age=604800, stale-while-revalidate=86400',
        'Access-Control-Allow-Origin': '*'
      };
      if (req.query.download === 'true' || req.query.dl === '1') {
        headers['Content-Disposition'] = `attachment; filename="${filename}"`;
      }
      res.set(headers);
      return fs.createReadStream(fallbackPath).pipe(res);
    }

    return res.status(404).send('Image not found.');
  } catch (err) {
    console.error('getStoveImageMedia error:', err);
    res.status(500).send('Internal server error loading image.');
  }
};

// @desc    Direct video streaming endpoint with Range header support (206 Partial Content)
// @route   GET /api/stoves/media/video/:filename
// @access  Public
export const getStoveVideoMedia = (req, res) => {
  try {
    const rawParam = req.params.filename || '';
    const filename = path.basename(rawParam);
    if (!filename) {
      return res.status(400).send('Filename is required.');
    }

    const filePath = path.join(STOVE_VIDEOS_DIR, filename);
    if (!fs.existsSync(filePath)) {
      return res.status(404).send('Video not found.');
    }

    const stat = fs.statSync(filePath);
    const fileSize = stat.size;
    const range = req.headers.range;
    const ext = path.extname(filename).toLowerCase();
    const mimeTypes = {
      '.mp4': 'video/mp4',
      '.webm': 'video/webm',
      '.mov': 'video/quicktime',
      '.mkv': 'video/x-matroska',
      '.avi': 'video/x-msvideo',
      '.m4v': 'video/mp4'
    };
    const contentType = mimeTypes[ext] || 'video/mp4';

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

      if (start >= fileSize) {
        res.status(416).send('Requested range not satisfiable\n' + start + ' >= ' + fileSize);
        return;
      }

      const chunksize = (end - start) + 1;
      const file = fs.createReadStream(filePath, { start, end });
      const head = {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunksize,
        'Content-Type': contentType,
        'Access-Control-Allow-Origin': '*'
      };
      if (req.query.download === 'true' || req.query.dl === '1') {
        head['Content-Disposition'] = `attachment; filename="${filename}"`;
      }
      res.writeHead(206, head);
      file.pipe(res);
    } else {
      const head = {
        'Content-Length': fileSize,
        'Content-Type': contentType,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'public, max-age=604800',
        'Access-Control-Allow-Origin': '*'
      };
      if (req.query.download === 'true' || req.query.dl === '1') {
        head['Content-Disposition'] = `attachment; filename="${filename}"`;
      }
      res.writeHead(200, head);
      fs.createReadStream(filePath).pipe(res);
    }
  } catch (err) {
    console.error('getStoveVideoMedia error:', err);
    res.status(500).send('Internal server error streaming video.');
  }
};

// ==========================================
// MASTER PRODUCT CATALOGUE CONTROLLER (PDF)
// ==========================================

// @desc    Upload or replace complete master catalogue PDF
// @route   POST /api/stoves/catalogue
// @access  Private (Admin only)
export const uploadMasterCatalogue = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please upload a valid catalogue document (PDF).' });
    }

    const meta = {
      filename: req.file.filename,
      originalName: req.file.originalname,
      size: req.file.size,
      formattedSize: `${(req.file.size / (1024 * 1024)).toFixed(2)} MB`,
      updatedAt: new Date(),
      title: req.body.title || 'The SM Groups Complete Product Catalogue'
    };

    const metaPath = path.join(STOVE_CATALOGUE_DIR, 'catalogue_meta.json');
    fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2), 'utf-8');

    res.json({
      success: true,
      message: 'Master Product Catalogue uploaded successfully.',
      catalogue: {
        ...meta,
        downloadUrl: '/api/stoves/catalogue/download',
        viewUrl: '/api/stoves/catalogue/file'
      }
    });
  } catch (err) {
    console.error('Upload Master Catalogue Error:', err);
    res.status(500).json({ success: false, message: 'Failed to upload master catalogue.' });
  }
};

// @desc    Get master catalogue metadata
// @route   GET /api/stoves/catalogue
// @access  Public / Authenticated
export const getMasterCatalogue = async (req, res) => {
  try {
    const metaPath = path.join(STOVE_CATALOGUE_DIR, 'catalogue_meta.json');
    if (!fs.existsSync(metaPath)) {
      return res.json({ success: true, exists: false, catalogue: null });
    }

    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
    const filePath = path.join(STOVE_CATALOGUE_DIR, meta.filename);
    if (!fs.existsSync(filePath)) {
      return res.json({ success: true, exists: false, catalogue: null });
    }

    res.json({
      success: true,
      exists: true,
      catalogue: {
        ...meta,
        downloadUrl: '/api/stoves/catalogue/download',
        viewUrl: '/api/stoves/catalogue/file'
      }
    });
  } catch (err) {
    console.error('Get Master Catalogue Error:', err);
    res.status(500).json({ success: false, message: 'Failed to retrieve catalogue metadata.' });
  }
};

// @desc    Download master catalogue PDF attachment
// @route   GET /api/stoves/catalogue/download
// @access  Public
export const downloadMasterCatalogue = (req, res) => {
  try {
    const metaPath = path.join(STOVE_CATALOGUE_DIR, 'catalogue_meta.json');
    if (!fs.existsSync(metaPath)) {
      return res.status(404).send('Catalogue not found.');
    }

    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
    const filePath = path.join(STOVE_CATALOGUE_DIR, meta.filename);
    if (!fs.existsSync(filePath)) {
      return res.status(404).send('Catalogue file missing.');
    }

    const downloadName = meta.originalName || 'The_SM_Groups_Product_Catalogue.pdf';
    res.download(filePath, downloadName, (err) => {
      if (err && !res.headersSent) {
        console.error('Download error:', err);
        res.status(500).send('Error downloading catalogue.');
      }
    });
  } catch (err) {
    console.error('Download Master Catalogue Error:', err);
    res.status(500).send('Error downloading catalogue.');
  }
};

// @desc    View master catalogue PDF inline in browser
// @route   GET /api/stoves/catalogue/file
// @access  Public
export const viewMasterCatalogue = (req, res) => {
  try {
    const metaPath = path.join(STOVE_CATALOGUE_DIR, 'catalogue_meta.json');
    if (!fs.existsSync(metaPath)) {
      return res.status(404).send('Catalogue not found.');
    }

    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
    const filePath = path.join(STOVE_CATALOGUE_DIR, meta.filename);
    if (!fs.existsSync(filePath)) {
      return res.status(404).send('Catalogue file missing.');
    }

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'inline',
      'Cache-Control': 'public, max-age=86400',
      'Access-Control-Allow-Origin': '*'
    });
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    console.error('View Master Catalogue Error:', err);
    res.status(500).send('Error viewing catalogue.');
  }
};

// @desc    Delete master catalogue
// @route   DELETE /api/stoves/catalogue
// @access  Private (Admin only)
export const deleteMasterCatalogue = (req, res) => {
  try {
    const metaPath = path.join(STOVE_CATALOGUE_DIR, 'catalogue_meta.json');
    if (fs.existsSync(metaPath)) {
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
        const filePath = path.join(STOVE_CATALOGUE_DIR, meta.filename);
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } catch (e) {}
      fs.unlinkSync(metaPath);
    }
    res.json({ success: true, message: 'Master catalogue deleted successfully.' });
  } catch (err) {
    console.error('Delete Master Catalogue Error:', err);
    res.status(500).json({ success: false, message: 'Failed to delete master catalogue.' });
  }
};
