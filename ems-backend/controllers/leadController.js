import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import Lead, { normalizePhoneNumber } from '../models/Lead.js';
import Employee from '../models/Employee.js';
import ActivityLog from '../models/ActivityLog.js';
import DailyCallingNumber from '../models/DailyCallingNumber.js';
import ChannelOrder from '../models/ChannelOrder.js';
import { applyOrderConfirmedToStock, resolveProductForItem } from '../utils/stockLedgerHelper.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const LEAD_BILLS_DIR = path.join(__dirname, '..', 'uploads', 'leads', 'bills');
if (!fs.existsSync(LEAD_BILLS_DIR)) {
  fs.mkdirSync(LEAD_BILLS_DIR, { recursive: true });
}

export const LEAD_PAYMENTS_DIR = path.join(__dirname, '..', 'uploads', 'leads', 'payments');
if (!fs.existsSync(LEAD_PAYMENTS_DIR)) {
  fs.mkdirSync(LEAD_PAYMENTS_DIR, { recursive: true });
}

/**
 * Helper to get local IST start & end of a date string or today
 */
const getDayBoundaries = (dateInput = new Date()) => {
  const d = new Date(dateInput);
  const start = new Date(d);
  start.setHours(0, 0, 0, 0);
  const end = new Date(d);
  end.setHours(23, 59, 59, 999);
  return { start, end };
};

// @desc    Check whether a phone number already exists in Lead system
// @route   GET /api/leads/check-duplicate
// @access  Private (Marketing Employee / Admin)
export const checkDuplicateLead = async (req, res) => {
  try {
    const { phone, excludeId } = req.query;
    if (!phone || !phone.trim()) {
      return res.json({ isDuplicate: false });
    }

    const normalized = normalizePhoneNumber(phone);
    if (!normalized || normalized.length < 7) {
      return res.json({ isDuplicate: false });
    }

    const query = { normalizedPhone: normalized };
    if (excludeId) {
      query._id = { $ne: excludeId };
    }

    const existing = await Lead.findOne(query)
      .populate('assignedTo', 'name employeeId department designation email profilePhoto')
      .lean();

    if (!existing) {
      return res.json({ isDuplicate: false });
    }

    const isOwnedByMe =
      req.user.role === 'admin' ||
      req.user.employeeId === 'TSMG018' ||
      (existing.assignedTo && existing.assignedTo._id.toString() === req.user._id.toString());

    return res.json({
      isDuplicate: true,
      existingLead: {
        _id: existing._id,
        customerName: existing.customerName,
        phoneNumber: existing.phoneNumber,
        customerLocation: existing.customerLocation,
        status: existing.status,
        stoveModel: existing.stoveModel,
        purchasePurpose: existing.purchasePurpose,
        leadDate: existing.leadDate || existing.createdAt,
        createdAt: existing.createdAt,
        nextFollowUpDate: existing.nextFollowUpDate,
        assignedTo: existing.assignedTo,
        createdByName: existing.createdByName,
        createdByEmployeeId: existing.createdByEmployeeId,
        isOwnedByMe
      }
    });
  } catch (error) {
    console.error('Check Duplicate Lead Error:', error);
    res.status(500).json({ message: 'Error checking duplicate lead.' });
  }
};

// @desc    Create a new marketing lead
// @route   POST /api/leads
// @access  Private (Marketing Employee / Admin)
export const createLead = async (req, res) => {
  try {
    const {
      customerName,
      phoneNumber,
      customerLocation,
      purchasePurpose,
      stoveModel,
      customStovePrice,
      isCustomizedStove,
      customStoveNote,
      status,
      remarks,
      leadDate,
      nextFollowUpDate,
      assignedTo: adminAssignedTo,
      deliveryDetails,
      billDocument,
      paymentDetails
    } = req.body;

    if (!customerName || !customerName.trim()) {
      return res.status(400).json({ message: 'Customer name is required.' });
    }

    if (!phoneNumber || !phoneNumber.trim()) {
      return res.status(400).json({ message: 'Phone number is required.' });
    }

    const normalized = normalizePhoneNumber(phoneNumber);
    if (!normalized || normalized.length < 8) {
      return res.status(400).json({ message: 'Please provide a valid phone number (at least 8-10 digits).' });
    }

    // 1. Strict duplicate detection
    const existing = await Lead.findOne({ normalizedPhone: normalized })
      .populate('assignedTo', 'name employeeId department')
      .lean();

    if (existing) {
      const isOwnedByMe =
        req.user.role === 'admin' ||
        (existing.assignedTo && existing.assignedTo._id.toString() === req.user._id.toString());

      return res.status(409).json({
        isDuplicate: true,
        message: `A lead with this phone number (${existing.phoneNumber}) already exists in the system.`,
        existingLead: {
          _id: existing._id,
          customerName: existing.customerName,
          phoneNumber: existing.phoneNumber,
          status: existing.status,
          assignedTo: existing.assignedTo,
          createdByName: existing.createdByName,
          createdByEmployeeId: existing.createdByEmployeeId,
          createdAt: existing.createdAt,
          isOwnedByMe
        }
      });
    }

    // 2. Determine lead ownership:
    // If Marketing Employee: ALWAYS assign to logged-in employee (cannot assign to others).
    // If Admin: can assign to a chosen marketing employee or self.
    let assignedEmployeeId = req.user._id;
    let createdByName = req.user.name || 'Staff Member';
    let createdByEmployeeId = req.user.employeeId || (req.user.role === 'admin' ? 'ADMIN' : '');

    if ((req.user.role === 'admin' || req.user.employeeId === 'TSMG018') && adminAssignedTo) {
      assignedEmployeeId = adminAssignedTo;
    }

    const initialStatus = status || 'New Lead';
    const initialRemarks = (remarks && remarks.trim()) ? remarks.trim() : 'Lead created in system';
    const parsedFollowUp = nextFollowUpDate ? new Date(nextFollowUpDate) : null;

    const initialInteraction = {
      activityDate: new Date(),
      discussionRemarks: initialRemarks,
      previousStatus: 'None',
      newStatus: initialStatus,
      performedBy: `${req.user.name} (${req.user.employeeId || (req.user.role === 'admin' ? 'Admin' : 'Staff')})`,
      performedById: req.user._id,
      performedByModel: req.user.role === 'admin' ? 'Admin' : 'Employee',
      nextFollowUpDate: parsedFollowUp
    };

    const newLead = await Lead.create({
      customerName: customerName.trim(),
      phoneNumber: normalized.length === 10 ? `+91 ${normalized}` : phoneNumber.trim(),
      normalizedPhone: normalized,
      customerLocation: customerLocation ? customerLocation.trim() : '',
      purchasePurpose: purchasePurpose || 'Home / Personal Use',
      stoveModel: stoveModel ? stoveModel.trim() : '',
      customStovePrice: customStovePrice !== undefined && customStovePrice !== '' && customStovePrice !== null ? Number(customStovePrice) : null,
      isCustomizedStove: Boolean(isCustomizedStove),
      customStoveNote: customStoveNote ? String(customStoveNote).trim() : '',
      status: initialStatus,
      remarks: initialRemarks,
      leadDate: leadDate ? new Date(leadDate) : new Date(),
      nextFollowUpDate: parsedFollowUp,
      assignedTo: assignedEmployeeId,
      deliveryDetails: deliveryDetails || {},
      billDocument: billDocument || {},
      paymentDetails: paymentDetails || {},
      createdBy: req.user._id,
      createdByType: req.user.role === 'admin' ? 'Admin' : 'Employee',
      createdByName,
      createdByEmployeeId,
      interactionHistory: [initialInteraction]
    });

    // Populate assigned employee details
    await newLead.populate('assignedTo', 'name employeeId department designation email phone');

    // Audit Log
    try {
      await ActivityLog.create({
        action: 'CREATE_MARKETING_LEAD',
        performedBy: `${req.user.role === 'admin' ? 'Admin' : 'Employee'}: ${req.user.name} (${req.user.employeeId || 'Admin'})`,
        employeeId: req.user.role === 'employee' ? req.user._id : undefined,
        description: `Created new lead for customer "${newLead.customerName}" (${newLead.phoneNumber}) - Status: ${newLead.status}.`
      });
    } catch (logErr) {
      console.error('Activity Log Error:', logErr);
    }

    res.status(201).json({
      success: true,
      message: 'Marketing lead created successfully!',
      lead: newLead
    });
  } catch (error) {
    console.error('Create Lead Error:', error);
    if (error.code === 11000) {
      return res.status(409).json({ message: 'A lead with this phone number already exists.' });
    }
    res.status(500).json({ message: error.message || 'Server error while creating lead.' });
  }
};

