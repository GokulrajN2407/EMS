import { Writable } from 'stream';
import Estimation, { calculateEstimationTotals } from '../models/Estimation.js';
import Company from '../models/Company.js';
import Department from '../models/Department.js';
import { generateEstimationPdf } from '../utils/estimationPdf.js';

const DEFAULT_HEAD_NAMES = new Set([
  'sankarganesh rathinavel',
  'p.ganga',
  's raja',
  'gokulnath r d'
]);

const isMainAdminUser = (user) => user?.role === 'admin' || user?.role === 'superadmin';

const isAccountantUser = (user) => {
  if (!user) return false;
  if (isMainAdminUser(user)) return true;
  const empId = String(user.employeeId || user.staffId || '').trim().toUpperCase();
  const name = String(user.name || '').trim().toLowerCase();
  const dept = String(user.department || '').trim().toLowerCase();
  const desig = String(user.designation || '').trim().toLowerCase();
  return (
    empId === 'TSMG025' ||
    name.includes('samaraj') ||
    /\bsam\b/i.test(name) ||
    dept.includes('account') ||
    dept.includes('audit') ||
    desig.includes('account') ||
    desig.includes('audit')
  );
};

const isTeamHeadUser = async (user) => {
  if (!user) return false;
  if (isMainAdminUser(user)) return true;
  const empId = String(user.employeeId || user.staffId || '').trim().toUpperCase();
  const nameLower = String(user.name || '').trim().toLowerCase();
  if (empId === 'TSMG018' || nameLower.includes('deepak')) return true;
  if (nameLower && DEFAULT_HEAD_NAMES.has(nameLower)) return true;
  if (nameLower) {
    const escaped = user.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const dept = await Department.findOne({ head: new RegExp(`^${escaped}$`, 'i') }).lean();
    if (dept) return true;
  }
  return false;
};

const getCompanyEstPrefix = (company) => {
  const n = String(company?.name || '').trim().toLowerCase();
  if (!n) return '';
  if (n.includes('sri tech') && n.includes('engineering')) return 'STE';
  if (n.includes('sri tech')) return 'TST';
  if (n.includes('tsmg')) return 'TSMG';
  if (n.includes('sm group')) return 'SMG';
  if (n.includes('optime')) return 'OPT';
  if (n.includes('venthulir')) return 'VEN';

  const cleaned = String(company?.name || '')
    .toUpperCase()
    .replace(/^THE\s+/, '')
    .replace(/[^A-Z0-9\s]/g, ' ')
    .trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return words.map((w) => w[0]).join('').slice(0, 4);
  }
  return cleaned.slice(0, 3) || 'CMP';
};

