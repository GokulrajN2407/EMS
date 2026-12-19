import express from 'express';
import {
  calculateShipping,
  lookupPincode,
  getStoveCatalogue
} from '../controllers/shippingController.js';

const router = express.Router();

// Calculator APIs (open to authenticated staff/telecallers or general CRM use)
router.post('/calculate', calculateShipping);
router.get('/lookup', lookupPincode);
router.get('/stoves', getStoveCatalogue);

export default router;