// @desc    Get leads list with search, filter, pagination, and role-based isolation
// @route   GET /api/leads
// @access  Private (Marketing Employee / Admin)
export const getLeads = async (req, res) => {
  try {
    const {
      search,
      status,
      purchasePurpose,
      stoveModel,
      employeeId,
      scope,
      followUpFilter,
      startDate,
      endDate,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      page = 1,
      limit = 20
    } = req.query;

    const query = {};
    const andConditions = [];

    const rawSearchDigits = String(search || '').replace(/\D/g, '');
    const isFullPhoneLookup = rawSearchDigits.length >= 10;

    // All employees can view all company leads!
    // If filtered by "my" leads or specific employee (bypassed for full 10-digit incoming-call phone lookup):
    if (!isFullPhoneLookup && (employeeId === 'my' || scope === 'my')) {
      andConditions.push({
        $or: [
          { assignedTo: req.user._id },
          { createdBy: req.user._id }
        ]
      });
    } else if (employeeId && employeeId !== 'all') {
      if (mongoose.Types.ObjectId.isValid(employeeId)) {
        andConditions.push({ assignedTo: new mongoose.Types.ObjectId(employeeId) });
      } else {
        const matchedEmp = await Employee.findOne({ employeeId }).select('_id').lean();
        if (matchedEmp) {
          andConditions.push({ assignedTo: matchedEmp._id });
        } else {
          andConditions.push({ assignedTo: null });
        }
      }
    }

    // Status filter
    if (status && status !== 'all') {
      if (status === 'Converted') {
        query.status = { $in: ['Converted', 'Order Confirmed'] };
      } else {
        query.status = status;
      }
    }

    // Purchase Purpose filter
    if (purchasePurpose && purchasePurpose !== 'all') {
      query.purchasePurpose = purchasePurpose;
    }

    // Stove Model filter (partial match)
    if (stoveModel && stoveModel.trim() && stoveModel !== 'all') {
      query.stoveModel = { $regex: stoveModel.trim(), $options: 'i' };
    }

    // Free-text Search (Customer Name, Phone, Location, Stove Model, Remarks)
    if (search && search.trim()) {
      const s = search.trim();
      const phoneDigits = normalizePhoneNumber(s);
      const searchClauses = [
        { customerName: { $regex: s, $options: 'i' } },
        { customerLocation: { $regex: s, $options: 'i' } },
        { stoveModel: { $regex: s, $options: 'i' } },
        { remarks: { $regex: s, $options: 'i' } }
      ];
      if (phoneDigits && phoneDigits.length >= 3) {
        const lastDigits = phoneDigits.length >= 10 ? phoneDigits.slice(-10) : phoneDigits;
        searchClauses.push({ normalizedPhone: { $regex: lastDigits } });
        searchClauses.push({ phoneNumber: { $regex: lastDigits } });
        searchClauses.push({ phoneNumber: { $regex: s, $options: 'i' } });
      }
      andConditions.push({ $or: searchClauses });
    }

    // Date range filter on leadDate or createdAt
    if (startDate || endDate) {
      const dateSubQuery = {};
      if (startDate) {
        dateSubQuery.$gte = new Date(`${startDate}T00:00:00.000Z`);
      }
      if (endDate) {
        dateSubQuery.$lte = new Date(`${endDate}T23:59:59.999Z`);
      }
      andConditions.push({
        $or: [
          { leadDate: dateSubQuery },
          { createdAt: dateSubQuery }
        ]
      });
    }

    if (andConditions.length > 0) {
      query.$and = andConditions;
    }

    // Follow-up Filters
    const now = new Date();
    const { start: todayStart, end: todayEnd } = getDayBoundaries(now);

    const CLOSED_STATUSES = ['Converted', 'Order Confirmed', 'Delivered', 'Not Interested'];

    if (followUpFilter === 'today') {
      query.nextFollowUpDate = { $gte: todayStart, $lte: todayEnd };
      query.status = { $nin: CLOSED_STATUSES };
    } else if (followUpFilter === 'overdue') {
      query.nextFollowUpDate = { $lt: todayStart, $ne: null };
      query.status = { $nin: CLOSED_STATUSES };
    } else if (followUpFilter === 'upcoming') {
      query.nextFollowUpDate = { $gt: todayEnd };
      query.status = { $nin: CLOSED_STATUSES };
    } else if (followUpFilter === 'hasFollowUp') {
      query.nextFollowUpDate = { $ne: null };
      query.status = { $nin: CLOSED_STATUSES };
    }

    if (req.query.idsOnly === 'true') {
      const idDocs = await Lead.find(query).select('_id').lean();
      return res.json({
        ids: idDocs.map((d) => String(d._id)),
        total: idDocs.length
      });
    }

    const sortObj = {};
    if (scope === 'my' || (req.user.role !== 'admin' && req.user.employeeId !== 'TSMG018')) {
      sortObj.forwardedAt = -1;
    }
    sortObj[sortBy] = sortOrder === 'asc' ? 1 : -1;

    // Support fetching all records for Excel export
    const isExport = limit === 'all' || Number(limit) === -1;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = isExport ? 10000 : Math.max(1, parseInt(limit, 10) || 20);
    const skip = (pageNum - 1) * limitNum;

    const [total, leads] = await Promise.all([
      Lead.countDocuments(query),
      Lead.find(query)
        .populate('assignedTo', 'name employeeId department designation email phone')
        .sort(sortObj)
        .skip(skip)
        .limit(limitNum)
        .lean()
    ]);

    res.json({
      leads,
      pagination: {
        total,
        page: pageNum,
        pages: Math.ceil(total / limitNum) || 1,
        limit: limitNum
      }
    });
  } catch (error) {
    console.error('Get Leads Error:', error);
    res.status(500).json({ message: 'Server error retrieving marketing leads.' });
  }
};

