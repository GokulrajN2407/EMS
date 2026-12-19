import Complaint from '../models/Complaint.js';
import Employee from '../models/Employee.js';
import ActivityLog from '../models/ActivityLog.js';

// Helper to generate a clean ticket ID
const generateTicketId = () => {
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  const yearSuffix = new Date().getFullYear();
  return `CMP-${yearSuffix}-${randomSuffix}`;
};

// @desc    Get logged in employee's submitted complaints
// @route   GET /api/complaints/my
// @access  Private/Employee
export const getMyComplaints = async (req, res) => {
  try {
    const complaints = await Complaint.find({ employee: req.user._id })
      .sort({ createdAt: -1 })
      .lean();

    const summary = {
      total: complaints.length,
      openCount: complaints.filter(c => c.status === 'Open').length,
      investigatingCount: complaints.filter(c => c.status === 'Under Investigation').length,
      resolvedCount: complaints.filter(c => c.status === 'Resolved').length,
      closedCount: complaints.filter(c => c.status === 'Closed').length,
    };

    res.json({ complaints, summary });
  } catch (error) {
    console.error('Get My Complaints Error:', error);
    res.status(500).json({ message: 'Server error retrieving complaints.' });
  }
};

// @desc    Submit a new complaint / grievance
// @route   POST /api/complaints
// @access  Private/Employee
export const createComplaint = async (req, res) => {
  try {
    const { 
      title, 
      category, 
      priority, 
      description, 
      isAnonymous, 
      attachmentUrl 
    } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ message: 'Complaint subject / title is required.' });
    }

    if (!description || !description.trim()) {
      return res.status(400).json({ message: 'Detailed description is required.' });
    }

    const ticketId = generateTicketId();

    const complaint = await Complaint.create({
      ticketId,
      employee: req.user._id,
      title: title.trim(),
      category: category || 'Workplace Environment',
      priority: priority || 'Medium',
      description: description.trim(),
      isAnonymous: Boolean(isAnonymous),
      attachmentUrl: attachmentUrl || '',
      status: 'Open',
      statusHistory: [
        {
          status: 'Open',
          note: 'Complaint registered into grievance handling system.',
          updatedBy: isAnonymous ? 'Employee (Anonymous)' : req.user.name,
          updatedAt: new Date()
        }
      ]
    });

    // Log Activity
    try {
      await ActivityLog.create({
        action: 'SUBMIT_COMPLAINT',
        performedBy: isAnonymous ? 'Employee (Confidential Anonymous)' : `Employee: ${req.user.name} (${req.user.employeeId})`,
        employeeId: isAnonymous ? null : req.user._id,
        description: `Grievance ticket ${ticketId} lodged under [${category || 'Workplace Environment'}]. Priority: ${priority || 'Medium'}.`
      });
    } catch (logErr) {
      console.error('Activity Log Error:', logErr);
    }

    res.status(201).json({ message: `Complaint submitted successfully. Ticket #${ticketId}`, complaint });
  } catch (error) {
    console.error('Create Complaint Error:', error);
    res.status(500).json({ message: 'Failed to submit complaint.' });
  }
};

// @desc    Get all complaints (Admin)
// @route   GET /api/complaints
// @access  Private/Admin
export const getAllComplaints = async (req, res) => {
  try {
    const { status, category, priority } = req.query;
    const filter = {};

    if (status && status !== 'All') {
      filter.status = status;
    }
    if (category && category !== 'All') {
      filter.category = category;
    }
    if (priority && priority !== 'All') {
      filter.priority = priority;
    }

    const complaints = await Complaint.find(filter)
      .sort({ createdAt: -1 })
      .populate('employee', 'name employeeId department designation email phone profilePhoto')
      .populate('resolvedBy', 'name email')
      .lean();

    const summary = {
      total: complaints.length,
      openCount: complaints.filter(c => c.status === 'Open').length,
      investigatingCount: complaints.filter(c => c.status === 'Under Investigation').length,
      resolvedCount: complaints.filter(c => c.status === 'Resolved').length,
      closedCount: complaints.filter(c => c.status === 'Closed').length,
      urgentCount: complaints.filter(c => c.priority === 'Urgent' && c.status !== 'Resolved' && c.status !== 'Closed').length,
    };

    res.json({ complaints, summary });
  } catch (error) {
    console.error('Get All Complaints Error:', error);
    res.status(500).json({ message: 'Server error fetching grievances.' });
  }
};

// @desc    Update complaint status & admin response
// @route   PUT /api/complaints/:id/status
// @access  Private/Admin
export const updateComplaintStatus = async (req, res) => {
  try {
    let { status, adminResponse, progressNote } = req.body;

    // Normalize status to handle variations robustly
    if (typeof status === 'string') {
      const s = status.trim().toLowerCase();
      if (s === 'open') status = 'Open';
      else if (s === 'under investigation' || s === 'under_investigation' || s === 'investigation') status = 'Under Investigation';
      else if (s === 'resolved' || s === 'resolve') status = 'Resolved';
      else if (s === 'closed' || s === 'close') status = 'Closed';
    }

    if (!['Open', 'Under Investigation', 'Resolved', 'Closed'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status provided.' });
    }

    const complaint = await Complaint.findById(req.params.id).populate('employee', 'name employeeId');

    if (!complaint) {
      return res.status(404).json({ message: 'Complaint record not found.' });
    }

    complaint.status = status;
    if (adminResponse !== undefined) {
      complaint.adminResponse = adminResponse.trim();
    }

    if (status === 'Resolved' || status === 'Closed') {
      complaint.resolvedBy = req.user._id;
      complaint.resolvedAt = new Date();
    }

    complaint.statusHistory.push({
      status,
      note: progressNote ? progressNote.trim() : `Status marked as ${status}`,
      updatedBy: `Admin: ${req.user.name}`,
      updatedAt: new Date()
    });

    await complaint.save();

    // Log Activity asynchronously (non-blocking for high speed)
    ActivityLog.create({
      action: `COMPLAINT_${status.toUpperCase().replace(/\s+/g, '_')}`,
      performedBy: `Admin: ${req.user.name}`,
      employeeId: complaint.isAnonymous ? null : complaint.employee?._id,
      description: `Ticket #${complaint.ticketId} updated to ${status}.${adminResponse ? ` Response added.` : ''}`
    }).catch(logErr => console.error('Activity Log Error:', logErr));

    return res.json({ message: `Complaint status updated to ${status}!`, complaint });
  } catch (error) {
    console.error('Update Complaint Status Error:', error);
    return res.status(500).json({ message: 'Failed to update complaint.' });
  }
};
