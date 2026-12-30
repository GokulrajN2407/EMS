import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import multer from 'multer';
import {
  getOrders,
  getCommerceSummary,
  createOrder,
  updateOrder,
  deleteOrder,
  getOrderByLead,
  uploadProofStockPhoto,
  uploadShippingLabel,
  markOrderDelivered,
  getOpenStockSection,
  getSalesSection,
  getCurrentStockSection,
  getRequirementsSection,
  getTransitSection,
  raiseRequirement,
  getMyRequirements,
  getCouriersQueue
} from '../controllers/commerceController.js';
import { protect, warehouseOrAdmin } from '../middleware/auth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FULFILLMENT_DIR = path.join(__dirname, '..', 'uploads', 'fulfillment');
if (!fs.existsSync(FULFILLMENT_DIR)) {
  fs.mkdirSync(FULFILLMENT_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, FULFILLMENT_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '') || '.jpg';
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`);
  }
});

const upload = multer({ storage, limits: { fileSize: 50 * 1024 * 1024 } });

const router = express.Router();

router.use(protect);

// Accessible to both Inventory team and Lead/Sales follow-up staff
router.post('/orders/raise-requirement', raiseRequirement);
router.get('/my-requirements', getMyRequirements);
router.get('/couriers', getCouriersQueue);
router.get('/orders/lead/:leadId', getOrderByLead);
router.post(
  '/orders/:id/proof-photo',
  upload.fields([{ name: 'proofMedia', maxCount: 10 }, { name: 'proofPhoto', maxCount: 10 }]),
  uploadProofStockPhoto
);
router.post(
  '/orders/:id/shipping-label',
  upload.fields([{ name: 'shippingLabels', maxCount: 10 }, { name: 'shippingLabel', maxCount: 10 }]),
  uploadShippingLabel
);
router.post('/orders/:id/deliver', markOrderDelivered);

// 5 Dedicated Stock Section Endpoints
router.get('/stock/open-stock', warehouseOrAdmin, getOpenStockSection);
router.get('/stock/sales', warehouseOrAdmin, getSalesSection);
router.get('/stock/current-stock', warehouseOrAdmin, getCurrentStockSection);
router.get('/stock/requirements', warehouseOrAdmin, getRequirementsSection);
router.get('/stock/transit', warehouseOrAdmin, getTransitSection);

// Warehouse / Operations / Admin endpoints
router.get('/summary', warehouseOrAdmin, getCommerceSummary);
router.route('/orders')
  .get(warehouseOrAdmin, getOrders)
  .post(warehouseOrAdmin, createOrder);
router.route('/orders/:id')
  .put(warehouseOrAdmin, updateOrder)
  .delete(warehouseOrAdmin, deleteOrder);

export default router;
