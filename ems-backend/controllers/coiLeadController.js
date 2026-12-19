import CoiLead, { normalizePhoneNumber } from '../models/CoiLead.js';
import Employee from '../models/Employee.js';

/**
 * Get all COI / Trainer leads with filters, search, and pagination
 */
export const getCoiLeads = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 15,
      search,
      status,
      company,
      trainerCategory,
      tretQualified,
      domain,
      leadType,
      assignedTo,
      followUpFilter,
      startDate,
      endDate,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;

    const query = {};

    // 1. Text Search (Trainer Name, Phone, Domain, Location, Remarks, Assigned Person)
    if (search && search.trim()) {
      const cleanSearch = search.trim();
      const digits = cleanSearch.replace(/\D/g, '');

      const searchConditions = [
        { trainerName: { $regex: cleanSearch, $options: 'i' } },
        { company: { $regex: cleanSearch, $options: 'i' } },
        { trainerCategory: { $regex: cleanSearch, $options: 'i' } },
        { tretQualified: { $regex: cleanSearch, $options: 'i' } },
        { panNumber: { $regex: cleanSearch, $options: 'i' } },
        { aadharNumber: { $regex: cleanSearch, $options: 'i' } },
        { email: { $regex: cleanSearch, $options: 'i' } },
        { location: { $regex: cleanSearch, $options: 'i' } },
        { assignedPersonName: { $regex: cleanSearch, $options: 'i' } },
        { remarks: { $regex: cleanSearch, $options: 'i' } }
      ];

      if (digits.length >= 3) {
        searchConditions.push(
          { phoneNumber: { $regex: digits, $options: 'i' } },
          { normalizedPhone: { $regex: digits, $options: 'i' } }
        );
      }

      query.$or = searchConditions;
    }

    // 2. Status Filter
    if (status && status !== 'all') {
      query.status = status;
    }

    // 2.1 Company Filter
    if (company && company !== 'all') {
      query.company = company;
    }

    // 2.2 Trainer Category Filter (New Trainer / Old Trainer)
    if (trainerCategory && trainerCategory !== 'all') {
      query.trainerCategory = trainerCategory;
    }

    // 2.3 TRET Qualification Filter
    if (tretQualified && tretQualified !== 'all') {
      query.tretQualified = tretQualified;
    }

    // 3. Domain Filter
    if (domain && domain !== 'all') {
      query.domain = { $regex: new RegExp(`^${domain.trim()}$`, 'i') };
    }

    // 4. Lead Type Filter
    if (leadType && leadType !== 'all') {
      query.leadType = leadType;
    }

    // 5. Assigned Person Filter
    if (assignedTo && assignedTo !== 'all') {
      query.assignedTo = assignedTo;
    }

    // 6. Date Range Filter
    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        query.createdAt.$gte = start;
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.createdAt.$lte = end;
      }
    }

    // 7. Follow-up Filter
    if (followUpFilter && followUpFilter !== 'all') {
      const now = new Date();
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

      if (followUpFilter === 'overdue') {
        query.nextFollowUpDate = { $lt: startOfToday, $ne: null };
        query.status = { $nin: ['Hired / Selected', 'Completed / Handled', 'Not Interested / Rejected'] };
      } else if (followUpFilter === 'today') {
        query.nextFollowUpDate = { $gte: startOfToday, $lte: endOfToday };
      } else if (followUpFilter === 'upcoming') {
        query.nextFollowUpDate = { $gt: endOfToday };
      }
    }

    const sort = { [sortBy]: sortOrder === 'asc' ? 1 : -1 };

    // Support exporting all records without pagination
    if (limit === 'all') {
      const leads = await CoiLead.find(query)
        .populate('assignedTo', 'name employeeId department email phone')
        .sort(sort)
        .lean();

      return res.json({
        leads,
        pagination: { total: leads.length, page: 1, pages: 1, limit: leads.length }
      });
    }

    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.max(1, parseInt(limit, 10));
    const skip = (pageNum - 1) * limitNum;

    const [leads, total] = await Promise.all([
      CoiLead.find(query)
        .populate('assignedTo', 'name employeeId department email phone')
        .sort(sort)
        .skip(skip)
        .limit(limitNum)
        .lean(),
      CoiLead.countDocuments(query)
    ]);

    return res.json({
      leads,
      pagination: {
        total,
        page: pageNum,
        pages: Math.ceil(total / limitNum) || 1,
        limit: limitNum
      }
    });
  } catch (error) {
    console.error('getCoiLeads error:', error);
    return res.status(500).json({ message: 'Server error retrieving COI trainer leads', error: error.message });
  }
};

