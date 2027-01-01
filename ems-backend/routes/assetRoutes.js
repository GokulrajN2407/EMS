import express from 'express';
import {
  getNextAssetId,
  getPublicAssetByCode,
  getAssets,
  createAsset,
  updateAsset,
  deleteAsset
} from '../controllers/assetController.js';
import { protect, adminOnly } from '../middleware/auth.js';

const router = express.Router();

// Public QR scan verification (no login required)
router.get('/public/:assetId', getPublicAssetByCode);

// Admin Office Asset Management routes
router.use(protect);
router.use(adminOnly);

router.get('/next-id', getNextAssetId);
router.route('/')
  .get(getAssets)
  .post(createAsset);

router.route('/:id')
  .put(updateAsset)
  .delete(deleteAsset);

export default router;
