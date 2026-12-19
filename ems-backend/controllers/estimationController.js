import Estimation, { calculateEstimationTotals } from '../models/Estimation.js';
import Company from '../models/Company.js';
import { generateEstimationPdf } from '../utils/estimationPdf.js';

const buildEstimationNumber = async () => {
  const now = new Date();
  const prefix = `EST-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}-`;
  const latest = await Estimation.findOne({ estimationNumber: new RegExp(`^${prefix}`) })
    .sort({ createdAt: -1 })
    .select('estimationNumber')
    .lean();

  let seq = 1;
  if (latest?.estimationNumber) {
    const parts = latest.estimationNumber.split('-');
    const lastNum = parseInt(parts[parts.length - 1], 10);
    if (!Number.isNaN(lastNum)) seq = lastNum + 1;
  }
  return `${prefix}${String(seq).padStart(4, '0')}`;
};

export const getNextEstimationNumber = async (req, res) => {
  try {
    const nextNumber = await buildEstimationNumber();
    res.json({ success: true, estimationNumber: nextNumber });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const createEstimation = async (req, res) => {
  try {
    const { company, client, items, validUntil, notes, terms, status } = req.body;

    if (!company || !client?.name || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Company, client name, and at least one line item are required'
      });
    }

    const companyDoc = await Company.findById(company).lean();
    if (!companyDoc) {
      return res.status(404).json({ success: false, message: 'Company not found' });
    }

    const totals = calculateEstimationTotals(items);
    const estimationNumber = req.body.estimationNumber || (await buildEstimationNumber());

    const estimation = await Estimation.create({
      estimationNumber,
      company,
      client,
      items: totals.items,
      subtotal: totals.subtotal,
      discountTotal: totals.discountTotal,
      taxTotal: totals.taxTotal,
      grandTotal: totals.grandTotal,
      validUntil,
      notes,
      terms,
      status: status || 'draft',
      createdBy: req.user._id,
      createdByName: req.user.name || req.user.email || ''
    });

    const populated = await Estimation.findById(estimation._id).populate('company');
    res.status(201).json({ success: true, data: populated });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getEstimations = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin' || req.user.role === 'superadmin';
    const filter = isAdmin ? {} : { createdBy: req.user._id };

    if (req.query.status) filter.status = req.query.status;
    if (req.query.company) filter.company = req.query.company;

    const estimations = await Estimation.find(filter)
      .populate('company', 'name themeColor logo')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ success: true, count: estimations.length, data: estimations });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getEstimationById = async (req, res) => {
  try {
    const estimation = await Estimation.findById(req.params.id).populate('company');
    if (!estimation) {
      return res.status(404).json({ success: false, message: 'Estimation not found' });
    }

    const isAdmin = req.user.role === 'admin' || req.user.role === 'superadmin';
    if (!isAdmin && String(estimation.createdBy) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: 'Not authorized to view this estimation' });
    }

    res.json({ success: true, data: estimation });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const updateEstimation = async (req, res) => {
  try {
    const estimation = await Estimation.findById(req.params.id);
    if (!estimation) {
      return res.status(404).json({ success: false, message: 'Estimation not found' });
    }

    const isAdmin = req.user.role === 'admin' || req.user.role === 'superadmin';
    if (!isAdmin && String(estimation.createdBy) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: 'Not authorized to update this estimation' });
    }

    const { company, client, items, validUntil, notes, terms, status } = req.body;
    if (company) estimation.company = company;
    if (client) estimation.client = client;
    if (validUntil !== undefined) estimation.validUntil = validUntil;
    if (notes !== undefined) estimation.notes = notes;
    if (terms !== undefined) estimation.terms = terms;
    if (status) estimation.status = status;

    if (Array.isArray(items) && items.length > 0) {
      const totals = calculateEstimationTotals(items);
      estimation.items = totals.items;
      estimation.subtotal = totals.subtotal;
      estimation.discountTotal = totals.discountTotal;
      estimation.taxTotal = totals.taxTotal;
      estimation.grandTotal = totals.grandTotal;
    }

    await estimation.save();
    const populated = await Estimation.findById(estimation._id).populate('company');
    res.json({ success: true, data: populated });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteEstimation = async (req, res) => {
  try {
    const estimation = await Estimation.findById(req.params.id);
    if (!estimation) {
      return res.status(404).json({ success: false, message: 'Estimation not found' });
    }

    const isAdmin = req.user.role === 'admin' || req.user.role === 'superadmin';
    if (!isAdmin && String(estimation.createdBy) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: 'Not authorized to delete this estimation' });
    }

    await estimation.deleteOne();
    res.json({ success: true, message: 'Estimation deleted' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const downloadEstimationPdf = async (req, res) => {
  try {
    const estimation = await Estimation.findById(req.params.id).populate('company').lean();
    if (!estimation) {
      return res.status(404).json({ success: false, message: 'Estimation not found' });
    }

    const isAdmin = req.user.role === 'admin' || req.user.role === 'superadmin';
    if (!isAdmin && String(estimation.createdBy) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: 'Not authorized to download this estimation' });
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${estimation.estimationNumber}.pdf"`);
    generateEstimationPdf(estimation, estimation.company, res);
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
