import express from 'express';
import { protect, adminOnly } from '../middleware/auth.js';
import { getAssistantBootstrap, queryAssistant, triggerManualTraining } from '../controllers/assistantController.js';

const router = express.Router();

router.get('/bootstrap', protect, getAssistantBootstrap);
router.post('/query', protect, queryAssistant);
router.post('/train', protect, adminOnly, triggerManualTraining);

export default router;