/**
 * Get COI Leads KPI statistics
 */
export const getCoiLeadStats = async (req, res) => {
  try {
    const { assignedTo, company, trainerCategory, startDate, endDate } = req.query;
    const baseQuery = {};

    if (assignedTo && assignedTo !== 'all') {
      baseQuery.assignedTo = assignedTo;
    }

    if (company && company !== 'all') {
      baseQuery.company = company;
    }

    if (trainerCategory && trainerCategory !== 'all') {
      baseQuery.trainerCategory = trainerCategory;
    }

    if (startDate || endDate) {
      baseQuery.createdAt = {};
      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        baseQuery.createdAt.$gte = start;
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        baseQuery.createdAt.$lte = end;
      }
    }

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const [
      totalLeads,
      newInquiry,
      screening,
      interviewScheduled,
      demoSession,
      shortlisted,
      salaryNegotiation,
      hired,
      completed,
      onHold,
      rejected,
      overdueFollowUps,
      todayFollowUps,
      upcomingFollowUps
    ] = await Promise.all([
      CoiLead.countDocuments(baseQuery),
      CoiLead.countDocuments({ ...baseQuery, status: 'New Inquiry / Profile' }),
      CoiLead.countDocuments({ ...baseQuery, status: 'Screening / First Talk' }),
      CoiLead.countDocuments({ ...baseQuery, status: 'Interview Scheduled' }),
      CoiLead.countDocuments({ ...baseQuery, status: 'Demo Session' }),
      CoiLead.countDocuments({ ...baseQuery, status: 'Shortlisted' }),
      CoiLead.countDocuments({ ...baseQuery, status: 'Salary Negotiation' }),
      CoiLead.countDocuments({ ...baseQuery, status: 'Hired / Selected' }),
      CoiLead.countDocuments({ ...baseQuery, status: 'Completed / Handled' }),
      CoiLead.countDocuments({ ...baseQuery, status: 'On Hold' }),
      CoiLead.countDocuments({ ...baseQuery, status: 'Not Interested / Rejected' }),
      CoiLead.countDocuments({
        ...baseQuery,
        nextFollowUpDate: { $lt: startOfToday, $ne: null },
        status: { $nin: ['Hired / Selected', 'Completed / Handled', 'Not Interested / Rejected'] }
      }),
      CoiLead.countDocuments({
        ...baseQuery,
        nextFollowUpDate: { $gte: startOfToday, $lte: endOfToday }
      }),
      CoiLead.countDocuments({
        ...baseQuery,
        nextFollowUpDate: { $gt: endOfToday }
      })
    ]);

    const activeInPipeline = totalLeads - (hired + completed + rejected);
    const hiringSuccessRate = totalLeads > 0 ? Math.round((hired / totalLeads) * 100) : 0;

    return res.json({
      totalLeads,
      newInquiry,
      screening,
      interviewScheduled,
      demoSession,
      shortlisted,
      salaryNegotiation,
      hired,
      completed,
      onHold,
      rejected,
      activeInPipeline,
      hiringSuccessRate,
      overdueFollowUps,
      todayFollowUps,
      upcomingFollowUps
    });
  } catch (error) {
    console.error('getCoiLeadStats error:', error);
    return res.status(500).json({ message: 'Server error retrieving COI stats', error: error.message });
  }
};

