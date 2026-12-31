import SupportRequest from '../models/SupportRequest.js';
import Department from '../models/Department.js';

const DEFAULT_DEPT_HEADS = {
  it: 'Sankarganesh Rathinavel',
  'software development': 'Sankarganesh Rathinavel',
  'market and account': 'P.GANGA',
  'sales and marketing': 'P.GANGA',
  coi: 'Gokulnath R D & S Raja',
  'coi (center of information)': 'Gokulnath R D & S Raja'
};

const SUPPORT_TEAM_HEAD = 'Sankarganesh Rathinavel';

const normalize = (val = '') => String(val).trim().toLowerCase();

// Co-heads who share full Team Head approval/assignment rights for a department
const CO_HEADS_BY_DEPT = {
  coi: ['s raja', 'gokulnath r d'],
  'coi (center of information)': ['s raja', 'gokulnath r d']
};

const isHeadOrCoHead = (userName, headName, deptName) => {
  const u = normalize(userName);
  if (!u) return false;
  if (headName && u === normalize(headName)) return true;
  const coList = CO_HEADS_BY_DEPT[normalize(deptName)] || [];
  return coList.includes(u);
};

const getCoHeadDepts = (userName) => {
  const u = normalize(userName);
  if (!u) return [];
  return Object.entries(CO_HEADS_BY_DEPT)
    .filter(([, names]) => names.includes(u))
    .map(([dept]) => dept);
};