// @desc    Get dashboard metrics, conversion rates, and employee performance
// @route   GET /api/leads/stats
// @access  Private (Marketing Employee / Admin)
export const getLeadStats = async (req, res) => {
  try {
    const { startDate, endDate, employeeId, scope } = req.query;

    let targetEmpId = null;
    let targetStaffCode = null;

    if (employeeId === 'my' || scope === 'my') {
      targetEmpId = req.user._id;
    } else if (employeeId && employeeId !== 'all') {
      if (mongoose.Types.ObjectId.isValid(employeeId)) {
        targetEmpId = new mongoose.Types.ObjectId(employeeId);
      } else {
        targetStaffCode = employeeId;
        const matchedEmp = await Employee.findOne({ employeeId }).select('_id').lean();
        if (matchedEmp) {
          targetEmpId = matchedEmp._id;
        }
      }
    }

    const baseFilter = {};
    if (targetEmpId) {
      baseFilter.$or = [
        { assignedTo: targetEmpId },
        { createdBy: targetEmpId }
      ];
    } else if (targetStaffCode) {
      baseFilter.createdByEmployeeId = targetStaffCode;
    }

    if (startDate || endDate) {
      const dateFilter = {};
      if (startDate) dateFilter.$gte = new Date(`${startDate}T00:00:00.000Z`);
      if (endDate) dateFilter.$lte = new Date(`${endDate}T23:59:59.999Z`);
      if (baseFilter.$or) {
        baseFilter.$and = [
          { $or: baseFilter.$or },
          { createdAt: dateFilter }
        ];
        delete baseFilter.$or;
      } else {
        baseFilter.createdAt = dateFilter;
      }
    }

    const now = new Date();
    const { start: todayStart, end: todayEnd } = getDayBoundaries(now);
    const CLOSED_STATUSES = ['Converted', 'Order Confirmed', 'Delivered', 'Not Interested'];

    // Overall team total leads count across all employees for the date range
    const totalTeamLeads = await Lead.countDocuments(
      (startDate || endDate)
        ? {
            createdAt: {
              ...(startDate ? { $gte: new Date(`${startDate}T00:00:00.000Z`) } : {}),
              ...(endDate ? { $lte: new Date(`${endDate}T23:59:59.999Z`) } : {})
            }
          }
        : {}
    );

    // Aggregate counts by status
    const [
      totalLeads,
      newLeads,
      contactedLeads,
      directVisitLeads,
      interestedLeads,
      followUpRequiredLeads,
      convertedLeads,
      deliveredLeads,
      notInterestedLeads,
      myAssignedLeads,
      overdueFollowUps,
      todayFollowUps,
      upcomingFollowUps,
      pendingFollowUpsList,
      forwardedForYou
    ] = await Promise.all([
      Lead.countDocuments(baseFilter),
      Lead.countDocuments({ ...baseFilter, status: 'New Lead' }),
      Lead.countDocuments({ ...baseFilter, status: 'Contacted' }),
      Lead.countDocuments({ ...baseFilter, status: 'Direct Visit' }),
      Lead.countDocuments({ ...baseFilter, status: 'Interested' }),
      Lead.countDocuments({ ...baseFilter, status: 'Follow-up Required' }),
      Lead.countDocuments({ ...baseFilter, status: { $in: ['Converted', 'Order Confirmed'] } }),
      Lead.countDocuments({ ...baseFilter, status: 'Delivered' }),
      Lead.countDocuments({ ...baseFilter, status: 'Not Interested' }),
      Lead.countDocuments({ assignedTo: req.user._id }),
      Lead.countDocuments({
        ...baseFilter,
        nextFollowUpDate: { $lt: todayStart, $ne: null },
        status: { $nin: CLOSED_STATUSES }
      }),
      Lead.countDocuments({
        ...baseFilter,
        nextFollowUpDate: { $gte: todayStart, $lte: todayEnd },
        status: { $nin: CLOSED_STATUSES }
      }),
      Lead.countDocuments({
        ...baseFilter,
        nextFollowUpDate: { $gt: todayEnd },
        status: { $nin: CLOSED_STATUSES }
      }),
      Lead.find({
        ...baseFilter,
        nextFollowUpDate: { $ne: null },
        status: { $nin: CLOSED_STATUSES }
      })
        .sort({ nextFollowUpDate: 1 })
        .limit(6)
        .populate('assignedTo', 'name employeeId')
        .lean(),
      Lead.find({
        assignedTo: req.user._id,
        forwardedAt: { $ne: null },
        status: { $nin: CLOSED_STATUSES }
      })
        .sort({ forwardedAt: -1 })
        .limit(10)
        .populate('assignedTo', 'name employeeId')
        .lean()
    ]);

    const successfulOrders = convertedLeads + deliveredLeads;
    const conversionRate = totalLeads > 0
      ? Number(((successfulOrders / totalLeads) * 100).toFixed(1))
      : 0;

    const stats = {
      totalLeads,
      totalTeamLeads,
      overview: {
        totalLeads: totalTeamLeads || totalLeads
      },
      newLeads,
      contactedLeads,
      directVisitLeads,
      interestedLeads,
      followUpRequiredLeads,
      convertedLeads,
      deliveredLeads,
      notInterestedLeads,
      myAssignedLeads,
      conversionRate,
      overdueFollowUps,
      todayFollowUps,
      upcomingFollowUps,
      pendingFollowUpsList,
      forwardedForYou
    };

    // If Admin or Lead Manager, compute employee-wise performance table across the team
    if (req.user.role === 'admin' || req.user.employeeId === 'TSMG018') {
      const teamAggFilter = {};
      if (startDate || endDate) {
        teamAggFilter.createdAt = {};
        if (startDate) teamAggFilter.createdAt.$gte = new Date(`${startDate}T00:00:00.000Z`);
        if (endDate) teamAggFilter.createdAt.$lte = new Date(`${endDate}T23:59:59.999Z`);
      }

      const employeeStatsAgg = await Lead.aggregate([
        ...(Object.keys(teamAggFilter).length > 0 ? [{ $match: teamAggFilter }] : []),
        {
          $group: {
            _id: '$assignedTo',
            totalLeads: { $sum: 1 },
            newLeads: { $sum: { $cond: [{ $eq: ['$status', 'New Lead'] }, 1, 0] } },
            contacted: { $sum: { $cond: [{ $eq: ['$status', 'Contacted'] }, 1, 0] } },
            interested: { $sum: { $cond: [{ $eq: ['$status', 'Interested'] }, 1, 0] } },
            followUpRequired: { $sum: { $cond: [{ $eq: ['$status', 'Follow-up Required'] }, 1, 0] } },
            converted: { $sum: { $cond: [{ $eq: ['$status', 'Converted'] }, 1, 0] } },
            notInterested: { $sum: { $cond: [{ $eq: ['$status', 'Not Interested'] }, 1, 0] } },
            overdueFollowUps: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $ne: ['$nextFollowUpDate', null] },
                      { $lt: ['$nextFollowUpDate', todayStart] },
                      { $not: { $in: ['$status', ['Converted', 'Not Interested']] } }
                    ]
                  },
                  1,
                  0
                ]
              }
            }
          }
        }
      ]);

      // Fetch all marketing team employees so all marketing employees appear in the table (Dhanush TSMG006 excluded)
      const marketingEmployeesList = await Employee.find({
        employeeId: { $ne: 'TSMG006' },
        $or: [
          { department: { $regex: /marketing/i } },
          { department: { $regex: /sales/i } },
          { designation: { $regex: /marketing/i } },
          { designation: { $regex: /sales/i } }
        ]
      }, 'name employeeId department designation email').lean();

      // Build map of aggregated stats by employee _id
      const aggMap = new Map();
      employeeStatsAgg.forEach(item => {
        if (item._id) aggMap.set(item._id.toString(), item);
      });

      // Map marketing employees to their individual lead status counts
      const performanceList = marketingEmployeesList.map(emp => {
        const item = aggMap.get(emp._id.toString()) || {};
        const total = item.totalLeads || 0;
        const conv = item.converted || 0;
        return {
          employeeId: emp._id,
          name: emp.name,
          staffId: emp.employeeId,
          department: emp.department || 'Sales And Marketing',
          designation: emp.designation || '',
          totalLeads: total,
          newLeads: item.newLeads || 0,
          contacted: item.contacted || 0,
          interested: item.interested || 0,
          followUpRequired: item.followUpRequired || 0,
          converted: conv,
          notInterested: item.notInterested || 0,
          overdueFollowUps: item.overdueFollowUps || 0,
          conversionRate: total > 0 ? Number(((conv / total) * 100).toFixed(1)) : 0
        };
      });

      // Also include any leads assigned to Admin / Direct if any exist
      const unassignedItem = employeeStatsAgg.find(item => !item._id);
      if (unassignedItem) {
        performanceList.push({
          employeeId: null,
          name: 'Direct / Admin Leads',
          staffId: 'ADMIN',
          department: 'Management',
          designation: 'Administrator',
          totalLeads: unassignedItem.totalLeads || 0,
          newLeads: unassignedItem.newLeads || 0,
          contacted: unassignedItem.contacted || 0,
          interested: unassignedItem.interested || 0,
          followUpRequired: unassignedItem.followUpRequired || 0,
          converted: unassignedItem.converted || 0,
          notInterested: unassignedItem.notInterested || 0,
          overdueFollowUps: unassignedItem.overdueFollowUps || 0,
          conversionRate: unassignedItem.totalLeads > 0 
            ? Number(((unassignedItem.converted / unassignedItem.totalLeads) * 100).toFixed(1))
            : 0
        });
      }

      stats.employeePerformance = performanceList.sort((a, b) => b.totalLeads - a.totalLeads);
    }

    res.json(stats);
  } catch (error) {
    console.error('Get Lead Stats Error:', error);
    res.status(500).json({ message: 'Server error retrieving marketing stats.' });
  }
};

// @desc    Get single lead details with complete interaction history
// @route   GET /api/leads/:id
// @access  Private (Marketing Employee / Admin)
export const getLeadById = async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.id)
      .populate('assignedTo', 'name employeeId department designation email phone')
      .lean();

    if (!lead) {
      return res.status(404).json({ message: 'Lead not found.' });
    }

    // Sort interaction history chronologically (latest first)
    if (lead.interactionHistory && lead.interactionHistory.length > 0) {
      lead.interactionHistory.sort((a, b) => new Date(b.activityDate) - new Date(a.activityDate));
    }

    res.json(lead);
  } catch (error) {
    console.error('Get Lead By Id Error:', error);
    res.status(500).json({ message: 'Server error retrieving lead details.' });
  }
};

// @desc    Update lead details (Customer info, model, status, delivery, bill)
// @route   PUT /api/leads/:id
// @access  Private (Marketing Employee / Admin)
export const updateLead = async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.id);

    if (!lead) {
      return res.status(404).json({ message: 'Lead not found.' });
    }

    const {
      customerName,
      phoneNumber,
      customerLocation,
      purchasePurpose,
      stoveModel,
      customStovePrice,
      isCustomizedStove,
      customStoveNote,
      status: newStatus,
      remarks: newRemarks,
      leadDate,
      nextFollowUpDate,
      assignedTo: adminAssignedTo,
      deliveryDetails,
      billDocument,
      paymentDetails
    } = req.body;

    // Check duplicate phone if phone number was altered
    if (phoneNumber && phoneNumber.trim() !== lead.phoneNumber) {
      const normalized = normalizePhoneNumber(phoneNumber);
      const duplicate = await Lead.findOne({
        _id: { $ne: lead._id },
        normalizedPhone: normalized
      }).lean();

      if (duplicate) {
        return res.status(409).json({
          message: `Cannot update: Phone number ${phoneNumber} is already registered under another lead ("${duplicate.customerName}").`
        });
      }
      lead.phoneNumber = normalized.length === 10 ? `+91 ${normalized}` : phoneNumber.trim();
      lead.normalizedPhone = normalized;
    }

    const previousStatus = lead.status;
    let statusChanged = false;
    let discussionLogged = false;

    if (customerName) lead.customerName = customerName.trim();
    if (customerLocation !== undefined) lead.customerLocation = customerLocation ? customerLocation.trim() : '';
    if (purchasePurpose) lead.purchasePurpose = purchasePurpose;
    if (stoveModel !== undefined) lead.stoveModel = stoveModel ? stoveModel.trim() : '';
    if (customStovePrice !== undefined) {
      lead.customStovePrice = customStovePrice !== '' && customStovePrice !== null ? Number(customStovePrice) : null;
    }
    if (isCustomizedStove !== undefined) lead.isCustomizedStove = Boolean(isCustomizedStove);
    if (customStoveNote !== undefined) lead.customStoveNote = customStoveNote ? String(customStoveNote).trim() : '';

    // If Admin or Lead Manager reassigned lead
    if ((req.user.role === 'admin' || req.user.employeeId === 'TSMG018') && adminAssignedTo) {
      lead.assignedTo = adminAssignedTo;
    }

    if (leadDate) {
      lead.leadDate = new Date(leadDate);
    }

    if (nextFollowUpDate !== undefined) {
      lead.nextFollowUpDate = nextFollowUpDate ? new Date(nextFollowUpDate) : null;
    }

    if (newStatus && newStatus !== lead.status) {
      statusChanged = true;
      lead.status = newStatus;
    }

    if (deliveryDetails) {
      lead.deliveryDetails = {
        ...(lead.deliveryDetails ? lead.deliveryDetails.toObject?.() || lead.deliveryDetails : {}),
        ...deliveryDetails
      };
      discussionLogged = true;
    }

    if (billDocument) {
      lead.billDocument = {
        ...(lead.billDocument ? lead.billDocument.toObject?.() || lead.billDocument : {}),
        ...billDocument
      };
      discussionLogged = true;
    }

    if (paymentDetails) {
      const existingPay = lead.paymentDetails ? (lead.paymentDetails.toObject?.() || lead.paymentDetails) : {};
      const parsedTotal = paymentDetails.totalAmount !== undefined ? Number(paymentDetails.totalAmount) : (existingPay.totalAmount || 0);
      const parsedPaid = paymentDetails.amountPaid !== undefined ? Number(paymentDetails.amountPaid) : (existingPay.amountPaid || 0);
      const parsedBalance = Math.max(0, parsedTotal - parsedPaid);
      lead.paymentDetails = {
        ...existingPay,
        ...paymentDetails,
        totalAmount: parsedTotal,
        amountPaid: parsedPaid,
        balanceDue: parsedBalance
      };
      discussionLogged = true;
    }

    if (newRemarks && newRemarks.trim() && newRemarks.trim() !== lead.remarks) {
      discussionLogged = true;
      lead.remarks = newRemarks.trim();
    }

    // If status changed or remarks updated, log into permanent Interaction History
    if (statusChanged || discussionLogged) {
      const historyEntry = {
        activityDate: new Date(),
        discussionRemarks: (newRemarks && newRemarks.trim())
          ? newRemarks.trim()
          : (statusChanged ? `Status updated from "${previousStatus}" to "${lead.status}"` : 'Order/Delivery details updated'),
        previousStatus,
        newStatus: lead.status,
        performedBy: `${req.user.name} (${req.user.employeeId || (req.user.role === 'admin' ? 'Admin' : 'Staff')})`,
        performedById: req.user._id,
        performedByModel: req.user.role === 'admin' ? 'Admin' : 'Employee',
        nextFollowUpDate: lead.nextFollowUpDate
      };
      lead.interactionHistory.push(historyEntry);
    }

    await lead.save();
    await lead.populate('assignedTo', 'name employeeId department designation email phone');

    // Audit log
    try {
      await ActivityLog.create({
        action: 'UPDATE_MARKETING_LEAD',
        performedBy: `${req.user.role === 'admin' ? 'Admin' : 'Employee'}: ${req.user.name} (${req.user.employeeId || 'Admin'})`,
        employeeId: req.user.role === 'employee' ? req.user._id : undefined,
        description: `Updated lead for "${lead.customerName}" (${lead.phoneNumber}) - Current Status: ${lead.status}.`
      });
    } catch (logErr) {
      console.error('Activity Log Error:', logErr);
    }

    res.json({
      success: true,
      message: 'Lead updated successfully!',
      lead
    });
  } catch (error) {
    console.error('Update Lead Error:', error);
    res.status(500).json({ message: error.message || 'Server error while updating lead.' });
  }
};