const buildEstimationNumber = async (companyDoc = null) => {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const companyCode = getCompanyEstPrefix(companyDoc);
  const prefix = companyCode ? `${companyCode}-EST-${ym}-` : `EST-${ym}-`;
  const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const latest = await Estimation.findOne({ estimationNumber: new RegExp(`^${escapedPrefix}`) })
    .sort({ estimationNumber: -1 })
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

// GET /api/estimations/pending-accounts
export const getPendingAccountsEstimations = async (req, res) => {
  try {
    if (!isAccountantUser(req.user)) {
      return res.json({ success: true, count: 0, items: [] });
    }
    const items = await Estimation.find({ status: 'pending_accounts' })
      .populate('company', 'name')
      .select('estimationNumber client.name grandTotal createdByName company updatedAt priority requiredWithinDate')
      .sort({ updatedAt: -1 })
      .limit(10)
      .lean();
    const count = await Estimation.countDocuments({ status: 'pending_accounts' });
    res.json({ success: true, count, items });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getNextEstimationNumber = async (req, res) => {
  try {
    const companyId = req.query.company || req.query.companyId || '';
    const companyDoc = companyId ? await Company.findById(companyId).lean() : null;
    const nextNumber = await buildEstimationNumber(companyDoc);
    res.json({ success: true, estimationNumber: nextNumber, prefix: getCompanyEstPrefix(companyDoc) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const createEstimation = async (req, res) => {
  try {
    const { company, client, items, validUntil, priority, requiredWithinDate, notes, terms } = req.body;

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
    const estimationNumber = req.body.estimationNumber || (await buildEstimationNumber(companyDoc));

    // Every new estimation starts at Team Head Approval stage
    const initialStatus = 'pending_team_head';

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
      priority: priority === 'Urgent' ? 'Urgent' : 'Normal',
      requiredWithinDate: requiredWithinDate || null,
      notes,
      terms,
      status: initialStatus,
      createdBy: req.user._id,
      createdByName: req.user.name || req.user.email || '',
      createdByDepartment: req.user.department || ''
    });

    const populated = await Estimation.findById(estimation._id).populate('company');
    res.status(201).json({ success: true, data: populated });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getEstimations = async (req, res) => {
  try {
    const isAdmin = isMainAdminUser(req.user);
    const isAcc = isAccountantUser(req.user);
    const isHead = await isTeamHeadUser(req.user);

    const filter = isAdmin || isAcc || isHead ? {} : { createdBy: req.user._id };

    if (req.query.status) filter.status = req.query.status;
    if (req.query.company) filter.company = req.query.company;

    const estimations = await Estimation.find(filter)
      .populate('company', 'name themeColor logo')
      .sort({ createdAt: -1 })
      .lean();

    res.json({
      success: true,
      count: estimations.length,
      permissions: {
        isAdmin,
        isTeamHead: isHead,
        isAccountant: isAcc
      },
      data: estimations
    });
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

    const canViewAll = isMainAdminUser(req.user) || isAccountantUser(req.user) || (await isTeamHeadUser(req.user));
    if (!canViewAll && String(estimation.createdBy) !== String(req.user._id)) {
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

    const isAdmin = isMainAdminUser(req.user);
    if (!isAdmin && String(estimation.createdBy) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: 'Not authorized to update this estimation' });
    }

    const isHeadApproved =
      estimation.teamHeadApproval?.action === 'approved' ||
      ['pending_accounts', 'approved', 'sent'].includes(estimation.status);
    if (!isAdmin && isHeadApproved) {
      return res.status(403).json({
        success: false,
        message: 'This estimation is already approved by Team Head and cannot be edited.'
      });
    }

    const { company, client, items, validUntil, priority, requiredWithinDate, notes, terms, status } = req.body;
    if (company) estimation.company = company;
    if (client) estimation.client = client;
    if (validUntil !== undefined) estimation.validUntil = validUntil;
    if (priority !== undefined) estimation.priority = priority === 'Urgent' ? 'Urgent' : 'Normal';
    if (requiredWithinDate !== undefined) estimation.requiredWithinDate = requiredWithinDate || null;
    if (notes !== undefined) estimation.notes = notes;
    if (terms !== undefined) estimation.terms = terms;
    if (status && isAdmin) estimation.status = status;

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

// PATCH /api/estimations/:id/team-head-action
export const teamHeadAction = async (req, res) => {
  try {
    const allowed = await isTeamHeadUser(req.user);
    if (!allowed) {
      return res.status(403).json({ success: false, message: 'Only Team Head or Admin can perform this approval.' });
    }

    const estimation = await Estimation.findById(req.params.id);
    if (!estimation) {
      return res.status(404).json({ success: false, message: 'Estimation not found' });
    }

    const { action, remark = '' } = req.body || {};
    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ success: false, message: 'Action must be approve or reject.' });
    }

    const actorName = req.user.name || req.user.email || 'Team Head';
    estimation.teamHeadApproval = {
      byName: actorName,
      byId: req.user._id,
      remark: String(remark || '').trim(),
      action: action === 'approve' ? 'approved' : 'rejected',
      at: new Date()
    };

    if (action === 'approve') {
      estimation.status = 'pending_accounts';
      estimation.rejectionReason = '';
    } else {
      estimation.status = 'rejected';
      estimation.rejectionReason = String(remark || '').trim() || 'Rejected by Team Head';
    }

    await estimation.save();
    const populated = await Estimation.findById(estimation._id).populate('company');
    res.json({
      success: true,
      message: action === 'approve'
        ? 'Approved by Team Head and forwarded to Auditing / Accounts Team (Sam).'
        : 'Estimation rejected by Team Head.',
      data: populated
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// PATCH /api/estimations/:id/accounts-action
export const accountsAction = async (req, res) => {
  try {
    if (!isAccountantUser(req.user)) {
      return res.status(403).json({
        success: false,
        message: 'Only Auditing / Accounts Team (Sam) or Admin can perform this action.'
      });
    }

    const estimation = await Estimation.findById(req.params.id);
    if (!estimation) {
      return res.status(404).json({ success: false, message: 'Estimation not found' });
    }

    if (estimation.status === 'pending_team_head' && !isMainAdminUser(req.user)) {
      return res.status(400).json({
        success: false,
        message: 'Team Head must approve this estimation before Accounts can process it.'
      });
    }

    const { action = 'approve', processWithinDate = '', remark = '' } = req.body || {};
    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ success: false, message: 'Action must be approve or reject.' });
    }

    if (action === 'approve' && !processWithinDate) {
      return res.status(400).json({
        success: false,
        message: 'Please select a Process Within Date before approving.'
      });
    }

    const actorName = req.user.name || req.user.email || 'Accounts Team';
    estimation.accountsApproval = {
      byName: actorName,
      byId: req.user._id,
      processWithinDate: processWithinDate ? new Date(processWithinDate) : null,
      remark: String(remark || '').trim(),
      action: action === 'approve' ? 'approved' : 'rejected',
      at: new Date()
    };

    if (action === 'approve') {
      estimation.status = 'approved';
      estimation.rejectionReason = '';
    } else {
      estimation.status = 'rejected';
      estimation.rejectionReason = String(remark || '').trim() || 'Rejected by Accounts Team';
    }

    await estimation.save();
    const populated = await Estimation.findById(estimation._id).populate('company');
    res.json({
      success: true,
      message: action === 'approve'
        ? 'Estimation audited & approved by Accounts Team!'
        : 'Estimation rejected by Accounts Team.',
      data: populated
    });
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

    const isAdmin = isMainAdminUser(req.user);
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

    const canViewAll = isMainAdminUser(req.user) || isAccountantUser(req.user) || (await isTeamHeadUser(req.user));
    if (!canViewAll && String(estimation.createdBy) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: 'Not authorized to download this estimation' });
    }

    const pdfBuffer = await new Promise((resolve, reject) => {
      const chunks = [];
      const collector = new Writable({
        write(chunk, _enc, cb) {
          chunks.push(chunk);
          cb();
        }
      });
      collector.on('finish', () => resolve(Buffer.concat(chunks)));
      collector.on('error', reject);
      try {
        generateEstimationPdf(estimation, estimation.company, collector);
      } catch (err) {
        reject(err);
      }
    });

    const disposition = req.query.inline === '1' ? 'inline' : 'attachment';
    const safeName = String(estimation.estimationNumber || 'estimation').replace(/[^a-zA-Z0-9._-]/g, '_');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Length', pdfBuffer.length);
    res.setHeader('Content-Disposition', `${disposition}; filename="${safeName}.pdf"`);
    res.send(pdfBuffer);
  } catch (error) {
    console.error('Estimation PDF generation failed:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to generate PDF' });
  }
};
