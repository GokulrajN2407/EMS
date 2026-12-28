import express from 'express';
import { protect, warehouseOrAdmin } from '../middleware/auth.js';
import {
  getFlipkartStatus,
  testFlipkartAccount,
  syncFlipkartOrders,
  getFlipkartOrders
} from '../controllers/flipkartController.js';

const router = express.Router();

router.use(protect);
router.use(warehouseOrAdmin);

router.get('/status', getFlipkartStatus);
router.post('/test/:accountKey', testFlipkartAccount);
router.post('/sync', syncFlipkartOrders);
router.get('/orders', getFlipkartOrders);

export default router;