// @desc    Add a customer discussion / interaction activity without overwriting history
// @route   POST /api/leads/:id/interactions
// @access  Private (Marketing Employee / Admin)
export const addLeadInteraction = async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.id);

    if (!lead) {
      return res.status(404).json({ message: 'Lead not found.' });
    }

    const {
      discussionRemarks,
      newStatus,
      nextFollowUpDate,
      activityDate,
      stoveModel,
      customStovePrice,
      isCustomizedStove,
      customStoveNote,
      purchasePurpose,
      customerName,
      phoneNumber,
      customerLocation,
      deliveryAddress,
      placeOfSupply,
      pincode,
      orderQuantity,
      requirementDate,
      generateInvoice,
      invoiceNumber,
      deliveryDetails,
      billDocument,
      paymentDetails
    } = req.body;

    if (customerName && customerName.trim()) {
      lead.customerName = customerName.trim();
    }
    if (phoneNumber && phoneNumber.trim()) {
      lead.phoneNumber = phoneNumber.trim();
      lead.normalizedPhone = normalizePhoneNumber(phoneNumber);
    }
    if (customerLocation !== undefined) {
      lead.customerLocation = customerLocation.trim();
    }
    if (deliveryAddress !== undefined) {
      lead.deliveryAddress = String(deliveryAddress || '').trim();
    }
    if (placeOfSupply !== undefined) {
      lead.placeOfSupply = String(placeOfSupply || '').trim();
    }
    if (pincode !== undefined) {
      lead.pincode = String(pincode || '').trim();
    }
    if (orderQuantity !== undefined) {
      lead.orderQuantity = Math.max(1, Number(orderQuantity || 1));
    }
    if (requirementDate !== undefined) {
      lead.requirementDate = requirementDate ? new Date(requirementDate) : null;
    }
    if (generateInvoice !== undefined) {
      lead.generateInvoice = Boolean(generateInvoice);
    }
    if (invoiceNumber !== undefined) {
      lead.invoiceNumber = String(invoiceNumber || '').trim();
    }

    const previousStatus = lead.status;
    const finalNewStatus = newStatus || lead.status;
    const parsedFollowUp = nextFollowUpDate ? new Date(nextFollowUpDate) : lead.nextFollowUpDate;

    // Require complete order confirmation details when confirming an order
    if (['Order Confirmed', 'Converted'].includes(finalNewStatus) && !['Order Confirmed', 'Converted', 'Delivered'].includes(previousStatus)) {
      const effectiveName = (customerName || lead.customerName || '').trim();
      const effectivePhone = (phoneNumber || lead.phoneNumber || '').trim();
      const effectiveAddr = (deliveryAddress !== undefined ? deliveryAddress : lead.deliveryAddress || '').trim();
      const effectivePos = (placeOfSupply !== undefined ? placeOfSupply : lead.placeOfSupply || '').trim();
      const effectiveStove = (stoveModel !== undefined ? stoveModel : lead.stoveModel || '').trim();
      const effectiveReqDate = requirementDate || lead.requirementDate;

      if (!effectiveName || !effectivePhone || !effectiveAddr || !effectivePos || !effectiveStove || !effectiveReqDate) {
        return res.status(400).json({
          message: 'Order Confirmed requires Customer Name, Phone Number, Delivery Address, Place of Supply, Stove Model, and Requirement Date.'
        });
      }
    }

    // Handle payment details if passed
    if (paymentDetails) {
      const existingPay = lead.paymentDetails ? (lead.paymentDetails.toObject?.() || lead.paymentDetails) : {};
      const parsedTotal = paymentDetails.totalAmount !== undefined ? Number(paymentDetails.totalAmount) : (existingPay.totalAmount || 0);
      const parsedPaid = paymentDetails.amountPaid !== undefined ? Number(paymentDetails.amountPaid) : (existingPay.amountPaid || 0);
      const parsedBalance = Math.max(0, parsedTotal - parsedPaid);

      let finalStatus = paymentDetails.paymentStatus || existingPay.paymentStatus;
      if (!finalStatus || finalStatus === 'Unpaid / Pending') {
        if (parsedPaid > 0 && parsedBalance === 0) finalStatus = 'Fully Paid';
        else if (parsedPaid > 0 && parsedBalance > 0) finalStatus = 'Advance Paid';
      }

      lead.paymentDetails = {
        ...existingPay,
        ...paymentDetails,
        totalAmount: parsedTotal,
        amountPaid: parsedPaid,
        balanceDue: parsedBalance,
        paymentStatus: finalStatus,
        paymentDate: paymentDetails.paymentDate ? new Date(paymentDetails.paymentDate) : (parsedPaid > 0 ? (existingPay.paymentDate || new Date()) : null)
      };
    }

    // Default remarks if empty so users can quickly update status or stove model
    let autoRemark = '';
    if (finalNewStatus === 'Order Confirmed' || finalNewStatus === 'Converted') {
      const paid = lead.paymentDetails?.amountPaid || 0;
      const mode = lead.paymentDetails?.paymentMode || 'Payment';
      const bal = lead.paymentDetails?.balanceDue || 0;
      autoRemark = paid > 0 
        ? `Order Confirmed: ₹${Number(paid).toLocaleString('en-IN')} received via ${mode}. Remaining Balance: ₹${Number(bal).toLocaleString('en-IN')}`
        : `Order Confirmed (Payment pending/COD)`;
    } else if (finalNewStatus !== previousStatus) {
      autoRemark = `Status updated from "${previousStatus}" to "${finalNewStatus}"`;
    } else if (stoveModel && stoveModel !== lead.stoveModel) {
      autoRemark = `Stove model updated to ${stoveModel}`;
    } else {
      autoRemark = `Order / Lead details updated by ${req.user.name}`;
    }

    const effectiveRemarks = (discussionRemarks && discussionRemarks.trim())
      ? discussionRemarks.trim()
      : autoRemark;

    const newActivity = {
      activityDate: activityDate ? new Date(activityDate) : new Date(),
      discussionRemarks: effectiveRemarks,
      previousStatus,
      newStatus: finalNewStatus,
      performedBy: `${req.user.name} (${req.user.employeeId || (req.user.role === 'admin' ? 'Admin' : 'Staff')})`,
      performedById: req.user._id,
      performedByModel: req.user.role === 'admin' ? 'Admin' : 'Employee',
      nextFollowUpDate: parsedFollowUp
    };

    // Update parent lead record
    lead.status = finalNewStatus;
    lead.remarks = effectiveRemarks;
    if (stoveModel !== undefined) {
      lead.stoveModel = stoveModel ? stoveModel.trim() : '';
    }
    if (customStovePrice !== undefined) {
      lead.customStovePrice = customStovePrice !== '' && customStovePrice !== null ? Number(customStovePrice) : null;
    }
    if (isCustomizedStove !== undefined) {
      lead.isCustomizedStove = Boolean(isCustomizedStove);
    }
    if (customStoveNote !== undefined) {
      lead.customStoveNote = customStoveNote ? String(customStoveNote).trim() : '';
    }
    if (purchasePurpose) {
      lead.purchasePurpose = purchasePurpose;
    }
    if (nextFollowUpDate !== undefined) {
      lead.nextFollowUpDate = parsedFollowUp;
    }
    if (deliveryDetails) {
      lead.deliveryDetails = {
        ...(lead.deliveryDetails ? lead.deliveryDetails.toObject?.() || lead.deliveryDetails : {}),
        ...deliveryDetails
      };
    }
    if (billDocument) {
      lead.billDocument = {
        ...(lead.billDocument ? lead.billDocument.toObject?.() || lead.billDocument : {}),
        ...billDocument
      };
    }
    lead.interactionHistory.push(newActivity);

    // When Order is Confirmed for the first time, push Requirement to Inventory & create ChannelOrder
    if (['Order Confirmed', 'Converted'].includes(finalNewStatus) && !lead.channelOrderId) {
      const qty = Math.max(1, Number(lead.orderQuantity || 1));
      const matchedProd = await resolveProductForItem({ productName: lead.stoveModel });
      const unitPrice = Number(lead.customStovePrice || matchedProd?.price || lead.paymentDetails?.totalAmount || 0);
      const costPrice = Number(matchedProd?.costPrice || 0);
      const orderItems = [{
        productId: matchedProd?._id || null,
        sku: matchedProd?.sku || matchedProd?.barcode || matchedProd?.modelCode || '',
        productName: lead.stoveModel || matchedProd?.name || 'Rocket Stove',
        qty,
        unitPrice,
        costPrice
      }];

      const count = await ChannelOrder.countDocuments();
      const yr = new Date().getFullYear();
      let seq = count + 1;
      let orderNum = `SM-${yr}-${String(seq).padStart(4, '0')}`;
      while (await ChannelOrder.exists({ orderNumber: orderNum })) {
        seq += 1;
        orderNum = `SM-${yr}-${String(seq).padStart(4, '0')}`;
      }

      const assignedEmp = await Employee.findById(lead.assignedTo).select('name employeeId').lean();
      const grossAmount = unitPrice * qty;
      const costAmount = costPrice * qty;

      const chOrder = await ChannelOrder.create({
        orderNumber: orderNum,
        leadId: lead._id,
        assignedStaffId: lead.assignedTo,
        assignedStaffName: assignedEmp ? `${assignedEmp.name} (${assignedEmp.employeeId || ''})` : '',
        platform: 'Other',
        orderDate: new Date(),
        requirementDate: lead.requirementDate || new Date(),
        placeOfSupply: lead.placeOfSupply || '',
        invoiceNumber: lead.invoiceNumber || '',
        customerName: lead.customerName,
        phone: lead.phoneNumber,
        city: lead.customerLocation || '',
        pincode: lead.pincode || '',
        address: lead.deliveryAddress || '',
        items: orderItems,
        grossAmount,
        costAmount,
        netProfit: grossAmount - costAmount,
        orderStatus: 'Confirmed',
        fulfillmentStage: 'Requirement',
        paymentDetails: {
          paymentMode: lead.paymentDetails?.paymentMode === 'Cash on Delivery (COD)' ? 'COD' : 'Prepaid',
          settlementStatus: (lead.paymentDetails?.amountPaid || 0) >= grossAmount && grossAmount > 0 ? 'Settled' : (lead.paymentDetails?.amountPaid || 0) > 0 ? 'Partial' : 'Pending',
          amountReceived: Number(lead.paymentDetails?.amountPaid || 0),
          pendingAmount: Math.max(0, grossAmount - Number(lead.paymentDetails?.amountPaid || 0))
        },
        notes: lead.isCustomizedStove ? `Customized: ${lead.customStoveNote || 'Yes'}` : '',
        createdByName: req.user?.name || req.user?.employeeId || 'Staff'
      });

      lead.channelOrderId = chOrder._id;
      lead.fulfillmentStatus = 'Requirement';

      await applyOrderConfirmedToStock(
        orderItems,
        `Order Confirmed ${orderNum} (${lead.customerName})`,
        req.user?.name || req.user?.employeeId
      );
    }

    await lead.save();
    await lead.populate('assignedTo', 'name employeeId department designation email phone');

    // Sort history chronologically
    const sortedHistory = [...lead.interactionHistory].sort(
      (a, b) => new Date(b.activityDate) - new Date(a.activityDate)
    );

    res.status(201).json({
      success: true,
      message: 'Customer interaction recorded successfully!',
      lead: {
        ...lead.toObject(),
        interactionHistory: sortedHistory
      }
    });
  } catch (error) {
    console.error('Add Interaction Error:', error);
    res.status(500).json({ message: error.message || 'Server error recording interaction.' });
  }
};