/**
 * Get single COI Lead by ID with full interaction history
 */
export const getCoiLeadById = async (req, res) => {
  try {
    const lead = await CoiLead.findById(req.params.id)
      .populate('assignedTo', 'name employeeId department email phone designation')
      .lean();

    if (!lead) {
      return res.status(404).json({ message: 'Trainer lead not found' });
    }

    return res.json(lead);
  } catch (error) {
    console.error('getCoiLeadById error:', error);
    return res.status(500).json({ message: 'Server error retrieving trainer lead', error: error.message });
  }
};

/**
 * Create new COI / Trainer lead
 */
export const createCoiLead = async (req, res) => {
  try {
    const {
      trainerName,
      phoneNumber,
      email = '',
      location,
      company = 'The SM Groups',
      trainerCategory = 'New Trainer',
      tretQualified = 'Not Qualified',
      panNumber = '',
      domain = '',
      aadharNumber = '',
      leadType = 'Trainer Hiring',
      experienceYears,
      salaryAmount = 0,
      salaryType = 'Monthly',
      salaryRemarks = '',
      status = 'New Inquiry / Profile',
      assignedTo,
      assignedPersonName,
      assignedPersonStaffId,
      initialContactDate,
      nextFollowUpDate,
      remarks = ''
    } = req.body;

    if (!trainerName || !trainerName.trim()) {
      return res.status(400).json({ message: 'Trainer / Candidate name is required' });
    }

    if (!phoneNumber || !phoneNumber.trim()) {
      return res.status(400).json({ message: 'Phone number is required' });
    }

    // Determine assigned person details
    let effectiveAssignedId = assignedTo || null;
    let effectiveAssignedName = assignedPersonName || '';
    let effectiveAssignedStaffId = assignedPersonStaffId || '';

    if (effectiveAssignedId && (!effectiveAssignedName || !effectiveAssignedStaffId)) {
      const emp = await Employee.findById(effectiveAssignedId).select('name employeeId').lean();
      if (emp) {
        effectiveAssignedName = emp.name;
        effectiveAssignedStaffId = emp.employeeId;
      }
    } else if (!effectiveAssignedId && req.user) {
      // Default assigned person to current creator if they are an employee
      if (req.user.role !== 'admin' && req.user._id) {
        effectiveAssignedId = req.user._id;
        effectiveAssignedName = req.user.name;
        effectiveAssignedStaffId = req.user.employeeId || '';
      }
    }

    const contactTimestamp = initialContactDate ? new Date(initialContactDate) : new Date();

    // Create initial interaction log
    const initialInteraction = {
      activityDate: contactTimestamp,
      performedBy: req.user?.name || effectiveAssignedName || 'COI Team',
      performedById: req.user?._id || null,
      performedByModel: req.user?.role === 'admin' ? 'Admin' : 'Employee',
      previousStatus: '',
      newStatus: status,
      salaryDiscussed: salaryAmount ? `₹${Number(salaryAmount).toLocaleString('en-IN')} (${salaryType})` : '',
      discussionRemarks: remarks.trim()
        ? `First conversation logged: ${remarks.trim()}`
        : `Initial profile registered and first contact logged by ${req.user?.name || 'COI Team'}.`,
      nextFollowUpDate: nextFollowUpDate ? new Date(nextFollowUpDate) : null
    };

    const newLead = new CoiLead({
      trainerName: trainerName.trim(),
      phoneNumber: phoneNumber.trim(),
      email: email ? email.trim() : '',
      location: location ? location.trim() : '',
      company: company ? company.trim() : 'The SM Groups',
      trainerCategory: trainerCategory ? trainerCategory.trim() : 'New Trainer',
      tretQualified: tretQualified ? tretQualified.trim() : 'Not Qualified',
      panNumber: panNumber ? panNumber.trim().toUpperCase() : '',
      domain: domain ? domain.trim() : '',
      aadharNumber: aadharNumber ? aadharNumber.trim() : '',
      leadType,
      experienceYears: experienceYears ? experienceYears.trim() : '',
      salaryAmount: Number(salaryAmount) || 0,
      salaryType,
      salaryRemarks: salaryRemarks ? salaryRemarks.trim() : '',
      status,
      assignedTo: effectiveAssignedId,
      assignedPersonName: effectiveAssignedName,
      assignedPersonStaffId: effectiveAssignedStaffId,
      initialContactDate: contactTimestamp,
      nextFollowUpDate: nextFollowUpDate ? new Date(nextFollowUpDate) : null,
      remarks: remarks ? remarks.trim() : '',
      interactionHistory: [initialInteraction],
      createdBy: req.user?._id || null,
      createdByModel: req.user?.role === 'admin' ? 'Admin' : 'Employee',
      createdByName: req.user?.name || 'COI Team'
    });

    await newLead.save();

    const populated = await CoiLead.findById(newLead._id)
      .populate('assignedTo', 'name employeeId department email phone')
      .lean();

    return res.status(201).json({
      message: 'Trainer lead created successfully',
      lead: populated
    });
  } catch (error) {
    console.error('createCoiLead error:', error);
    return res.status(500).json({ message: 'Server error creating trainer lead', error: error.message });
  }
};

