import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import PlacementLead, {
  PLACEMENT_LEAD_TYPES,
  PLACEMENT_LEAD_STATUSES,
  PLACEMENT_LEAD_PRIORITIES
} from '../models/PlacementLead.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'placement-leads');

const normalizeUrl = (raw) => {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  return `https://${s}`;
};

const safeParseDate = (val) => {
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
};

const buildDocumentEntries = (files = [], uploaderName = '') => {
  if (!Array.isArray(files) || files.length === 0) return [];
  return files.map((f) => ({
    originalName: f.originalname || f.filename,
    fileName: f.filename,
    url: `/uploads/placement-leads/${f.filename}`,
    mimeType: f.mimetype || '',
    size: Number(f.size) || 0,
    uploadedByName: uploaderName,
    uploadedAt: new Date()
  }));
};

const removeDiskFile = (fileName) => {
  if (!fileName) return;
  try {
    const safeName = path.basename(fileName);
    const target = path.join(UPLOAD_DIR, safeName);
    if (fs.existsSync(target)) {
      fs.unlinkSync(target);
    }
  } catch (err) {
    console.warn('[PlacementLead] Failed to remove file:', err.message);
  }
};

// GET /api/placement-leads/stats
export const getPlacementLeadStats = async (req, res) => {
  try {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const isAdmin = req.user?.role === 'admin';
    const baseFilter = isAdmin ? {} : {};
    // Note: Placement & Internship team collaborates on shared company/college outreach,
    // so both Admin and COI/Placement members can view the team pipeline (Admin sees all controls).

    const [
      total,
      companies,
      colleges,
      confirmed,
      followUp,
      interested,
      overdue,
      dueToday,
      upcoming
    ] = await Promise.all([
      PlacementLead.countDocuments(baseFilter),
      PlacementLead.countDocuments({ ...baseFilter, entityType: 'Company' }),
      PlacementLead.countDocuments({ ...baseFilter, entityType: 'College' }),
      PlacementLead.countDocuments({ ...baseFilter, status: 'Confirmed / MoU' }),
      PlacementLead.countDocuments({ ...baseFilter, status: 'Follow-up' }),
      PlacementLead.countDocuments({ ...baseFilter, status: { $in: ['Interested', 'Proposal Sent'] } }),
      PlacementLead.countDocuments({
        ...baseFilter,
        nextFollowUpDate: { $lt: startOfToday, $ne: null },
        status: { $nin: ['Confirmed / MoU', 'Closed / Not Interested'] }
      }),
      PlacementLead.countDocuments({
        ...baseFilter,
        nextFollowUpDate: { $gte: startOfToday, $lte: endOfToday },
        status: { $nin: ['Confirmed / MoU', 'Closed / Not Interested'] }
      }),
      PlacementLead.countDocuments({
        ...baseFilter,
        nextFollowUpDate: { $gt: endOfToday },
        status: { $nin: ['Confirmed / MoU', 'Closed / Not Interested'] }
      })
    ]);

    const contributorsRaw = await PlacementLead.distinct('createdByName', { createdByName: { $ne: '' } });

    res.json({
      success: true,
      stats: {
        total,
        companies,
        colleges,
        confirmed,
        followUp,
        interested,
        overdue,
        dueToday,
        upcoming
      },
      contributors: contributorsRaw.sort((a, b) => a.localeCompare(b))
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// GET /api/placement-leads
export const getPlacementLeads = async (req, res) => {
  try {
    const {
      entityType = '',
      status = '',
      priority = '',
      search = '',
      createdByName = '',
      followUp = '',
      from = '',
      to = ''
    } = req.query;

    const filter = {};

    if (entityType && PLACEMENT_LEAD_TYPES.includes(entityType)) {
      filter.entityType = entityType;
    }
    if (status && PLACEMENT_LEAD_STATUSES.includes(status)) {
      filter.status = status;
    }
    if (priority && PLACEMENT_LEAD_PRIORITIES.includes(priority)) {
      filter.priority = priority;
    }
    if (createdByName && createdByName !== 'all') {
      filter.createdByName = createdByName;
    }

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    if (followUp === 'overdue') {
      filter.nextFollowUpDate = { $lt: startOfToday, $ne: null };
      if (!status) filter.status = { $nin: ['Confirmed / MoU', 'Closed / Not Interested'] };
    } else if (followUp === 'today') {
      filter.nextFollowUpDate = { $gte: startOfToday, $lte: endOfToday };
    } else if (followUp === 'upcoming') {
      filter.nextFollowUpDate = { $gt: endOfToday };
    }

    if (from || to) {
      filter.createdAt = {};
      if (from) {
        const dFrom = safeParseDate(from);
        if (dFrom) filter.createdAt.$gte = dFrom;
      }
      if (to) {
        const dTo = safeParseDate(to);
        if (dTo) {
          dTo.setHours(23, 59, 59, 999);
          filter.createdAt.$lte = dTo;
        }
      }
      if (Object.keys(filter.createdAt).length === 0) delete filter.createdAt;
    }

    if (search && String(search).trim()) {
      const rx = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { name: rx },
        { websiteUrl: rx },
        { contactPerson: rx },
        { phoneNumber: rx },
        { email: rx },
        { location: rx },
        { domain: rx },
        { purpose: rx },
        { latestRemarks: rx },
        { createdByName: rx }
      ];
    }

    const leads = await PlacementLead.find(filter)
      .sort({ lastActivityAt: -1, createdAt: -1 })
      .lean();

    res.json({
      success: true,
      count: leads.length,
      data: leads
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// GET /api/placement-leads/:id
export const getPlacementLeadById = async (req, res) => {
  try {
    const lead = await PlacementLead.findById(req.params.id).lean();
    if (!lead) {
      return res.status(404).json({ success: false, message: 'Record not found' });
    }
    res.json({ success: true, data: lead });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// POST /api/placement-leads
export const createPlacementLead = async (req, res) => {
  try {
    const body = req.body || {};
    const entityType = PLACEMENT_LEAD_TYPES.includes(body.entityType) ? body.entityType : '';
    const name = String(body.name || '').trim();
    const purpose = String(body.purpose || '').trim();

    if (!entityType) {
      return res.status(400).json({ success: false, message: 'Please select Company or College.' });
    }
    if (!name) {
      return res.status(400).json({ success: false, message: `${entityType} name is required.` });
    }
    if (!purpose) {
      return res.status(400).json({ success: false, message: 'Full purpose details are required.' });
    }

    const status = PLACEMENT_LEAD_STATUSES.includes(body.status) ? body.status : 'New';
    const priority = PLACEMENT_LEAD_PRIORITIES.includes(body.priority) ? body.priority : 'Normal';
    const nextFollowUpDate = safeParseDate(body.nextFollowUpDate);
    const remarks = String(body.remarks || body.latestRemarks || '').trim();
    const actorName = req.user?.name || req.user?.email || 'Placement Team';
    const docs = buildDocumentEntries(req.files, actorName);

    const lead = await PlacementLead.create({
      entityType,
      name,
      websiteUrl: normalizeUrl(body.websiteUrl),
      contactPerson: String(body.contactPerson || '').trim(),
      designation: String(body.designation || '').trim(),
      phoneNumber: String(body.phoneNumber || '').trim(),
      email: String(body.email || '').trim().toLowerCase(),
      location: String(body.location || '').trim(),
      domain: String(body.domain || '').trim(),
      purpose,
      expectedCount: String(body.expectedCount || '').trim(),
      priority,
      status,
      nextFollowUpDate,
      latestRemarks: remarks || `Added ${entityType.toLowerCase()} outreach entry.`,
      documents: docs,
      interactions: [
        {
          activityDate: new Date(),
          performedBy: actorName,
          performedById: req.user?._id,
          performedByRole: req.user?.role || 'employee',
          previousStatus: '',
          newStatus: status,
          remarks: remarks || `Created ${entityType.toLowerCase()} record: ${purpose.slice(0, 180)}`,
          nextFollowUpDate
        }
      ],
      createdBy: req.user._id,
      createdByName: actorName,
      createdByEmployeeId: String(req.user?.employeeId || req.user?.staffId || ''),
      createdByRole: req.user?.role === 'admin' ? 'admin' : 'employee',
      lastUpdatedByName: actorName,
      lastActivityAt: new Date()
    });

    res.status(201).json({
      success: true,
      message: `${entityType} outreach record created successfully.`,
      data: lead
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// PUT /api/placement-leads/:id
export const updatePlacementLead = async (req, res) => {
  try {
    const lead = await PlacementLead.findById(req.params.id);
    if (!lead) {
      return res.status(404).json({ success: false, message: 'Record not found' });
    }

    const body = req.body || {};
    const prevStatus = lead.status;
    const actorName = req.user?.name || req.user?.email || 'Placement Team';

    if (body.entityType && PLACEMENT_LEAD_TYPES.includes(body.entityType)) {
      lead.entityType = body.entityType;
    }
    if (body.name !== undefined) {
      const trimmed = String(body.name || '').trim();
      if (!trimmed) return res.status(400).json({ success: false, message: 'Name cannot be empty.' });
      lead.name = trimmed;
    }
    if (body.websiteUrl !== undefined) lead.websiteUrl = normalizeUrl(body.websiteUrl);
    if (body.contactPerson !== undefined) lead.contactPerson = String(body.contactPerson || '').trim();
    if (body.designation !== undefined) lead.designation = String(body.designation || '').trim();
    if (body.phoneNumber !== undefined) lead.phoneNumber = String(body.phoneNumber || '').trim();
    if (body.email !== undefined) lead.email = String(body.email || '').trim().toLowerCase();
    if (body.location !== undefined) lead.location = String(body.location || '').trim();
    if (body.domain !== undefined) lead.domain = String(body.domain || '').trim();
    if (body.purpose !== undefined) {
      const trimmed = String(body.purpose || '').trim();
      if (!trimmed) return res.status(400).json({ success: false, message: 'Purpose details cannot be empty.' });
      lead.purpose = trimmed;
    }
    if (body.expectedCount !== undefined) lead.expectedCount = String(body.expectedCount || '').trim();
    if (body.priority && PLACEMENT_LEAD_PRIORITIES.includes(body.priority)) {
      lead.priority = body.priority;
    }
    if (body.status && PLACEMENT_LEAD_STATUSES.includes(body.status)) {
      lead.status = body.status;
    }
    if (body.nextFollowUpDate !== undefined) {
      lead.nextFollowUpDate = safeParseDate(body.nextFollowUpDate);
    }

    const newRemarks = String(body.remarks ?? body.latestRemarks ?? '').trim();
    if (newRemarks) {
      lead.latestRemarks = newRemarks;
    }

    const newDocs = buildDocumentEntries(req.files, actorName);
    if (newDocs.length > 0) {
      lead.documents.push(...newDocs);
    }

    if (prevStatus !== lead.status || newRemarks || newDocs.length > 0) {
      const logText = newRemarks
        || (newDocs.length > 0
          ? `Uploaded ${newDocs.length} document(s): ${newDocs.map((d) => d.originalName).join(', ')}`
          : `Status updated from ${prevStatus} to ${lead.status}`);
      lead.interactions.push({
        activityDate: new Date(),
        performedBy: actorName,
        performedById: req.user?._id,
        performedByRole: req.user?.role || 'employee',
        previousStatus: prevStatus,
        newStatus: lead.status,
        remarks: logText,
        nextFollowUpDate: lead.nextFollowUpDate
      });
    }

    lead.lastUpdatedByName = actorName;
    lead.lastActivityAt = new Date();
    await lead.save();

    res.json({
      success: true,
      message: `${lead.entityType} record updated successfully.`,
      data: lead
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// POST /api/placement-leads/:id/interactions
export const addPlacementInteraction = async (req, res) => {
  try {
    const lead = await PlacementLead.findById(req.params.id);
    if (!lead) {
      return res.status(404).json({ success: false, message: 'Record not found' });
    }

    const body = req.body || {};
    const remarks = String(body.remarks || '').trim();
    if (!remarks) {
      return res.status(400).json({ success: false, message: 'Please enter remark / discussion details.' });
    }

    const prevStatus = lead.status;
    const nextStatus = PLACEMENT_LEAD_STATUSES.includes(body.status) ? body.status : prevStatus;
    const nextFollowUpDate = body.nextFollowUpDate !== undefined
      ? safeParseDate(body.nextFollowUpDate)
      : lead.nextFollowUpDate;
    const actorName = req.user?.name || req.user?.email || 'Placement Team';

    const newDocs = buildDocumentEntries(req.files, actorName);
    if (newDocs.length > 0) {
      lead.documents.push(...newDocs);
    }

    lead.status = nextStatus;
    lead.nextFollowUpDate = nextFollowUpDate;
    lead.latestRemarks = remarks;
    lead.lastUpdatedByName = actorName;
    lead.lastActivityAt = new Date();

    lead.interactions.push({
      activityDate: new Date(),
      performedBy: actorName,
      performedById: req.user?._id,
      performedByRole: req.user?.role || 'employee',
      previousStatus: prevStatus,
      newStatus: nextStatus,
      remarks,
      nextFollowUpDate
    });

    await lead.save();
    res.json({
      success: true,
      message: 'Follow-up remark saved.',
      data: lead
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// DELETE /api/placement-leads/:id/documents/:docId
export const deletePlacementDocument = async (req, res) => {
  try {
    const lead = await PlacementLead.findById(req.params.id);
    if (!lead) {
      return res.status(404).json({ success: false, message: 'Record not found' });
    }
    const isAdmin = req.user?.role === 'admin';
    const isOwner = String(lead.createdBy) === String(req.user?._id);
    if (!isAdmin && !isOwner) {
      return res.status(403).json({ success: false, message: 'Only the creator or Admin can delete documents.' });
    }

    const doc = lead.documents.id(req.params.docId);
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Document not found' });
    }

    removeDiskFile(doc.fileName);
    doc.deleteOne();
    lead.lastUpdatedByName = req.user?.name || req.user?.email || 'Admin';
    lead.lastActivityAt = new Date();
    await lead.save();

    res.json({ success: true, message: 'Document deleted.', data: lead });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// DELETE /api/placement-leads/:id
export const deletePlacementLead = async (req, res) => {
  try {
    const lead = await PlacementLead.findById(req.params.id);
    if (!lead) {
      return res.status(404).json({ success: false, message: 'Record not found' });
    }

    const isAdmin = req.user?.role === 'admin';
    const isOwner = String(lead.createdBy) === String(req.user?._id);
    if (!isAdmin && !isOwner) {
      return res.status(403).json({ success: false, message: 'Only the creator or Admin can delete this record.' });
    }

    for (const d of lead.documents || []) {
      removeDiskFile(d.fileName);
    }

    await lead.deleteOne();
    res.json({ success: true, message: `${lead.entityType} record deleted.` });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