// @desc    Upload bill / invoice document for a confirmed lead
// @route   POST /api/leads/:id/bill
// @access  Private (Marketing Employee / Admin)
export const uploadLeadBill = async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.id);
    if (!lead) {
      return res.status(404).json({ message: 'Lead not found.' });
    }

    if (!req.file) {
      return res.status(400).json({ message: 'Please select a bill or invoice file to upload.' });
    }

    const billUrl = `/uploads/leads/bills/${req.file.filename}`;
    const previousStatus = lead.status;

    lead.billDocument = {
      url: billUrl,
      filename: req.file.filename,
      originalName: req.file.originalname,
      size: req.file.size,
      mimetype: req.file.mimetype,
      uploadedAt: new Date(),
      uploadedBy: `${req.user.name} (${req.user.employeeId || (req.user.role === 'admin' ? 'Admin' : 'Staff')})`
    };

    // If order was in inquiry stages, automatically advance to Converted / Order Confirmed
    if (lead.status === 'New Lead' || lead.status === 'Contacted' || lead.status === 'Follow-up Required') {
      lead.status = 'Converted';
    }

    // Log in interaction history
    lead.interactionHistory.push({
      activityDate: new Date(),
      discussionRemarks: `Order Bill / Invoice attached: "${req.file.originalname}"`,
      previousStatus,
      newStatus: lead.status,
      performedBy: `${req.user.name} (${req.user.employeeId || (req.user.role === 'admin' ? 'Admin' : 'Staff')})`,
      performedById: req.user._id,
      performedByModel: req.user.role === 'admin' ? 'Admin' : 'Employee'
    });

    await lead.save();
    await lead.populate('assignedTo', 'name employeeId department designation email phone');

    res.json({
      success: true,
      message: 'Bill uploaded successfully!',
      lead
    });
  } catch (err) {
    console.error('Upload Lead Bill Error:', err);
    res.status(500).json({ message: err.message || 'Server error uploading bill.' });
  }
};

// @desc    Delete bill / invoice document for a lead
// @route   DELETE /api/leads/:id/bill
// @access  Private (Marketing Employee / Admin)
export const deleteLeadBill = async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.id);
    if (!lead) {
      return res.status(404).json({ message: 'Lead not found.' });
    }

    if (lead.billDocument?.filename) {
      const filePath = path.join(LEAD_BILLS_DIR, lead.billDocument.filename);
      if (fs.existsSync(filePath)) {
        try { fs.unlinkSync(filePath); } catch (e) {}
      }
    }

    lead.billDocument = {
      url: '',
      filename: '',
      originalName: '',
      size: 0,
      mimetype: '',
      uploadedAt: null,
      uploadedBy: ''
    };

    await lead.save();
    await lead.populate('assignedTo', 'name employeeId department designation email phone');

    res.json({
      success: true,
      message: 'Bill removed successfully!',
      lead
    });
  } catch (err) {
    console.error('Delete Lead Bill Error:', err);
    res.status(500).json({ message: err.message || 'Server error removing bill.' });
  }
};