/**
 * Update existing COI / Trainer lead
 */
export const updateCoiLead = async (req, res) => {
  try {
    const lead = await CoiLead.findById(req.params.id);
    if (!lead) {
      return res.status(404).json({ message: 'Trainer lead not found' });
    }

    const {
      trainerName,
      phoneNumber,
      email,
      location,
      company,
      trainerCategory,
      tretQualified,
      panNumber,
      domain,
      aadharNumber,
      leadType,
      experienceYears,
      salaryAmount,
      salaryType,
      salaryRemarks,
      status,
      assignedTo,
      assignedPersonName,
      assignedPersonStaffId,
      initialContactDate,
      nextFollowUpDate,
      remarks
    } = req.body;

    if (trainerName !== undefined) lead.trainerName = trainerName.trim();
    if (phoneNumber !== undefined) lead.phoneNumber = phoneNumber.trim();
    if (email !== undefined) lead.email = email.trim();
    if (location !== undefined) lead.location = location.trim();
    if (company !== undefined) lead.company = company.trim();
    if (trainerCategory !== undefined) lead.trainerCategory = trainerCategory.trim();
    if (tretQualified !== undefined) lead.tretQualified = tretQualified.trim();
    if (panNumber !== undefined) lead.panNumber = panNumber.trim().toUpperCase();
    if (domain !== undefined) lead.domain = domain.trim();
    if (aadharNumber !== undefined) lead.aadharNumber = aadharNumber.trim();
    if (leadType !== undefined) lead.leadType = leadType;
    if (experienceYears !== undefined) lead.experienceYears = experienceYears.trim();
    if (salaryAmount !== undefined) lead.salaryAmount = Number(salaryAmount) || 0;
    if (salaryType !== undefined) lead.salaryType = salaryType;
    if (salaryRemarks !== undefined) lead.salaryRemarks = salaryRemarks.trim();
    if (status !== undefined) lead.status = status;
    if (initialContactDate !== undefined) lead.initialContactDate = initialContactDate ? new Date(initialContactDate) : lead.initialContactDate;
    if (nextFollowUpDate !== undefined) lead.nextFollowUpDate = nextFollowUpDate ? new Date(nextFollowUpDate) : null;
    if (remarks !== undefined) lead.remarks = remarks.trim();

    if (assignedTo !== undefined) {
      lead.assignedTo = assignedTo || null;
      if (assignedTo) {
        const emp = await Employee.findById(assignedTo).select('name employeeId').lean();
        if (emp) {
          lead.assignedPersonName = emp.name;
          lead.assignedPersonStaffId = emp.employeeId;
        }
      } else {
        lead.assignedPersonName = assignedPersonName || '';
        lead.assignedPersonStaffId = assignedPersonStaffId || '';
      }
    }

    await lead.save();

    const updated = await CoiLead.findById(lead._id)
      .populate('assignedTo', 'name employeeId department email phone')
      .lean();

    return res.json({
      message: 'Trainer lead updated successfully',
      lead: updated
    });
  } catch (error) {
    console.error('updateCoiLead error:', error);
    return res.status(500).json({ message: 'Server error updating trainer lead', error: error.message });
  }
};

