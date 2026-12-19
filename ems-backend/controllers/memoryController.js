import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import MemoryAlbum from '../models/MemoryAlbum.js';
import ActivityLog from '../models/ActivityLog.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * @desc    Get all memory albums with optional search/year filtering
 * @route   GET /api/memories
 * @access  Private (Admin & Employees)
 */
export const getAlbums = async (req, res) => {
  try {
    const { search, year, festival } = req.query;
    const query = {};

    if (year) {
      query.eventDate = { $regex: `^${year}` };
    }

    if (festival && festival !== 'All') {
      query.festivalName = festival;
    }

    if (search && search.trim()) {
      const s = search.trim();
      query.$or = [
        { title: { $regex: s, $options: 'i' } },
        { festivalName: { $regex: s, $options: 'i' } },
        { description: { $regex: s, $options: 'i' } }
      ];
    }

    const albums = await MemoryAlbum.find(query)
      .sort({ pinned: -1, eventDate: -1, createdAt: -1 })
      .lean();

    res.json(albums);
  } catch (error) {
    console.error('Get Albums Error:', error);
    res.status(500).json({ message: 'Error fetching celebration albums: ' + error.message });
  }
};

/**
 * @desc    Get active celebration albums for 2-day welcome popup & banner
 * @route   GET /api/memories/active-popups
 * @access  Private (Admin & Employees)
 */
export const getActivePopups = async (req, res) => {
  try {
    const now = new Date();
    const activeAlbums = await MemoryAlbum.find({
      showPopup: true,
      popupExpiresAt: { $gt: now }
    })
      .sort({ pinned: -1, createdAt: -1 })
      .lean();

    res.json(activeAlbums);
  } catch (error) {
    console.error('Get Active Popups Error:', error);
    res.status(500).json({ message: 'Error fetching active popups: ' + error.message });
  }
};

/**
 * @desc    Get single album details by ID
 * @route   GET /api/memories/:id
 * @access  Private
 */
export const getAlbumById = async (req, res) => {
  try {
    const album = await MemoryAlbum.findById(req.params.id);
    if (!album) {
      return res.status(400).json({ message: 'Memory album not found' });
    }
    res.json(album);
  } catch (error) {
    console.error('Get Album By ID Error:', error);
    res.status(500).json({ message: 'Error fetching album: ' + error.message });
  }
};

/**
 * @desc    Directly stream a memory photo (public, CORS-enabled, handles disk + base64)
 * @route   GET /api/memories/photo/:filename
 * @access  Public
 */
export const getMemoryPhoto = async (req, res) => {
  try {
    const rawParam = req.params.filename || '';
    const filename = path.basename(rawParam);
    const uploadDir = path.join(__dirname, '..', 'uploads', 'memories');
    const filePath = path.join(uploadDir, filename);

    // 1. Try reading directly from disk
    if (fs.existsSync(filePath)) {
      const ext = path.extname(filename).toLowerCase();
      const mimeTypes = {
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.png': 'image/png',
        '.webp': 'image/webp',
        '.gif': 'image/gif',
        '.svg': 'image/svg+xml'
      };
      res.set({
        'Content-Type': mimeTypes[ext] || 'image/jpeg',
        'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800',
        'Access-Control-Allow-Origin': '*'
      });
      return fs.createReadStream(filePath).pipe(res);
    }

    // 2. Fallback: Search MemoryAlbum database in case photo was stored as Base64 Data URI
    const query = {
      $or: [
        { 'photos.url': { $regex: filename, $options: 'i' } },
        { coverImage: { $regex: filename, $options: 'i' } }
      ]
    };
    const album = await MemoryAlbum.findOne(query).lean();
    if (album) {
      const photo = album.photos?.find(p => p.url && p.url.includes(filename));
      const targetUrl = photo?.url || album.coverImage;
      if (targetUrl && targetUrl.startsWith('data:')) {
        const match = targetUrl.match(/^data:([^;]+);base64,(.+)$/);
        if (match) {
          const buffer = Buffer.from(match[2], 'base64');
          res.set({
            'Content-Type': match[1] || 'image/jpeg',
            'Content-Length': buffer.length,
            'Cache-Control': 'public, max-age=86400',
            'Access-Control-Allow-Origin': '*'
          });
          return res.send(buffer);
        }
      }
    }

    // 3. Fallback: Return festive celebration SVG placeholder
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400" viewBox="0 0 600 400"><rect width="600" height="400" fill="#0f172a"/><circle cx="300" cy="180" r="45" fill="#f59e0b"/><path d="M120 340l120-130 90 95 80-85 110 120z" fill="#334155"/><text x="300" y="375" fill="#94a3b8" font-family="system-ui, sans-serif" font-size="16" font-weight="bold" text-anchor="middle">Celebration Photograph</text></svg>`;
    res.set({
      'Content-Type': 'image/svg+xml',
      'Cache-Control': 'public, max-age=3600',
      'Access-Control-Allow-Origin': '*'
    });
    return res.send(svg);
  } catch (err) {
    console.error('getMemoryPhoto error:', err);
    res.status(500).send('Error loading photo');
  }
};