// @desc    Upload payment confirmation proof (screenshot/receipt) for a lead
// @route   POST /api/leads/:id/payment-proof
// @access  Private (Marketing Employee / Admin)
export const uploadLeadPaymentProof = async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.id);
    if (!lead) {
      return res.status(404).json({ message: 'Lead not found.' });
    }

    if (!req.file) {
      return res.status(400).json({ message: 'Please select a payment screenshot or receipt file to upload.' });
    }

    const proofUrl = `/uploads/leads/payments/${req.file.filename}`;
    const previousStatus = lead.status;

    const {
      amountPaid,
      totalAmount,
      paymentMode,
      transactionId,
      paymentStatus,
      paymentNotes
    } = req.body;

    const existingPay = lead.paymentDetails ? (lead.paymentDetails.toObject?.() || lead.paymentDetails) : {};
    const parsedTotal = totalAmount !== undefined ? Number(totalAmount) : (existingPay.totalAmount || 0);
    const parsedPaid = amountPaid !== undefined ? Number(amountPaid) : (existingPay.amountPaid || 0);
    const parsedBalance = Math.max(0, parsedTotal - parsedPaid);

    let finalStatus = paymentStatus || existingPay.paymentStatus;
    if (!finalStatus || finalStatus === 'Unpaid / Pending') {
      if (parsedPaid > 0 && parsedBalance === 0) finalStatus = 'Fully Paid';
      else if (parsedPaid > 0 && parsedBalance > 0) finalStatus = 'Advance Paid';
    }

    // Remove old file if replacing
    if (existingPay.paymentProofFilename && existingPay.paymentProofFilename !== req.file.filename) {
      const oldPath = path.join(LEAD_PAYMENTS_DIR, existingPay.paymentProofFilename);
      if (fs.existsSync(oldPath)) {
        try { fs.unlinkSync(oldPath); } catch (e) {}
      }
    }

    lead.paymentDetails = {
      ...existingPay,
      totalAmount: parsedTotal,
      amountPaid: parsedPaid,
      balanceDue: parsedBalance,
      paymentStatus: finalStatus,
      paymentMode: paymentMode !== undefined ? paymentMode : (existingPay.paymentMode || ''),
      transactionId: transactionId !== undefined ? transactionId : (existingPay.transactionId || ''),
      paymentNotes: paymentNotes !== undefined ? paymentNotes : (existingPay.paymentNotes || ''),
      paymentDate: new Date(),
      paymentProofUrl: proofUrl,
      paymentProofFilename: req.file.filename,
      paymentProofOriginalName: req.file.originalname,
      paymentProofSize: req.file.size,
      paymentProofMimeType: req.file.mimetype,
      paymentProofUploadedAt: new Date(),
      paymentProofUploadedBy: `${req.user.name} (${req.user.employeeId || (req.user.role === 'admin' ? 'Admin' : 'Staff')})`
    };

    // If order was in inquiry stages, automatically advance to Order Confirmed
    if (['New Lead', 'Contacted', 'Interested', 'Follow-up Required'].includes(lead.status)) {
      lead.status = 'Order Confirmed';
    }

    // Log in interaction history
    lead.interactionHistory.push({
      activityDate: new Date(),
      discussionRemarks: `💰 Payment Proof Attached: "${req.file.originalname}" — ₹${Number(parsedPaid).toLocaleString('en-IN')} received via ${lead.paymentDetails.paymentMode || 'Online'}${lead.paymentDetails.transactionId ? ` (UTR: ${lead.paymentDetails.transactionId})` : ''}. Balance: ₹${Number(parsedBalance).toLocaleString('en-IN')}`,
      previousStatus,
      newStatus: lead.status,
      performedBy: `${req.user.name} (${req.user.employeeId || (req.user.role === 'admin' ? 'Admin' : 'Staff')})`,
      performedById: req.user._id,
      performedByModel: req.user.role === 'admin' ? 'Admin' : 'Employee'
    });

    await lead.save();
    await lead.populate('assignedTo', 'name employeeId department designation email phone');

    res.json({
      success: true,
      message: 'Payment confirmation proof uploaded successfully!',
      lead
    });
  } catch (err) {
    console.error('Upload Payment Proof Error:', err);
    res.status(500).json({ message: err.message || 'Server error uploading payment proof.' });
  }
};

// @desc    Delete payment confirmation proof
// @route   DELETE /api/leads/:id/payment-proof
// @access  Private (Marketing Employee / Admin)
export const deleteLeadPaymentProof = async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.id);
    if (!lead) {
      return res.status(404).json({ message: 'Lead not found.' });
    }

    if (lead.paymentDetails?.paymentProofFilename) {
      const filePath = path.join(LEAD_PAYMENTS_DIR, lead.paymentDetails.paymentProofFilename);
      if (fs.existsSync(filePath)) {
        try { fs.unlinkSync(filePath); } catch (e) {}
      }
    }

    if (lead.paymentDetails) {
      lead.paymentDetails.paymentProofUrl = '';
      lead.paymentDetails.paymentProofFilename = '';
      lead.paymentDetails.paymentProofOriginalName = '';
      lead.paymentDetails.paymentProofSize = 0;
      lead.paymentDetails.paymentProofMimeType = '';
      lead.paymentDetails.paymentProofUploadedAt = null;
      lead.paymentDetails.paymentProofUploadedBy = '';
    }

    await lead.save();
    await lead.populate('assignedTo', 'name employeeId department designation email phone');

    res.json({
      success: true,
      message: 'Payment proof removed successfully!',
      lead
    });
  } catch (err) {
    console.error('Delete Payment Proof Error:', err);
    res.status(500).json({ message: err.message || 'Server error removing payment proof.' });
  }
};

// @desc    Delete a lead
// @route   DELETE /api/leads/:id
// @access  Private (Admin Only)
export const deleteLead = async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.id);

    if (!lead) {
      return res.status(404).json({ message: 'Lead not found.' });
    }

    // Only admin can delete leads
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Only administrators can delete customer leads.' });
    }

    await Lead.findByIdAndDelete(req.params.id);

    try {
      await ActivityLog.create({
        action: 'DELETE_MARKETING_LEAD',
        performedBy: `Admin: ${req.user.name}`,
        description: `Deleted marketing lead "${lead.customerName}" (${lead.phoneNumber}).`
      });
    } catch (logErr) {
      console.error('Activity Log Error:', logErr);
    }

    res.json({ success: true, message: 'Marketing lead deleted successfully.' });
  } catch (error) {
    console.error('Delete Lead Error:', error);
    res.status(500).json({ message: 'Server error deleting lead.' });
  }
};

// @desc    Get marketing team employees for filters and assignment dropdowns
// @route   GET /api/leads/marketing-employees
// @access  Private (Admin / Marketing Employee)
export const getMarketingEmployees = async (req, res) => {
  try {
    // Find all active employees whose department contains Sales or Marketing (plus TSMG002 Ganga; excluding Dhanush TSMG006)
    const query = {
      status: 'Active',
      employeeId: { $ne: 'TSMG006' },
      $or: [
        { employeeId: 'TSMG002' },
        { department: { $regex: /marketing/i } },
        { department: { $regex: /sales/i } },
        { designation: { $regex: /marketing/i } },
        { designation: { $regex: /sales/i } }
      ]
    };

    let employees = await Employee.find(query, 'name employeeId department designation email phone status')
      .sort({ name: 1 })
      .lean();

    // If few found, fallback to active employees (excluding Dhanush TSMG006) so admin can assign to any staff
    if (!employees || employees.length === 0) {
      employees = await Employee.find({ status: 'Active', employeeId: { $ne: 'TSMG006' } }, 'name employeeId department designation email phone')
        .sort({ name: 1 })
        .lean();
    }

    res.json(employees);
  } catch (error) {
    console.error('Get Marketing Employees Error:', error);
    res.status(500).json({ message: 'Error retrieving marketing team employees.' });
  }
};

// @desc    Check which phone numbers from a bulk upload already exist in EMS
// @route   POST /api/leads/bulk-check-duplicates
// @access  Private (Admin or Deepak TSMG018)
export const checkBulkDuplicatePhones = async (req, res) => {
  try {
    const { phoneNumbers = [] } = req.body;
    const normalizedList = Array.from(
      new Set(
        (Array.isArray(phoneNumbers) ? phoneNumbers : [])
          .map((p) => normalizePhoneNumber(p))
          .filter((n) => n.length === 10)
      )
    );

    if (normalizedList.length === 0) {
      return res.json({ existingPhones: [] });
    }

    const existingDocs = await Lead.find({
      normalizedPhone: { $in: normalizedList }
    })
      .select('normalizedPhone')
      .lean();

    const existingPhones = existingDocs.map((d) => d.normalizedPhone);
    res.json({ existingPhones });
  } catch (error) {
    console.error('Bulk Check Duplicates Error:', error);
    res.status(500).json({ message: 'Failed to check duplicate numbers.' });
  }
};

