import express from 'express';
import {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  updateMultichannelDemand,
  getManifestSequence,
  updateManifestSequence,
  incrementManifestSequence,
  saveStoveManifest,
  getStoveManifests,
  deleteStoveManifest,
  resetStoveManifests,
  getSriTechLiveProducts,
  syncSriTechProducts,
  recordStockMovement,
  resetAllStock
} from '../controllers/productController.js';
import { protect, warehouseOrAdmin, adminOnly } from '../middleware/auth.js';

const router = express.Router();

router.use(protect);

// Manifest sequences and logs
router.get('/manifest-sequence', warehouseOrAdmin, getManifestSequence);
router.put('/manifest-sequence', warehouseOrAdmin, updateManifestSequence);
router.post('/manifest-sequence/increment', warehouseOrAdmin, incrementManifestSequence);
router.get('/manifests', warehouseOrAdmin, getStoveManifests);
router.post('/manifests', warehouseOrAdmin, saveStoveManifest);
router.delete('/manifests-reset', warehouseOrAdmin, resetStoveManifests);
router.delete('/manifests/:id', warehouseOrAdmin, deleteStoveManifest);

// Demand & stock update
router.put('/:id/flipkart-demand', warehouseOrAdmin, updateMultichannelDemand);
router.post('/reset-stock', warehouseOrAdmin, resetAllStock);
router.post('/:id/stock-movement', warehouseOrAdmin, recordStockMovement);

// SriTech Engineering Live Product & Billing API Sync
router.get('/sritech-live', getSriTechLiveProducts);
router.post('/sync-sritech', warehouseOrAdmin, syncSriTechProducts);

// CRUD
router.route('/')
  .get(getProducts)
  .post(warehouseOrAdmin, createProduct);

router.route('/:id')
  .get(getProductById)
  .put(warehouseOrAdmin, updateProduct)
  .delete(warehouseOrAdmin, deleteProduct);

export default router;