/**
 * @desc    Create a new celebration album
 * @route   POST /api/memories
 * @access  Private (Admin Only)
 */
export const createAlbum = async (req, res) => {
  try {
    const {
      title,
      festivalName = 'Festival Celebration',
      eventDate,
      description = '',
      showPopup = true,
      popupDurationDays = 2,
      coverImage = '',
      photosJson = '[]'
    } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ message: 'Album title is required.' });
    }

    if (!eventDate) {
      return res.status(400).json({ message: 'Event date is required.' });
    }

    const durationDays = Number(popupDurationDays) || 2;
    const isShowPopup = showPopup === true || showPopup === 'true';
    const expiresAt = isShowPopup
      ? new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000)
      : null;

    let parsedPhotos = [];

    // 1. Photos from multer file uploads (use /api/memories/photo/:filename for reliable serving)
    if (req.files && req.files.length > 0) {
      req.files.forEach((file) => {
        const photoUrl = `/api/memories/photo/${file.filename}`;
        parsedPhotos.push({
          url: photoUrl,
          caption: '',
          uploadedAt: new Date()
        });
      });
    }

    // 2. Photos from JSON payload (e.g. base64 or remote URLs)
    if (photosJson) {
      try {
        const extraPhotos = typeof photosJson === 'string' ? JSON.parse(photosJson) : photosJson;
        if (Array.isArray(extraPhotos)) {
          // If multer produced no files, or if base64 payload is provided
          if (parsedPhotos.length === 0) {
            extraPhotos.forEach(p => {
              if (p && p.url) {
                parsedPhotos.push({
                  url: p.url,
                  caption: p.caption || '',
                  uploadedAt: new Date()
                });
              }
            });
          }
        }
      } catch (e) {
        console.warn('Could not parse photosJson:', e.message);
      }
    }

    const selectedCover = coverImage || (parsedPhotos.length > 0 ? parsedPhotos[0].url : '');

    const newAlbum = new MemoryAlbum({
      title: title.trim(),
      festivalName: (festivalName || 'Festival Celebration').trim(),
      eventDate: eventDate.trim(),
      description: (description || '').trim(),
      coverImage: selectedCover,
      photos: parsedPhotos,
      showPopup: isShowPopup,
      popupDurationDays: durationDays,
      popupExpiresAt: expiresAt,
      createdBy: req.user?._id,
      creatorName: req.user?.name || req.user?.email || 'Admin'
    });

    const savedAlbum = await newAlbum.save();

    // Log admin activity
    try {
      await ActivityLog.create({
        user: req.user?._id,
        userName: req.user?.name || 'Admin',
        userRole: req.user?.role || 'admin',
        action: 'CREATED_MEMORY_ALBUM',
        details: `Created celebration memory album "${savedAlbum.title}" (${savedAlbum.festivalName}) with ${savedAlbum.photos.length} photos`,
        ipAddress: req.ip || req.connection?.remoteAddress
      });
    } catch (logErr) {
      console.warn('ActivityLog warning for createAlbum:', logErr.message);
    }

    res.status(201).json(savedAlbum);
  } catch (error) {
    console.error('Create Album Error:', error);
    res.status(500).json({ message: 'Failed to create celebration album: ' + error.message });
  }
};