// @desc    Bulk import & assign phone numbers from Excel to selected employees
// @route   POST /api/leads/bulk-assign
// @access  Private (Admin or Deepak TSMG018)
export const bulkAssignLeads = async (req, res) => {
  try {
    if (req.user.role !== 'admin' && req.user.employeeId !== 'TSMG018') {
      return res.status(403).json({ message: 'Only Admin or Marketing Lead Manager can bulk assign leads.' });
    }

    const { leads = [], phoneNumbers = [], employeeIds = [], shuffle = false, priority = 'Medium' } = req.body;
    const VALID_PRIORITIES = ['Urgent', 'High', 'Medium', 'Low'];
    const defaultPriority = VALID_PRIORITIES.includes(priority) ? priority : 'Medium';

    const rawItems = Array.isArray(leads) && leads.length > 0
      ? leads
      : (Array.isArray(phoneNumbers) ? phoneNumbers.map(n => ({ phoneNumber: n })) : []);

    if (rawItems.length === 0) {
      return res.status(400).json({ message: 'Please provide at least one valid phone number.' });
    }
    if (!Array.isArray(employeeIds) || employeeIds.length === 0) {
      return res.status(400).json({ message: 'Please select at least one employee.' });
    }

    const employees = await Employee.find({ _id: { $in: employeeIds } })
      .select('_id name employeeId')
      .lean();

    if (!employees.length) {
      return res.status(400).json({ message: 'No valid employees found for assignment.' });
    }

    // Preserve selection order unless shuffle is requested
    const empMap = new Map(employees.map(e => [e._id.toString(), e]));
    let orderedEmployees = employeeIds.map(id => empMap.get(String(id))).filter(Boolean);

    // Deduplicate by normalized 10-digit phone number
    const seenPhones = new Set();
    let itemsList = [];
    for (const item of rawItems) {
      const num = normalizePhoneNumber(item?.phoneNumber);
      if (num.length === 10 && !seenPhones.has(num)) {
        seenPhones.add(num);
        itemsList.push({
          phoneNumber: num,
          customerName: String(item?.customerName || '').trim(),
          customerLocation: String(item?.customerLocation || '').trim()
        });
      }
    }

    if (shuffle) {
      for (let i = itemsList.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [itemsList[i], itemsList[j]] = [itemsList[j], itemsList[i]];
      }
      for (let i = orderedEmployees.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [orderedEmployees[i], orderedEmployees[j]] = [orderedEmployees[j], orderedEmployees[i]];
      }
    }

    const existingDocs = await Lead.find({ normalizedPhone: { $in: itemsList.map(i => i.phoneNumber) } })
      .select('normalizedPhone')
      .lean();
    const existingSet = new Set(existingDocs.map(d => d.normalizedPhone));

    const toInsert = [];
    const perEmployeeCounts = {};
    orderedEmployees.forEach(e => { perEmployeeCounts[e.name] = 0; });

    let skippedCount = 0;
    let assignIdx = 0;

    for (const item of itemsList) {
      const num = item.phoneNumber;
      if (existingSet.has(num)) {
        skippedCount++;
        continue;
      }
      const emp = orderedEmployees[assignIdx % orderedEmployees.length];
      assignIdx++;
      perEmployeeCounts[emp.name] = (perEmployeeCounts[emp.name] || 0) + 1;

      const rowPriority = VALID_PRIORITIES.includes(item?.priority) ? item.priority : defaultPriority;
      toInsert.push({
        customerName: item.customerName || `WhatsApp Lead (${num.slice(-4)})`,
        customerLocation: item.customerLocation || '',
        phoneNumber: num,
        normalizedPhone: num,
        status: 'New Lead',
        priority: rowPriority,
        assignedTo: emp._id,
        createdBy: emp._id,
        createdByModel: 'Employee',
        createdByName: emp.name,
        createdByEmployeeId: emp.employeeId,
        leadDate: new Date()
      });
    }

    if (toInsert.length > 0) {
      await Lead.insertMany(toInsert, { ordered: false });
    } else {
      return res.status(409).json({
        message: `All ${skippedCount} number(s) in this file are already uploaded in EMS. Duplicate upload blocked.`,
        insertedCount: 0,
        skippedCount
      });
    }

    res.status(201).json({
      message: `Assigned ${toInsert.length} leads (${skippedCount} duplicates skipped).`,
      insertedCount: toInsert.length,
      skippedCount,
      perEmployeeCounts
    });
  } catch (error) {
    console.error('Bulk Assign Leads Error:', error);
    res.status(500).json({ message: 'Failed to bulk assign leads.' });
  }
};

const getTodayIstDate = () => {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
};

// @desc    Get logged-in employee's calling number for today
// @route   GET /api/leads/calling-number/today
export const getTodayCallingNumber = async (req, res) => {
  try {
    const today = getTodayIstDate();
    const record = await DailyCallingNumber.findOne({ employee: req.user._id, date: today }).lean();
    res.json({ date: today, record: record || null });
  } catch (error) {
    console.error('Get Today Calling Number Error:', error);
    res.status(500).json({ message: 'Failed to fetch today calling number.' });
  }
};

// @desc    Set or update logged-in employee's calling number for today
// @route   POST /api/leads/calling-number/today
export const setTodayCallingNumber = async (req, res) => {
  try {
    const { phoneNumber } = req.body;
    const clean = String(phoneNumber || '').trim();
    if (!clean) {
      return res.status(400).json({ message: 'Please enter a valid calling number.' });
    }
    const today = getTodayIstDate();
    const record = await DailyCallingNumber.findOneAndUpdate(
      { employee: req.user._id, date: today },
      {
        employee: req.user._id,
        employeeName: req.user.name || '',
        employeeId: req.user.employeeId || '',
        date: today,
        phoneNumber: clean
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();
    res.json({ date: today, record });
  } catch (error) {
    console.error('Set Today Calling Number Error:', error);
    res.status(500).json({ message: 'Failed to save calling number.' });
  }
};

// @desc    Get all employees' calling numbers for a specific date (Admin / Deepak TSMG018)
// @route   GET /api/leads/calling-number/logs?date=YYYY-MM-DD
export const getCallingNumberLogs = async (req, res) => {
  try {
    if (req.user.role !== 'admin' && req.user.employeeId !== 'TSMG018') {
      return res.status(403).json({ message: 'Access denied.' });
    }
    const targetDate = req.query.date || getTodayIstDate();
    const logs = await DailyCallingNumber.find({ date: targetDate })
      .sort({ employeeName: 1 })
      .lean();
    res.json({ date: targetDate, logs });
  } catch (error) {
    console.error('Get Calling Number Logs Error:', error);
    res.status(500).json({ message: 'Failed to fetch calling number logs.' });
  }
};

// @desc    Forward/transfer a lead to another marketing employee (e.g. for language support)
// @route   POST /api/leads/:id/forward
// @access  Private (Lead owner, Admin, or TSMG018)
export const forwardLead = async (req, res) => {
  try {
    const { targetEmployeeId, language = '', note = '' } = req.body;

    if (!targetEmployeeId) {
      return res.status(400).json({ message: 'Please select an employee to forward this lead to.' });
    }

    const lead = await Lead.findById(req.params.id).populate('assignedTo', 'name employeeId');
    if (!lead) {
      return res.status(404).json({ message: 'Lead not found.' });
    }

    const isAdminOrManager = req.user.role === 'admin' || req.user.employeeId === 'TSMG018';
    const currentAssignedId = String(lead.assignedTo?._id || lead.assignedTo || '');
    if (!isAdminOrManager && currentAssignedId !== String(req.user._id)) {
      return res.status(403).json({
        message: 'You can only forward leads assigned to you.'
      });
    }

    const targetEmp = await Employee.findById(targetEmployeeId).select('name employeeId department status').lean();
    if (!targetEmp) {
      return res.status(404).json({ message: 'Target employee not found.' });
    }
    if (targetEmp.status !== 'Active') {
      return res.status(400).json({ message: `${targetEmp.name} is currently ${targetEmp.status}.` });
    }
    if (String(targetEmp._id) === currentAssignedId) {
      return res.status(400).json({ message: `This lead is already assigned to ${targetEmp.name}.` });
    }

    const prevAssigneeName = lead.assignedTo?.name || req.user.name || 'Team';
    const cleanLang = String(language || '').trim();
    const cleanNote = String(note || '').trim();

    if (isAdminOrManager) {
      // Admin / Lead Manager (Deepak) forwards immediately without waiting for approval
      lead.forwardedFrom = lead.assignedTo?._id || lead.assignedTo || null;
      lead.forwardedFromName = prevAssigneeName;
      lead.forwardedAt = new Date();
      if (cleanLang) {
        lead.preferredLanguage = cleanLang;
      }
      lead.forwardReason = cleanNote || (cleanLang ? `Language: ${cleanLang}` : 'Forwarded by Admin/Manager');
      lead.assignedTo = targetEmp._id;
      lead.pendingForward = {
        status: 'Approved',
        targetEmployee: targetEmp._id,
        targetEmployeeName: targetEmp.name,
        targetEmployeeId: targetEmp.employeeId,
        requestedBy: req.user._id,
        requestedByName: req.user.name || req.user.employeeId,
        language: cleanLang,
        note: cleanNote,
        requestedAt: new Date(),
        reviewedByName: req.user.name || req.user.employeeId,
        reviewedAt: new Date(),
        rejectionReason: ''
      };

      const remarkParts = [`Forwarded to ${targetEmp.name} (${targetEmp.employeeId})`];
      if (cleanLang) remarkParts.push(`Language: ${cleanLang}`);
      if (cleanNote) remarkParts.push(`Note: ${cleanNote}`);

      if (!Array.isArray(lead.interactionHistory)) lead.interactionHistory = [];
      lead.interactionHistory.push({
        activityDate: new Date(),
        discussionRemarks: remarkParts.join(' • '),
        previousStatus: lead.status,
        newStatus: lead.status,
        performedBy: req.user.name || req.user.employeeId || 'Admin',
        performedById: req.user._id,
        performedByModel: req.user.role === 'admin' ? 'Admin' : 'Employee',
        nextFollowUpDate: lead.nextFollowUpDate || null
      });

      await lead.save();

      const updatedLead = await Lead.findById(lead._id)
        .populate('assignedTo', 'name employeeId department designation email profilePhoto')
        .lean();

      return res.json({
        success: true,
        pendingApproval: false,
        message: `Lead forwarded to ${targetEmp.name}${cleanLang ? ` (${cleanLang})` : ''}`,
        lead: updatedLead
      });
    }

    // Regular employee -> requires Admin / Manager approval before transferring lead
    if (lead.pendingForward?.status === 'Pending') {
      return res.status(400).json({
        message: `A forward request to ${lead.pendingForward.targetEmployeeName} is already pending approval.`
      });
    }

    lead.pendingForward = {
      status: 'Pending',
      targetEmployee: targetEmp._id,
      targetEmployeeName: targetEmp.name,
      targetEmployeeId: targetEmp.employeeId,
      requestedBy: req.user._id,
      requestedByName: req.user.name || req.user.employeeId,
      language: cleanLang,
      note: cleanNote,
      requestedAt: new Date(),
      reviewedByName: '',
      reviewedAt: null,
      rejectionReason: ''
    };

    const reqRemark = [
      `Requested forward to ${targetEmp.name} (${targetEmp.employeeId})`,
      cleanLang ? `Language: ${cleanLang}` : null,
      cleanNote ? `Note: ${cleanNote}` : null,
      'Pending Admin/Manager approval'
    ]
      .filter(Boolean)
      .join(' • ');

    if (!Array.isArray(lead.interactionHistory)) lead.interactionHistory = [];
    lead.interactionHistory.push({
      activityDate: new Date(),
      discussionRemarks: reqRemark,
      previousStatus: lead.status,
      newStatus: lead.status,
      performedBy: req.user.name || req.user.employeeId || 'Staff',
      performedById: req.user._id,
      performedByModel: 'Employee',
      nextFollowUpDate: lead.nextFollowUpDate || null
    });

    await lead.save();

    const updatedLead = await Lead.findById(lead._id)
      .populate('assignedTo', 'name employeeId department designation email profilePhoto')
      .lean();

    res.json({
      success: true,
      pendingApproval: true,
      message: `Forward request sent for Admin/Manager approval (${targetEmp.name})`,
      lead: updatedLead
    });
  } catch (error) {
    console.error('Forward Lead Error:', error);
    res.status(500).json({ message: 'Failed to forward lead: ' + error.message });
  }
};

// @desc    Get all pending lead forward requests (Admin / Deepak TSMG018)
// @route   GET /api/leads/forward-requests
// @access  Private (Admin or TSMG018)
export const getPendingForwardRequests = async (req, res) => {
  try {
    if (req.user.role !== 'admin' && req.user.employeeId !== 'TSMG018') {
      return res.status(403).json({ message: 'Access denied.' });
    }

    const requests = await Lead.find({ 'pendingForward.status': 'Pending' })
      .populate('assignedTo', 'name employeeId department')
      .sort({ 'pendingForward.requestedAt': -1 })
      .lean();

    res.json({ requests });
  } catch (error) {
    console.error('Get Pending Forward Requests Error:', error);
    res.status(500).json({ message: 'Failed to fetch forward requests.' });
  }
};

// @desc    Approve or Reject a pending lead forward request (Admin / Deepak TSMG018)
// @route   POST /api/leads/:id/forward/review
// @access  Private (Admin or TSMG018)
export const reviewForwardRequest = async (req, res) => {
  try {
    if (req.user.role !== 'admin' && req.user.employeeId !== 'TSMG018') {
      return res.status(403).json({ message: 'Only Admin or Marketing Lead Manager can approve forward requests.' });
    }

    const { action, rejectionReason = '' } = req.body;
    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ message: 'Invalid action. Must be "approve" or "reject".' });
    }

    const lead = await Lead.findById(req.params.id).populate('assignedTo', 'name employeeId');
    if (!lead) {
      return res.status(404).json({ message: 'Lead not found.' });
    }

    if (lead.pendingForward?.status !== 'Pending' || !lead.pendingForward?.targetEmployee) {
      return res.status(400).json({ message: 'No pending forward request found on this lead.' });
    }

    const reviewerName = req.user.name || req.user.employeeId || 'Admin';

    if (action === 'approve') {
      const targetEmp = await Employee.findById(lead.pendingForward.targetEmployee)
        .select('name employeeId status')
        .lean();
      if (!targetEmp || targetEmp.status !== 'Active') {
        return res.status(400).json({ message: 'Target employee is not active or no longer exists.' });
      }

      lead.forwardedFrom = lead.assignedTo?._id || lead.assignedTo || null;
      lead.forwardedFromName = lead.pendingForward.requestedByName || lead.assignedTo?.name || 'Team';
      lead.forwardedAt = new Date();
      if (lead.pendingForward.language) {
        lead.preferredLanguage = lead.pendingForward.language;
      }
      lead.forwardReason =
        lead.pendingForward.note ||
        (lead.pendingForward.language ? `Language: ${lead.pendingForward.language}` : 'Forwarded');
      lead.assignedTo = targetEmp._id;

      lead.pendingForward.status = 'Approved';
      lead.pendingForward.reviewedByName = reviewerName;
      lead.pendingForward.reviewedAt = new Date();

      if (!Array.isArray(lead.interactionHistory)) lead.interactionHistory = [];
      lead.interactionHistory.push({
        activityDate: new Date(),
        discussionRemarks: `Forward approved by ${reviewerName} → Assigned to ${targetEmp.name} (${targetEmp.employeeId})${lead.pendingForward.language ? ` • Language: ${lead.pendingForward.language}` : ''}`,
        previousStatus: lead.status,
        newStatus: lead.status,
        performedBy: reviewerName,
        performedById: req.user._id,
        performedByModel: req.user.role === 'admin' ? 'Admin' : 'Employee',
        nextFollowUpDate: lead.nextFollowUpDate || null
      });

      await lead.save();
      const updatedLead = await Lead.findById(lead._id)
        .populate('assignedTo', 'name employeeId department designation email profilePhoto')
        .lean();

      return res.json({
        success: true,
        message: `Approved: Lead transferred to ${targetEmp.name}`,
        lead: updatedLead
      });
    }

    // Reject flow
    const cleanReason = String(rejectionReason || '').trim();
    lead.pendingForward.status = 'Rejected';
    lead.pendingForward.reviewedByName = reviewerName;
    lead.pendingForward.reviewedAt = new Date();
    lead.pendingForward.rejectionReason = cleanReason;

    if (!Array.isArray(lead.interactionHistory)) lead.interactionHistory = [];
    lead.interactionHistory.push({
      activityDate: new Date(),
      discussionRemarks: `Forward request rejected by ${reviewerName}${cleanReason ? ` • Reason: ${cleanReason}` : ''}`,
      previousStatus: lead.status,
      newStatus: lead.status,
      performedBy: reviewerName,
      performedById: req.user._id,
      performedByModel: req.user.role === 'admin' ? 'Admin' : 'Employee',
      nextFollowUpDate: lead.nextFollowUpDate || null
    });

    await lead.save();
    const updatedLead = await Lead.findById(lead._id)
      .populate('assignedTo', 'name employeeId department designation email profilePhoto')
      .lean();

    res.json({
      success: true,
      message: `Forward request rejected`,
      lead: updatedLead
    });
  } catch (error) {
    console.error('Review Forward Request Error:', error);
    res.status(500).json({ message: 'Failed to review forward request: ' + error.message });
  }
};

