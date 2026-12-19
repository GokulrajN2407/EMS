import express from 'express';
import {
  getCompanies,
  getCompanyById,
  createCompany,
  updateCompany,
  deleteCompany
} from '../controllers/companyController.js';
import { protect, adminOnly } from '../middleware/auth.js';

const router = express.Router();

router.use(protect);

router.route('/')
  .get(getCompanies) // All logged-in staff can view companies for invoices/letterheads
  .post(adminOnly, createCompany);

router.route('/:id')
  .get(getCompanyById)
  .put(adminOnly, updateCompany)
  .delete(adminOnly, deleteCompany);

export default router;