/**
 * @desc    Add more photos to an existing album
 * @route   POST /api/memories/:id/photos
 * @access  Private (Admin Only)
 */
export const addPhotosToAlbum = async (req, res) => {
  try {
    const album = await MemoryAlbum.findById(req.params.id);
    if (!album) {
      return res.status(404).json({ message: 'Album not found.' });
    }

    const newPhotos = [];

    // 1. Files from multer
    if (req.files && req.files.length > 0) {
      req.files.forEach((file) => {
        newPhotos.push({
          url: `/api/memories/photo/${file.filename}`,
          caption: '',
          uploadedAt: new Date()
        });
      });
    }

    // 2. Photos from JSON payload (Base64 data URLs)
    if (req.body.photosJson) {
      try {
        const extraPhotos = typeof req.body.photosJson === 'string' ? JSON.parse(req.body.photosJson) : req.body.photosJson;
        if (Array.isArray(extraPhotos)) {
          if (newPhotos.length === 0) {
            extraPhotos.forEach(p => {
              if (p && p.url) {
                newPhotos.push({
                  url: p.url,
                  caption: p.caption || '',
                  uploadedAt: new Date()
                });
              }
            });
          }
        }
      } catch (e) {
        console.warn('Could not parse photosJson:', e.message);
      }
    }

    if (newPhotos.length === 0) {
      return res.status(400).json({ message: 'No photos were uploaded.' });
    }

    album.photos.push(...newPhotos);

    if (!album.coverImage && album.photos.length > 0) {
      album.coverImage = album.photos[0].url;
    }

    await album.save();

    res.json(album);
  } catch (error) {
    console.error('Add Photos Error:', error);
    res.status(500).json({ message: 'Failed to add photos: ' + error.message });
  }
};

/**
 * @desc    Update album details
 * @route   PUT /api/memories/:id
 * @access  Private (Admin Only)
 */
export const updateAlbum = async (req, res) => {
  try {
    const album = await MemoryAlbum.findById(req.params.id);
    if (!album) {
      return res.status(404).json({ message: 'Album not found.' });
    }

    const {
      title,
      festivalName,
      eventDate,
      description,
      showPopup,
      popupDurationDays,
      coverImage,
      pinned
    } = req.body;

    if (title !== undefined) album.title = title.trim();
    if (festivalName !== undefined) album.festivalName = festivalName.trim();
    if (eventDate !== undefined) album.eventDate = eventDate.trim();
    if (description !== undefined) album.description = description.trim();
    if (coverImage !== undefined) album.coverImage = coverImage;
    if (pinned !== undefined) album.pinned = Boolean(pinned);

    if (showPopup !== undefined) {
      const isShowPopup = showPopup === true || showPopup === 'true';
      album.showPopup = isShowPopup;

      if (isShowPopup) {
        const days = Number(popupDurationDays) || album.popupDurationDays || 2;
        album.popupDurationDays = days;
        album.popupExpiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
      } else {
        album.popupExpiresAt = null;
      }
    }

    const updatedAlbum = await album.save();
    res.json(updatedAlbum);
  } catch (error) {
    console.error('Update Album Error:', error);
    res.status(500).json({ message: 'Failed to update album: ' + error.message });
  }
};

/**
 * @desc    Delete an entire album and remove files
 * @route   DELETE /api/memories/:id
 * @access  Private (Admin Only)
 */