// @desc    Bulk forward / shuffle selected leads to chosen marketing employees
// @route   POST /api/leads/bulk-forward
// @access  Private (Admin / Marketing Lead)
export const bulkForwardLeads = async (req, res) => {
  try {
    const { leadIds, employeeIds, shuffle = true } = req.body;

    if (!Array.isArray(leadIds) || leadIds.length === 0) {
      return res.status(400).json({ message: 'Please select at least one lead to forward.' });
    }
    if (!Array.isArray(employeeIds) || employeeIds.length === 0) {
      return res.status(400).json({ message: 'Please select at least one target employee.' });
    }

    const employees = await Employee.find({ _id: { $in: employeeIds } }).select('_id name employeeId');
    if (employees.length === 0) {
      return res.status(404).json({ message: 'No valid target employees found.' });
    }

    const orderedLeadIds = [...leadIds];
    if (shuffle) {
      for (let i = orderedLeadIds.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [orderedLeadIds[i], orderedLeadIds[j]] = [orderedLeadIds[j], orderedLeadIds[i]];
      }
    }

    const actorName = req.user?.name || req.employee?.name || 'Admin';
    const now = new Date();

    const bulkOps = orderedLeadIds.map((leadId, idx) => {
      const targetEmp = employees[idx % employees.length];
      return {
        updateOne: {
          filter: { _id: leadId },
          update: {
            $set: {
              assignedTo: targetEmp._id,
              pendingForward: { status: 'None' }
            },
            $push: {
              interactionHistory: {
                activityDate: now,
                performedBy: actorName,
                previousStatus: 'Assigned',
                newStatus: 'Forwarded',
                remarks: `Bulk forwarded to ${targetEmp.name} (${targetEmp.employeeId}) by ${actorName}`
              }
            }
          }
        }
      };
    });

    const result = await Lead.bulkWrite(bulkOps);

    res.json({
      success: true,
      message: `${orderedLeadIds.length} leads ${shuffle ? 'shuffled & ' : ''}forwarded across ${employees.length} employee(s).`,
      updatedCount: result.modifiedCount || orderedLeadIds.length
    });
  } catch (error) {
    console.error('Bulk Forward Leads Error:', error);
    res.status(500).json({ message: 'Failed to bulk forward leads: ' + error.message });
  }
};

// @desc    Get unique customer locations from leads DB for searchable dropdown
// @route   GET /api/leads/locations
// @access  Private (Marketing / Admin)
export const getLeadLocations = async (req, res) => {
  try {
    const agg = await Lead.aggregate([
      { $match: { customerLocation: { $exists: true, $nin: ['', null] } } },
      { $group: { _id: { $toLower: { $trim: { input: '$customerLocation' } } }, sample: { $first: '$customerLocation' }, count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
      { $limit: 500 }
    ]);

    const seen = new Set();
    const locations = [];
    for (const row of agg) {
      const clean = String(row.sample || '').trim().replace(/\s+/g, ' ');
      if (!clean || clean.length < 2) continue;
      const key = clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      locations.push(clean);
    }

    res.json({ locations });
  } catch (error) {
    console.error('Get Lead Locations Error:', error);
    res.status(500).json({ message: 'Failed to load locations' });
  }
};