/**
 * Add a follow-up conversation / discussion interaction to a trainer lead
 */
export const addCoiInteraction = async (req, res) => {
  try {
    const lead = await CoiLead.findById(req.params.id);
    if (!lead) {
      return res.status(404).json({ message: 'Trainer lead not found' });
    }

    const {
      discussionRemarks,
      newStatus,
      salaryDiscussed,
      nextFollowUpDate,
      assignedTo
    } = req.body;

    if (!discussionRemarks || !discussionRemarks.trim()) {
      return res.status(400).json({ message: 'Discussion remarks are required' });
    }

    const previousStatus = lead.status;
    const finalNewStatus = newStatus || previousStatus;

    const interaction = {
      activityDate: new Date(),
      performedBy: req.user?.name || 'COI Representative',
      performedById: req.user?._id || null,
      performedByModel: req.user?.role === 'admin' ? 'Admin' : 'Employee',
      previousStatus,
      newStatus: finalNewStatus,
      salaryDiscussed: salaryDiscussed ? String(salaryDiscussed).trim() : '',
      discussionRemarks: discussionRemarks.trim(),
      nextFollowUpDate: nextFollowUpDate ? new Date(nextFollowUpDate) : null
    };

    lead.interactionHistory.push(interaction);
    lead.status = finalNewStatus;
    lead.remarks = discussionRemarks.trim();

    if (nextFollowUpDate !== undefined) {
      lead.nextFollowUpDate = nextFollowUpDate ? new Date(nextFollowUpDate) : null;
    }

    if (salaryDiscussed && salaryDiscussed.trim()) {
      lead.salaryRemarks = salaryDiscussed.trim();
    }

    if (assignedTo && assignedTo !== String(lead.assignedTo)) {
      lead.assignedTo = assignedTo;
      const emp = await Employee.findById(assignedTo).select('name employeeId').lean();
      if (emp) {
        lead.assignedPersonName = emp.name;
        lead.assignedPersonStaffId = emp.employeeId;
      }
    }

    await lead.save();

    const updated = await CoiLead.findById(lead._id)
      .populate('assignedTo', 'name employeeId department email phone')
      .lean();

    return res.json({
      message: 'Discussion and follow-up recorded successfully',
      lead: updated
    });
  } catch (error) {
    console.error('addCoiInteraction error:', error);
    return res.status(500).json({ message: 'Server error saving discussion follow-up', error: error.message });
  }
};

/**
 * Delete a COI trainer lead
 */
export const deleteCoiLead = async (req, res) => {
  try {
    const lead = await CoiLead.findByIdAndDelete(req.params.id);
    if (!lead) {
      return res.status(404).json({ message: 'Trainer lead not found' });
    }
    return res.json({ message: 'Trainer lead deleted successfully' });
  } catch (error) {
    console.error('deleteCoiLead error:', error);
    return res.status(500).json({ message: 'Server error deleting trainer lead', error: error.message });
  }
};

/**
 * Get COI & general employees list for Assigned Person dropdown
 */
export const getCoiEmployees = async (req, res) => {
  try {
    const employees = await Employee.find({ status: { $ne: 'Inactive' } })
      .select('name employeeId department designation email phone')
      .sort({ name: 1 })
      .lean();

    return res.json(employees || []);
  } catch (error) {
    console.error('getCoiEmployees error:', error);
    return res.status(500).json({ message: 'Server error loading employees', error: error.message });
  }
};