export const deleteAlbum = async (req, res) => {
  try {
    const album = await MemoryAlbum.findById(req.params.id);
    if (!album) {
      return res.status(404).json({ message: 'Album not found.' });
    }

    // Attempt to clean up files stored locally
    if (album.photos && album.photos.length > 0) {
      album.photos.forEach(photo => {
        if (photo.url && photo.url.startsWith('/uploads/memories/')) {
          const filePath = path.join(__dirname, '..', photo.url);
          if (fs.existsSync(filePath)) {
            try {
              fs.unlinkSync(filePath);
            } catch (err) {
              console.warn('Failed to delete image file:', filePath, err.message);
            }
          }
        }
      });
    }

    await MemoryAlbum.findByIdAndDelete(req.params.id);

    try {
      await ActivityLog.create({
        user: req.user?._id,
        userName: req.user?.name || 'Admin',
        userRole: req.user?.role || 'admin',
        action: 'DELETED_MEMORY_ALBUM',
        details: `Deleted celebration memory album "${album.title}"`,
        ipAddress: req.ip || req.connection?.remoteAddress
      });
    } catch (logErr) {
      console.warn('ActivityLog warning for deleteAlbum:', logErr.message);
    }

    res.json({ message: 'Album deleted successfully.' });
  } catch (error) {
    console.error('Delete Album Error:', error);
    res.status(500).json({ message: 'Failed to delete album: ' + error.message });
  }
};

/**
 * @desc    Delete a specific photo from an album
 * @route   DELETE /api/memories/:id/photos/:photoId
 * @access  Private (Admin Only)
 */
export const deletePhoto = async (req, res) => {
  try {
    const album = await MemoryAlbum.findById(req.params.id);
    if (!album) {
      return res.status(404).json({ message: 'Album not found.' });
    }

    const photoIndex = album.photos.findIndex(p => p._id.toString() === req.params.photoId);
    if (photoIndex === -1) {
      return res.status(404).json({ message: 'Photo not found in this album.' });
    }

    const photo = album.photos[photoIndex];
    if (photo.url && photo.url.startsWith('/uploads/memories/')) {
      const filePath = path.join(__dirname, '..', photo.url);
      if (fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch (err) {}
      }
    }

    album.photos.splice(photoIndex, 1);

    // If deleted photo was the cover image, reset to first available photo
    if (album.coverImage === photo.url) {
      album.coverImage = album.photos.length > 0 ? album.photos[0].url : '';
    }

    await album.save();
    res.json(album);
  } catch (error) {
    console.error('Delete Photo Error:', error);
    res.status(500).json({ message: 'Failed to delete photo: ' + error.message });
  }
};

/**
 * @desc    Toggle emoji reaction on an album
 * @route   POST /api/memories/:id/react
 * @access  Private (Admin & Employees)
 */
export const reactToAlbum = async (req, res) => {
  try {
    const { emoji = '❤️' } = req.body;
    const album = await MemoryAlbum.findById(req.params.id);
    if (!album) {
      return res.status(404).json({ message: 'Album not found.' });
    }

    const userId = req.user?._id;
    const userName = req.user?.name || 'Staff Member';
    const employeeId = req.user?.employeeId || '';

    // Check if user has an existing reaction
    const existingIndex = album.reactions.findIndex(
      r => (r.user && userId && r.user.toString() === userId.toString()) ||
           (r.employeeId && employeeId && r.employeeId.toLowerCase() === employeeId.toLowerCase()) ||
           (r.userName && userName && r.userName.toLowerCase() === userName.toLowerCase())
    );

    if (existingIndex !== -1) {
      const current = album.reactions[existingIndex];
      if (current.emoji === emoji) {
        // Same emoji clicked again -> Toggle off / remove reaction
        album.reactions.splice(existingIndex, 1);
      } else {
        // Change to new emoji
        album.reactions[existingIndex].emoji = emoji;
        if (userId) album.reactions[existingIndex].user = userId;
        if (employeeId) album.reactions[existingIndex].employeeId = employeeId;
        if (userName) album.reactions[existingIndex].userName = userName;
        album.reactions[existingIndex].createdAt = new Date();
      }
    } else {
      // Add new reaction
      album.reactions.push({
        user: userId,
        employeeId,
        userName,
        emoji,
        createdAt: new Date()
      });
    }

    await album.save();
    res.json({ reactions: album.reactions });
  } catch (error) {
    console.error('React To Album Error:', error);
    res.status(500).json({ message: 'Failed to record reaction: ' + error.message });
  }
};