const resolveDepartmentMeta = async (departmentName) => {
  const key = normalize(departmentName);
  const dept = departmentName
    ? await Department.findOne({
        name: new RegExp(`^${departmentName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i')
      }).lean()
    : null;
  const head = dept?.head || DEFAULT_DEPT_HEADS[key] || '';
  const teamLeader = dept?.teamLeader || '';
  return { head, teamLeader };
};

const buildRequestNumber = async () => {
  const now = new Date();
  const prefix = `SUP-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}-`;
  const latest = await SupportRequest.findOne({ requestNumber: new RegExp(`^${prefix}`) })
    .sort({ createdAt: -1 })
    .select('requestNumber')
    .lean();

  let seq = 1;
  if (latest?.requestNumber) {
    const parts = latest.requestNumber.split('-');
    const lastNum = parseInt(parts[parts.length - 1], 10);
    if (!Number.isNaN(lastNum)) seq = lastNum + 1;
  }
  return `${prefix}${String(seq).padStart(4, '0')}`;
};

export const createSupportRequest = async (req, res) => {
  try {
    const { title, description, referenceData, priority, department } = req.body;

    if (!title || !description || !department) {
      return res.status(400).json({
        success: false,
        message: 'Title, description, and department are required'
      });
    }

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'At least one supporting document (Image, PDF, Excel, or Word) is required'
      });
    }

    const requesterDepartment = req.user.department || department;
    const requesterMeta = await resolveDepartmentMeta(requesterDepartment);
    const targetMeta = await resolveDepartmentMeta(department);
    const requestNumber = await buildRequestNumber();

    const attachments = (req.files || []).map((file) => ({
      filename: file.filename,
      originalName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
      url: `/uploads/support/${file.filename}`
    }));

    const supportRequest = await SupportRequest.create({
      requestNumber,
      title,
      description,
      referenceData: referenceData || '',
      priority: priority || 'medium',
      department,
      requesterDepartment,
      departmentHeadName: requesterMeta.head || targetMeta.head,
      supportTeamHeadName: targetMeta.head || SUPPORT_TEAM_HEAD,
      targetTeamLeaderName: '',
      assignedMemberName: '',
      attachments,
      status: 'pending_dept_head',
      requestedBy: req.user._id,
      requestedByName: req.user.name || req.user.email || ''
    });

    res.status(201).json({ success: true, data: supportRequest });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getSupportRequests = async (req, res) => {
  try {
    const userDept = normalize(req.user.department);
    const isAdmin = req.user.role === 'admin' || req.user.role === 'superadmin';

    let filter = {};
    if (!isAdmin) {
      const orConditions = [{ requestedBy: req.user._id }];

      if (req.user.name) {
        const nameRegex = new RegExp(`^${req.user.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
        orConditions.push({ departmentHeadName: nameRegex });
        orConditions.push({
          supportTeamHeadName: nameRegex,
          status: {
            $in: [
              'pending_support_head',
              'approved_for_member',
              'in_progress',
              'pending_requester_verify',
              'pending_admin_approval',
              'resolved'
            ]
          }
        });
        orConditions.push({
          targetTeamLeaderName: nameRegex,
          status: {
            $in: [
              'approved_for_member',
              'in_progress',
              'pending_requester_verify',
              'pending_admin_approval',
              'resolved'
            ]
          }
        });

        const coDepts = getCoHeadDepts(req.user.name);
        if (coDepts.length > 0) {
          const coDeptRegexes = coDepts.map(
            (d) => new RegExp(`^${d.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i')
          );
          orConditions.push({ requesterDepartment: { $in: coDeptRegexes } });
          orConditions.push({
            department: { $in: coDeptRegexes },
            status: {
              $in: [
                'pending_support_head',
                'approved_for_member',
                'in_progress',
                'pending_requester_verify',
                'pending_admin_approval',
                'resolved'
              ]
            }
          });
        }
      }

      if (userDept) {
        const userDeptRegex = new RegExp(`^${req.user.department.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
        // Show all requests raised by anyone in the same team (at every status)
        orConditions.push({ requesterDepartment: userDeptRegex });
        // Also show requests targeting this team once approved for members
        orConditions.push({
          department: userDeptRegex,
          status: {
            $in: [
              'approved_for_member',
              'in_progress',
              'pending_requester_verify',
              'pending_admin_approval',
              'resolved'
            ]
          }
        });
      }
      orConditions.push({ assignedMember: req.user._id });

      filter = { $or: orConditions };
    }

    if (req.query.status) filter.status = req.query.status;
    if (req.query.department) filter.department = req.query.department;

    const requests = await SupportRequest.find(filter).sort({ createdAt: -1 }).lean();
    res.json({ success: true, count: requests.length, data: requests });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const deptHeadAction = async (req, res) => {
  try {
    const { action, remarks } = req.body;
    const doc = await SupportRequest.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Support request not found' });
    }
    if (doc.status !== 'pending_dept_head') {
      return res.status(400).json({
        success: false,
        message: `Cannot perform department head action in status '${doc.status}'`
      });
    }

    const isAdmin = req.user.role === 'admin' || req.user.role === 'superadmin';
    const isDeptHead = isHeadOrCoHead(req.user.name, doc.departmentHeadName, doc.requesterDepartment);
    if (!isAdmin && !isDeptHead) {
      return res.status(403).json({
        success: false,
        message: `Only ${doc.departmentHeadName || 'the Department Head'} or an admin can approve/reject at this stage`
      });
    }

    if (action === 'approve') {
      const sameHead =
        doc.departmentHeadName &&
        doc.supportTeamHeadName &&
        normalize(doc.departmentHeadName) === normalize(doc.supportTeamHeadName);
      doc.status = sameHead ? 'approved_for_member' : 'pending_support_head';
      if (req.body.assignedMember) doc.assignedMember = req.body.assignedMember;
      if (req.body.assignedMemberName) {
        doc.assignedMemberName = req.body.assignedMemberName;
        doc.targetTeamLeaderName = req.body.assignedMemberName;
      }
      doc.approvalHistory.push({
        stage: 'department_head',
        action: 'approved',
        byName: req.user.name || req.user.email,
        byId: req.user._id,
        remarks: remarks || ''
      });
    } else if (action === 'reject') {
      doc.status = 'rejected';
      doc.rejectionReason = remarks || 'Rejected by Department Head';
      doc.approvalHistory.push({
        stage: 'department_head',
        action: 'rejected',
        byName: req.user.name || req.user.email,
        byId: req.user._id,
        remarks: remarks || ''
      });
    } else {
      return res.status(400).json({ success: false, message: "Invalid action. Use 'approve' or 'reject'" });
    }

    await doc.save();
    res.json({ success: true, data: doc });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const supportHeadAction = async (req, res) => {
  try {
    const { action, remarks, assignedMember, assignedMemberName } = req.body;
    const doc = await SupportRequest.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Support request not found' });
    }
    if (doc.status !== 'pending_support_head') {
      return res.status(400).json({
        success: false,
        message: `Cannot perform support head action in status '${doc.status}'`
      });
    }

    const isAdmin = req.user.role === 'admin' || req.user.role === 'superadmin';
    const isSupportHead = isHeadOrCoHead(req.user.name, doc.supportTeamHeadName, doc.department);
    if (!isAdmin && !isSupportHead) {
      return res.status(403).json({
        success: false,
        message: `Only ${doc.supportTeamHeadName} or an admin can approve/reject at this stage`
      });
    }

    if (action === 'approve') {
      doc.status = 'approved_for_member';
      if (assignedMember) doc.assignedMember = assignedMember;
      if (assignedMemberName) {
        doc.assignedMemberName = assignedMemberName;
        doc.targetTeamLeaderName = assignedMemberName;
      }
      doc.approvalHistory.push({
        stage: 'support_head',
        action: 'approved',
        byName: req.user.name || req.user.email,
        byId: req.user._id,
        remarks: remarks || ''
      });
    } else if (action === 'reject') {
      doc.status = 'rejected';
      doc.rejectionReason = remarks || 'Rejected by Support Team Head';
      doc.approvalHistory.push({
        stage: 'support_head',
        action: 'rejected',
        byName: req.user.name || req.user.email,
        byId: req.user._id,
        remarks: remarks || ''
      });
    } else {
      return res.status(400).json({ success: false, message: "Invalid action. Use 'approve' or 'reject'" });
    }

    await doc.save();
    res.json({ success: true, data: doc });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const memberUpdateStatus = async (req, res) => {
  try {
    const { status, remarks } = req.body;
    const doc = await SupportRequest.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Support request not found' });
    }
    if (!['approved_for_member', 'in_progress'].includes(doc.status)) {
      return res.status(400).json({
        success: false,
        message: `Request must be approved by Support Team Head before member action (current: '${doc.status}')`
      });
    }
    if (!['in_progress', 'resolved'].includes(status)) {
      return res.status(400).json({ success: false, message: "Status must be 'in_progress' or 'resolved'" });
    }
    if (status === 'resolved' && (!doc.proofAttachments || doc.proofAttachments.length === 0)) {
      return res.status(400).json({ success: false, message: 'At least one proof document must be uploaded before resolving' });
    }

    doc.status = status;
    doc.approvalHistory.push({
      stage: 'member_action',
      action: status === 'resolved' ? 'resolved' : 'assigned',
      byName: req.user.name || req.user.email,
      byId: req.user._id,
      remarks: remarks || (status === 'in_progress' ? 'Started work' : '')
    });

    await doc.save();
    res.json({ success: true, data: doc });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const uploadSupportProof = async (req, res) => {
  try {
    const doc = await SupportRequest.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Support request not found' });
    }
    if (!['approved_for_member', 'in_progress'].includes(doc.status)) {
      return res.status(400).json({ success: false, message: `Cannot upload proof in status '${doc.status}'` });
    }
    const rawLink = String(req.body?.proofDriveLink || '').trim();
    const hasFiles = Array.isArray(req.files) && req.files.length > 0;

    if (rawLink && !/^https?:\/\//i.test(rawLink)) {
      return res.status(400).json({ success: false, message: 'Drive link must start with https:// or http://' });
    }
    if (!hasFiles && !rawLink) {
      return res.status(400).json({ success: false, message: 'Please upload at least one proof document or attach a Drive link' });
    }

    const uploaded = hasFiles
      ? req.files.map((file) => ({
          filename: file.filename,
          originalName: file.originalname,
          mimeType: file.mimetype,
          size: file.size,
          url: `/uploads/support/${file.filename}`
        }))
      : [];

    if (uploaded.length > 0) {
      doc.proofAttachments = [...(doc.proofAttachments || []), ...uploaded];
    }
    if (rawLink) {
      doc.proofDriveLink = rawLink;
    }
    doc.proofRemark = '';
    doc.status = 'pending_requester_verify';
    const parts = [];
    if (uploaded.length > 0) parts.push(`${uploaded.length} proof document(s)`);
    if (rawLink) parts.push('Drive link');
    doc.approvalHistory.push({
      stage: 'member_action',
      action: 'resolved',
      byName: req.user.name || req.user.email,
      byId: req.user._id,
      remarks: `Submitted ${parts.join(' + ')}`
    });

    await doc.save();
    res.json({ success: true, data: doc });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const requesterVerifyAction = async (req, res) => {
  try {
    const { action, remark } = req.body;
    const doc = await SupportRequest.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Support request not found' });
    }
    if (doc.status !== 'pending_requester_verify') {
      return res.status(400).json({ success: false, message: `Cannot verify in status '${doc.status}'` });
    }

    const isAdmin = req.user.role === 'admin' || req.user.role === 'superadmin';
    const isRequester = String(doc.requestedBy) === String(req.user._id);
    const isRequesterHead = isHeadOrCoHead(req.user.name, doc.departmentHeadName, doc.requesterDepartment);
    if (!isAdmin && !isRequester && !isRequesterHead) {
      return res.status(403).json({
        success: false,
        message: 'Only the requesting team or their Team Head can verify and accept this proof'
      });
    }

    if (action === 'approve') {
      doc.status = 'resolved';
      doc.proofRemark = '';
      doc.approvalHistory.push({
        stage: 'department_head',
        action: 'approved',
        byName: req.user.name || req.user.email,
        byId: req.user._id,
        remarks: 'Proof verified & accepted (Final Approval) by requesting team'
      });
    } else if (action === 'remark') {
      const text = String(remark || '').trim();
      if (!text) {
        return res.status(400).json({ success: false, message: 'Remark message is required' });
      }
      doc.status = 'in_progress';
      doc.proofRemark = text;
      doc.approvalHistory.push({
        stage: 'department_head',
        action: 'rejected',
        byName: req.user.name || req.user.email,
        byId: req.user._id,
        remarks: `Remark: ${text}`
      });
    } else {
      return res.status(400).json({ success: false, message: "Invalid action. Use 'approve' or 'remark'" });
    }

    await doc.save();
    res.json({ success: true, data: doc });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const adminApproveSupport = async (req, res) => {
  try {
    const doc = await SupportRequest.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Support request not found' });
    }
    const isAdmin = req.user.role === 'admin' || req.user.role === 'superadmin';
    if (!isAdmin) {
      return res.status(403).json({ success: false, message: 'Admin privileges required for final approval' });
    }
    doc.status = 'resolved';
    doc.approvalHistory.push({
      stage: 'support_head',
      action: 'approved',
      byName: req.user.name || req.user.email,
      byId: req.user._id,
      remarks: 'Final Admin approval completed'
    });
    await doc.save();
    res.json({ success: true, data: doc });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const addDataRemark = async (req, res) => {
  try {
    const remark = String(req.body?.remark || '').trim();
    if (!remark) {
      return res.status(400).json({ success: false, message: 'Please mention what data is missing in the remark' });
    }

    const doc = await SupportRequest.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Support request not found' });
    }
    if (['resolved', 'rejected'].includes(doc.status)) {
      return res.status(400).json({ success: false, message: `Cannot add remark in status '${doc.status}'` });
    }

    const isAdmin = req.user.role === 'admin' || req.user.role === 'superadmin';
    const userName = normalize(req.user.name);
    const userDept = normalize(req.user.department);
    const isTargetDept = Boolean(userDept && userDept === normalize(doc.department));
    const isTargetHead = Boolean(userName && userName === normalize(doc.supportTeamHeadName));
    const isTargetLeader = Boolean(userName && userName === normalize(doc.targetTeamLeaderName));
    const isAssigned = Boolean(
      (doc.assignedMember && String(doc.assignedMember) === String(req.user._id)) ||
      (userName && userName === normalize(doc.assignedMemberName))
    );

    if (!isAdmin && !isTargetDept && !isTargetHead && !isTargetLeader && !isAssigned) {
      return res.status(403).json({
        success: false,
        message: 'Only the target team or Admin can raise a missing data remark'
      });
    }

    doc.dataRemark = remark;
    doc.dataRemarkBy = req.user.name || req.user.email || 'Team Member';
    doc.dataRemarkAt = new Date();
    doc.dataRemarkPending = true;
    doc.dataRemarkResponse = '';
    doc.dataRemarkResolvedAt = null;
    doc.approvalHistory.push({
      stage: 'member_action',
      action: 'rejected',
      byName: req.user.name || req.user.email,
      byId: req.user._id,
      remarks: `Missing Data Remark: ${remark}`
    });

    await doc.save();
    res.json({ success: true, data: doc });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const resolveDataRemark = async (req, res) => {
  try {
    const responseText = String(req.body?.response || '').trim();
    const hasFiles = Array.isArray(req.files) && req.files.length > 0;
    if (!responseText && !hasFiles) {
      return res.status(400).json({
        success: false,
        message: 'Please provide the missing data or attach the required document(s)'
      });
    }

    const doc = await SupportRequest.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Support request not found' });
    }

    const isAdmin = req.user.role === 'admin' || req.user.role === 'superadmin';
    const isRequester = String(doc.requestedBy) === String(req.user._id);
    const isRequesterHead = isHeadOrCoHead(req.user.name, doc.departmentHeadName, doc.requesterDepartment);
    if (!isAdmin && !isRequester && !isRequesterHead) {
      return res.status(403).json({
        success: false,
        message: 'Only the requester or their Team Head can submit the missing data'
      });
    }

    const uploaded = hasFiles
      ? req.files.map((file) => ({
          filename: file.filename,
          originalName: file.originalname,
          mimeType: file.mimetype,
          size: file.size,
          url: `/uploads/support/${file.filename}`
        }))
      : [];

    if (uploaded.length > 0) {
      doc.attachments = [...(doc.attachments || []), ...uploaded];
    }

    if (responseText) {
      const updateNote = `[Missing Data Provided]: ${responseText}`;
      doc.referenceData = doc.referenceData ? `${doc.referenceData}\n${updateNote}` : updateNote;
    }

    doc.dataRemarkPending = false;
    doc.dataRemarkResponse = responseText || `Uploaded ${uploaded.length} document(s)`;
    doc.dataRemarkResolvedAt = new Date();

    const parts = [];
    if (responseText) parts.push(responseText);
    if (uploaded.length > 0) parts.push(`${uploaded.length} doc(s) attached`);
    doc.approvalHistory.push({
      stage: 'department_head',
      action: 'approved',
      byName: req.user.name || req.user.email,
      byId: req.user._id,
      remarks: `Missing data resolved: ${parts.join(' | ')}`
    });

    await doc.save();
    res.json({ success: true, data: doc });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteSupportAttachment = async (req, res) => {
  try {
    const doc = await SupportRequest.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Support request not found' });
    }
    const idx = Number(req.params.index);
    const isProof = req.query.type === 'proof';
    const list = isProof ? doc.proofAttachments : doc.attachments;

    if (!Array.isArray(list) || idx < 0 || idx >= list.length) {
      return res.status(400).json({ success: false, message: 'Invalid attachment index' });
    }

    list.splice(idx, 1);
    if (isProof) doc.proofAttachments = list;
    else doc.attachments = list;

    await doc.save();
    res.json({ success: true, data: doc });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
