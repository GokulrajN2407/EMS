import {
  calculateShippingRate,
  lookupLocationOrPincode,
  STOVE_CATALOGUE
} from '../services/shiprocketService.js';

/**
 * Calculate shipping rates across couriers
 * POST /api/shipping/calculate
 */
export const calculateShipping = async (req, res) => {
  try {
    const {
      pickupPincode,
      deliveryPincode,
      weight,
      length,
      breadth,
      height,
      isCod,
      declaredValue,
      stoveModelId
    } = req.body;

    if (!deliveryPincode) {
      return res.status(400).json({
        success: false,
        message: 'Delivery pincode is required to calculate shipping.'
      });
    }

    const result = await calculateShippingRate({
      pickupPincode: pickupPincode || process.env.SHIPROCKET_DEFAULT_PICKUP_PINCODE || '636005',
      deliveryPincode,
      weight,
      length,
      breadth,
      height,
      isCod: Boolean(isCod),
      declaredValue
    });

    // If stove model ID was provided, attach stove information to response
    if (stoveModelId) {
      const stove = STOVE_CATALOGUE.find(s => s.id === stoveModelId || s.code === stoveModelId);
      if (stove) {
        result.stove = stove;
      }
    }

    return res.status(200).json(result);
  } catch (error) {
    console.error('[Shipping Controller Error]:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Error calculating shipping rates'
    });
  }
};

/**
 * Pincode or Location search autocomplete
 * GET /api/shipping/lookup?q=...
 */
export const lookupPincode = async (req, res) => {
  try {
    const { q } = req.query;
    if (!q || q.trim().length === 0) {
      return res.status(200).json({ success: true, data: [] });
    }

    const results = await lookupLocationOrPincode(q);
    return res.status(200).json({
      success: true,
      count: results.length,
      data: results
    });
  } catch (error) {
    console.error('[Pincode Lookup Error]:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Error looking up location'
    });
  }
};

/**
 * Get Rocket Stove catalogue with dimensions (Inches & CM) and weights
 * GET /api/shipping/stoves
 */
export const getStoveCatalogue = async (req, res) => {
  try {
    return res.status(200).json({
      success: true,
      defaultPickupPincode: process.env.SHIPROCKET_DEFAULT_PICKUP_PINCODE || '636005',
      data: STOVE_CATALOGUE
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || 'Error loading stove catalogue'
    });
  }
};
