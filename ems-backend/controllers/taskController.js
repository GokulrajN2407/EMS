import Task from '../models/Task.js';
import Employee from '../models/Employee.js';
import Admin from '../models/Admin.js';
import ActivityLog from '../models/ActivityLog.js';

// Helper: enrich task(s) with full admin-only audit fields (who assigned, who uploaded proof, who approved)
// For non-admins, strips audit-only fields so only main admin sees them.
const decorateTasksForRole = async (tasks, isAdmin) => {
  const list = Array.isArray(tasks) ? tasks : [tasks];
  if (!isAdmin) {
    return list.map((raw) => {
      const t = raw?.toObject ? raw.toObject() : { ...raw };
      delete t.assignedByName;
      delete t.assignedByRole;
      delete t.approvedByName;
      delete t.approvedAt;
      if (Array.isArray(t.attachments)) {
        t.attachments = t.attachments.map(({ uploadedByName, uploadedByRole, uploadedAt, ...rest }) => rest);
      }
      return t;
    });
  }

  // Build creator lookup for legacy tasks missing assignedByName
  const missingCreatorIds = [
    ...new Set(
      list
        .filter((t) => !t?.assignedByName && t?.createdBy)
        .map((t) => String(t.createdBy?._id || t.createdBy))
    )
  ];

  const creatorMap = new Map();
  if (missingCreatorIds.length > 0) {
    const [admins, emps] = await Promise.all([
      Admin.find({ _id: { $in: missingCreatorIds } }).select('name email role').lean(),
      Employee.find({ _id: { $in: missingCreatorIds } }).select('name employeeId role department').lean()
    ]);
    admins.forEach((a) => creatorMap.set(String(a._id), { name: a.name || a.email || 'Admin', role: 'admin' }));
    emps.forEach((e) => creatorMap.set(String(e._id), { name: `${e.name}${e.employeeId ? ` (${e.employeeId})` : ''}`, role: 'employee' }));
  }

  // Also check ActivityLog for legacy proof uploads missing uploadedByName
  const legacyProofTaskIds = list
    .filter((t) => Array.isArray(t?.attachments) && t.attachments.some((a) => !a?.uploadedByName))
    .map((t) => t._id);

  const proofLogMap = new Map();
  if (legacyProofTaskIds.length > 0) {
    const logs = await ActivityLog.find({
      taskId: { $in: legacyProofTaskIds },
      $or: [{ action: 'Updated Task Status' }, { description: /Pending Review|proof/i }]
    })
      .sort({ createdAt: -1 })
      .select('taskId performedBy description createdAt')
      .lean();
    for (const log of logs) {
      const k = String(log.taskId);
      if (!proofLogMap.has(k) && /Pending Review|proof/i.test(log.description || '')) {
        proofLogMap.set(k, {
          name: String(log.performedBy || '').replace(/^(Admin|Employee):\s*/i, '').trim(),
          at: log.createdAt
        });
      }
    }
  }

  return list.map((raw) => {
    const t = raw?.toObject ? raw.toObject() : { ...raw };
    const creatorInfo = creatorMap.get(String(t.createdBy?._id || t.createdBy));
    if (!t.assignedByName && creatorInfo) {
      t.assignedByName = creatorInfo.name;
      t.assignedByRole = creatorInfo.role;
    }
    const legacyProof = proofLogMap.get(String(t._id));
    if (Array.isArray(t.attachments)) {
      t.attachments = t.attachments.map((att) => {
        if (att?.uploadedByName) return att;
        if (legacyProof?.name) {
          return {
            ...att,
            uploadedByName: legacyProof.name,
            uploadedAt: att?.uploadedAt || legacyProof.at || null
          };
        }
        return att;
      });
    }
    return t;
  });
};

// Helper: COI sub-branch leader scope (Training & Implementation vs Placement, Internship & Hackathon)
const COI_BRANCHES = [
  {
    branchName: 'COI - Training & Implementation',
    shortName: 'Training & Implementation',
    leaderEmpIds: ['TSMG016'],
    leaderNameKeywords: ['srimathi'],
    memberEmpIds: ['TSMG032'],
    memberNameKeywords: ['chandru']
  },
  {
    branchName: 'COI - Placement, Internship & Hackathon',
    shortName: 'Placement, Internship & Hackathon',
    leaderEmpIds: ['TSMG031'],
    leaderNameKeywords: ['gayathri'],
    memberEmpIds: ['TSMG033'],
    memberNameKeywords: ['baalasuriya', 'baalasuriyaa', 'baalsuriya', 'baalsuriyaa', 'balasuriya']
  }
];

const getCoiBranchForActor = (user) => {
  if (!user || user.role === 'admin' || user.role === 'superadmin') return null;
  const empId = String(user.employeeId || user.staffId || '').trim().toUpperCase();
  const nameLower = String(user.name || '').trim().toLowerCase();
  return (
    COI_BRANCHES.find(
      (b) =>
        b.leaderEmpIds.includes(empId) ||
        b.leaderNameKeywords.some((kw) => nameLower.includes(kw))
    ) || null
  );
};

// Helper: COI sub-branch membership (both leader & member) for task visibility in getMyTasks
const getCoiBranchForEmployee = (user) => {
  if (!user) return null;
  const empId = String(user.employeeId || user.staffId || '').trim().toUpperCase();
  const nameLower = String(user.name || '').trim().toLowerCase();
  return (
    COI_BRANCHES.find(
      (b) =>
        b.leaderEmpIds.includes(empId) ||
        b.leaderNameKeywords.some((kw) => nameLower.includes(kw)) ||
        b.memberEmpIds.includes(empId) ||
        b.memberNameKeywords.some((kw) => nameLower.includes(kw))
    ) || null
  );
};

// @desc    Get all tasks (Admin / Team Head / COI Branch Leader)
// @route   GET /api/tasks
// @access  Private/Admin
export const getTasks = async (req, res) => {
  try {
    const coiBranch = getCoiBranchForActor(req.user);
    const tasks = await Task.find({})
      .sort({ createdAt: -1 })
      .populate('assignedTo', 'name employeeId department designation')
      .lean();
    const filtered = coiBranch
      ? tasks.filter((t) => {
          const isMine = String(t.createdBy || '') === String(req.user?._id || '');
          const assigneeEmpId = String(t.assignedTo?.employeeId || '').trim().toUpperCase();
          const assigneeName = String(t.assignedTo?.name || '').trim().toLowerCase();
          const isMyMember =
            coiBranch.memberEmpIds.includes(assigneeEmpId) ||
            coiBranch.memberNameKeywords.some((kw) => assigneeName.includes(kw));
          const isMyBranchDept = String(t.department || '').toLowerCase().includes(coiBranch.shortName.toLowerCase());
          return isMine || isMyMember || isMyBranchDept;
        })
      : tasks;
    const isAdmin = req.user?.role === 'admin';
    const result = await decorateTasksForRole(filtered, isAdmin);
    res.json(result);
  } catch (error) {
    console.error('Get Tasks Error:', error);
    res.status(500).json({ message: 'Server error fetching tasks.' });
  }
};

// @desc    Get single task
// @route   GET /api/tasks/:id
// @access  Private
export const getTaskById = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id).populate('assignedTo', 'name employeeId department designation');
    if (task) {
      res.json(task);
    } else {
      res.status(404).json({ message: 'Task not found' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Create a task
// @route   POST /api/tasks
// @access  Private/Admin
export const createTask = async (req, res) => {
  try {
    const { title, description, assignedTo, department, points, priority, dueDate } = req.body;

    if (!title || !title.trim() || (!assignedTo && !department)) {
      return res.status(400).json({ message: 'Task title and assigned employee are required.' });
    }

    // COI Branch Leaders: Srimathi (Training & Implementation -> Chandru) and Gayathri (Placement, Internship & Hackathon -> Baalasuriya)
    const coiBranch = getCoiBranchForActor(req.user);
    let resolvedDepartment = department || '';
    if (coiBranch) {
      if (!assignedTo) {
        return res.status(400).json({
          message: `Please select a team member from ${coiBranch.shortName}.`
        });
      }
      const targetEmp = await Employee.findById(assignedTo).select('name employeeId department').lean();
      if (!targetEmp) {
        return res.status(404).json({ message: 'Assigned employee not found.' });
      }
      const tEmpId = String(targetEmp.employeeId || '').trim().toUpperCase();
      const tName = String(targetEmp.name || '').trim().toLowerCase();
      const isAllowedMember =
        coiBranch.memberEmpIds.includes(tEmpId) ||
        coiBranch.memberNameKeywords.some((kw) => tName.includes(kw));
      if (!isAllowedMember) {
        return res.status(403).json({
          message: `You can only assign tasks to members of ${coiBranch.shortName}.`
        });
      }
      resolvedDepartment = coiBranch.branchName;
    }

    // Deepak (TSMG018) may only assign tasks to Marketing or Inventory Department
    const actorEmpId = String(req.user?.employeeId || req.user?.staffId || '').trim().toUpperCase();
    const actorNameLower = String(req.user?.name || '').trim().toLowerCase();
    const isDeepakActor =
      req.user?.role !== 'admin' &&
      (actorEmpId === 'TSMG018' || actorNameLower.includes('deepak'));

    if (isDeepakActor) {
      let targetDeptLower = String(department || '').trim().toLowerCase();
      if (!targetDeptLower && assignedTo) {
        const targetEmp = await Employee.findById(assignedTo).select('department').lean();
        targetDeptLower = String(targetEmp?.department || '').trim().toLowerCase();
      }
      const isAllowedDept =
        targetDeptLower.includes('marketing') || targetDeptLower.includes('inventory');
      if (!isAllowedDept) {
        return res.status(403).json({
          message: 'You can only assign tasks to the Marketing Team and Inventory Department.'
        });
      }
    }

    // 7:00 PM IST cutoff rule: tasks assigned at/after 19:00 IST must have due date >= tomorrow (IST)
    const nowUtcMs = Date.now();
    const istOffsetMs = 5.5 * 60 * 60 * 1000;
    const nowIst = new Date(nowUtcMs + istOffsetMs);
    const istHour = nowIst.getUTCHours();
    const pad2 = (n) => String(n).padStart(2, '0');
    const todayIstStr = `${nowIst.getUTCFullYear()}-${pad2(nowIst.getUTCMonth() + 1)}-${pad2(nowIst.getUTCDate())}`;
    const tomorrowIst = new Date(nowIst.getTime() + 24 * 60 * 60 * 1000);
    const tomorrowIstStr = `${tomorrowIst.getUTCFullYear()}-${pad2(tomorrowIst.getUTCMonth() + 1)}-${pad2(tomorrowIst.getUTCDate())}`;
    const minDueDateStr = istHour >= 19 ? tomorrowIstStr : todayIstStr;

    let normalizedDueDateStr = '';
    if (dueDate) {
      const raw = String(dueDate).trim();
      if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
        normalizedDueDateStr = raw.slice(0, 10);
      } else {
        const parsed = new Date(raw);
        if (!Number.isNaN(parsed.getTime())) {
          const parsedIst = new Date(parsed.getTime() + istOffsetMs);
          normalizedDueDateStr = `${parsedIst.getUTCFullYear()}-${pad2(parsedIst.getUTCMonth() + 1)}-${pad2(parsedIst.getUTCDate())}`;
        }
      }
    }

    if (istHour >= 19 && (!normalizedDueDateStr || normalizedDueDateStr < tomorrowIstStr)) {
      return res.status(400).json({
        message: 'After 7:00 PM, tasks cannot be due today. Please select tomorrow or a later date.'
      });
    }
    if (!normalizedDueDateStr) {
      normalizedDueDateStr = minDueDateStr;
    }

    const actorName = req.user?.name || req.user?.employeeId || 'Admin';
    const actorRole = req.user?.role || 'admin';
    const nowDate = new Date();

    const referenceDocs = (req.files || []).map((f) => ({
      filename: f.filename,
      originalName: f.originalname,
      mimeType: f.mimetype,
      size: f.size,
      url: `/uploads/tasks/${f.filename}`,
      uploadedByName: actorName,
      uploadedAt: nowDate
    }));

    const task = await Task.create({
      referenceDocs,
      title: title.trim(),
      description: description ? description.trim() : '',
      assignedTo: assignedTo || undefined,
      department: resolvedDepartment,
      points: points ? Number(points) : 20,
      priority: priority || 'Medium',
      dueDate: new Date(`${normalizedDueDateStr}T00:00:00.000Z`),
      status: 'In Progress', // ALWAYS automatically set to 'In Progress' upon assignment
      createdBy: req.user._id,
      assignedByName: actorName,
      assignedByRole: actorRole
    });

    try {
      const employee = assignedTo ? await Employee.findById(assignedTo) : null;
      await ActivityLog.create({
        action: 'Created Task',
        performedBy: req.user ? `Admin: ${req.user.name}` : 'Admin',
        employeeId: assignedTo || undefined,
        taskId: task._id,
        description: `Assigned task "${title}" to ${employee ? employee.name : resolvedDepartment || 'Team'}`
      });
    } catch (logErr) {
      console.error('Failed to log activity for created task:', logErr);
    }

    const populatedTask = await Task.findById(task._id).populate('assignedTo', 'name employeeId department designation');

    res.status(201).json(populatedTask || task);
  } catch (error) {
    console.error('Create Task Error:', error);
    res.status(500).json({ message: 'Server error creating task: ' + error.message });
  }
};

// @desc    Update task details (Admin)
// @route   PUT /api/tasks/:id
// @access  Private/Admin
export const updateTask = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);

    if (task) {
      task.title = req.body.title || task.title;
      task.description = req.body.description !== undefined ? req.body.description : task.description;
      task.points = req.body.points || task.points;
      task.priority = req.body.priority || task.priority;
      task.dueDate = req.body.dueDate || task.dueDate;
      
      if (req.body.department !== undefined && req.body.department !== '') {
        task.department = req.body.department;
      }

      // If assignment changed (guard null assignedTo for team/batch tasks)
      const currentAssignedId = task.assignedTo ? String(task.assignedTo._id || task.assignedTo) : '';
      if (req.body.assignedTo !== undefined && String(req.body.assignedTo || '') !== currentAssignedId) {
        task.assignedTo = req.body.assignedTo || undefined;
      }

      await task.save();

      const populatedTask = await Task.findById(task._id).populate('assignedTo', 'name employeeId department designation');

      try {
        await ActivityLog.create({
          action: 'Updated Task',
          performedBy: req.user ? `Admin: ${req.user.name}` : 'Admin',
          taskId: task._id,
          description: `Updated details for task "${task.title}"`
        });
      } catch (logErr) {
        console.error('Failed to log activity for updated task:', logErr);
      }

      res.json(populatedTask || task);
    } else {
      res.status(404).json({ message: 'Task not found' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server error updating task: ' + error.message });
  }
};

// @desc    Update task status (Admin & Employee)
// @route   PATCH /api/tasks/:id/status
// @access  Private
export const updateTaskStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const oldStatus = task.status;
    task.status = status;

    if (req.files && req.files.length > 0) {
      const uploaderName = req.user?.name || req.user?.employeeId || 'Employee';
      const uploaderRole = req.user?.role || 'employee';
      const uploadedAt = new Date();
      const uploaded = req.files.map((f) => ({
        filename: f.filename,
        originalName: f.originalname,
        mimeType: f.mimetype,
        size: f.size,
        url: `/uploads/tasks/${f.filename}`,
        uploadedByName: uploaderName,
        uploadedByRole: uploaderRole,
        uploadedAt
      }));
      task.attachments = [...(task.attachments || []), ...uploaded];
    }

    if (status === 'Completed' && oldStatus !== 'Completed') {
      task.completedAt = Date.now();
      task.approvedByName = req.user?.name || 'Admin';
      task.approvedAt = new Date();
    } else if (status !== 'Completed') {
      task.completedAt = undefined;
      task.approvedByName = '';
      task.approvedAt = undefined;
    }

    await task.save();

    // Update individual employee points only for individual (assignedTo) tasks.
    // Team tasks (department-only) count once toward Team Points on the Team Leaderboard.
    const empId = task.assignedTo?._id || task.assignedTo;
    const pts = task.points || 20;
    try {
      if (empId) {
        const employee = await Employee.findById(empId);
        if (employee) {
          if (status === 'Completed' && oldStatus !== 'Completed') {
            employee.totalPoints = (employee.totalPoints || 0) + pts;
            await employee.save();
          } else if (status !== 'Completed' && oldStatus === 'Completed') {
            employee.totalPoints = Math.max(0, (employee.totalPoints || 0) - pts);
            await employee.save();
          }
        }
      }
    } catch (empErr) {
      console.error('Failed to update employee points:', empErr);
    }

    // Safely log activity
    try {
      let performer = (req.user && req.user.role === 'admin')
        ? `Admin: ${req.user.name}`
        : (req.user ? `Employee: ${req.user.name}` : 'System');

      await ActivityLog.create({
        action: 'Updated Task Status',
        performedBy: performer,
        taskId: task._id,
        employeeId: empId,
        description: `Changed status of task "${task.title}" to ${status}`
      });
    } catch (logErr) {
      console.error('Failed to log activity for task status change:', logErr);
    }

    const populatedTask = await Task.findById(task._id).populate('assignedTo', 'name employeeId department designation').lean();
    const [decorated] = await decorateTasksForRole([populatedTask || task], req.user?.role === 'admin');

    return res.json(decorated || populatedTask || task);
  } catch (error) {
    console.error('Update Task Status Error:', error);
    return res.status(500).json({ message: 'Server error updating task status: ' + error.message });
  }
};

export const remarkTaskAttachment = async (req, res) => {
  try {
    const { attachmentIndex, remark } = req.body;
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }
    const idx = Number(attachmentIndex);
    if (!Array.isArray(task.attachments) || idx < 0 || idx >= task.attachments.length) {
      return res.status(400).json({ message: 'Invalid attachment index' });
    }

    task.attachments[idx].remark = String(remark || '').trim();
    task.attachments[idx].remarked = Boolean(task.attachments[idx].remark);
    task.attachments[idx].remarkedBy = req.user?.name || 'Admin';
    if (task.attachments[idx].remarked && task.status === 'Pending Review') {
      task.status = 'In Progress';
    }
    await task.save();

    const populated = await Task.findById(task._id).populate('assignedTo', 'name employeeId department designation');
    return res.json(populated);
  } catch (error) {
    return res.status(500).json({ message: 'Server error adding attachment remark: ' + error.message });
  }
};

export const deleteTaskAttachment = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }
    const idx = Number(req.params.index);
    const isRef = req.query.type === 'reference';
    const list = isRef ? task.referenceDocs : task.attachments;

    if (!Array.isArray(list) || idx < 0 || idx >= list.length) {
      return res.status(400).json({ message: 'Invalid attachment index' });
    }

    list.splice(idx, 1);
    if (isRef) task.referenceDocs = list;
    else task.attachments = list;

    await task.save();
    const populated = await Task.findById(task._id).populate('assignedTo', 'name employeeId department designation');
    return res.json(populated);
  } catch (error) {
    return res.status(500).json({ message: 'Server error deleting attachment: ' + error.message });
  }
};

// @desc    Delete a task (Admin)
// @route   DELETE /api/tasks/:id
// @access  Private/Admin
export const deleteTask = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const empId = task.assignedTo?._id || task.assignedTo;

    // Deduct points safely if deleted while completed
    if (task.status === 'Completed' && empId) {
      try {
        const employee = await Employee.findById(empId);
        if (employee) {
          employee.totalPoints = Math.max(0, (employee.totalPoints || 0) - (task.points || 20));
          await employee.save();
        }
      } catch (empErr) {
        console.error('Failed to deduct points on task deletion:', empErr);
      }
    }

    await Task.deleteOne({ _id: task._id });

    try {
      await ActivityLog.create({
        action: 'Deleted Task',
        performedBy: req.user ? `Admin: ${req.user.name}` : 'Admin',
        description: `Deleted task "${task.title}"`
      });
    } catch (logErr) {
      console.error('Failed to log activity for deleted task:', logErr);
    }

    return res.json({ message: 'Task removed successfully' });
  } catch (error) {
    console.error('Delete Task Error:', error);
    return res.status(500).json({ message: 'Server error deleting task: ' + error.message });
  }
};

// @desc    Add or remove a label on multiple selected tasks
// @route   PATCH /api/tasks/bulk-labels
// @access  Private/Admin or Team Head
export const bulkUpdateTaskLabels = async (req, res) => {
  try {
    const { taskIds = [], action = 'add', label } = req.body || {};
    const ids = Array.isArray(taskIds) ? taskIds.filter(Boolean) : [];
    const labelName = String(label?.name || '').trim();
    const labelColor = String(label?.color || '#2563eb').trim() || '#2563eb';

    if (ids.length === 0) {
      return res.status(400).json({ message: 'Please select at least one task.' });
    }
    if (!labelName) {
      return res.status(400).json({ message: 'Label name is required.' });
    }
    if (!['add', 'remove'].includes(action)) {
      return res.status(400).json({ message: 'Action must be add or remove.' });
    }

    const tasks = await Task.find({ _id: { $in: ids } });
    const targetLower = labelName.toLowerCase();

    let updatedCount = 0;
    for (const task of tasks) {
      const current = Array.isArray(task.labels) ? task.labels : [];
      if (action === 'add') {
        const exists = current.some((l) => String(l?.name || '').trim().toLowerCase() === targetLower);
        if (!exists) {
          task.labels = [...current, { name: labelName, color: labelColor }];
          await task.save();
          updatedCount += 1;
        }
      } else {
        const filtered = current.filter((l) => String(l?.name || '').trim().toLowerCase() !== targetLower);
        if (filtered.length !== current.length) {
          task.labels = filtered;
          await task.save();
          updatedCount += 1;
        }
      }
    }

    const isAdmin = req.user?.role === 'admin' || req.user?.role === 'superadmin';
    const refreshed = await Task.find({ _id: { $in: ids } })
      .populate('assignedTo', 'name employeeId department designation')
      .lean();
    const decorated = await decorateTasksForRole(refreshed, isAdmin);

    return res.json({
      success: true,
      updatedCount,
      tasks: decorated
    });
  } catch (error) {
    console.error('Bulk Label Error:', error);
    return res.status(500).json({ message: 'Failed to update task labels: ' + error.message });
  }
};

// @desc    Get employee's assigned tasks (Employee view)
// @route   GET /api/tasks/employee
// @access  Private/Employee
export const getMyTasks = async (req, res) => {
  try {
    let empId = req.user._id;
    if (!empId && req.user.email) {
      const emp = await Employee.findOne({ email: req.user.email });
      if (emp) empId = emp._id;
    }

    const empCode = String(req.user?.employeeId || req.user?.staffId || '').trim().toUpperCase();
    const nameLower = String(req.user?.name || '').trim().toLowerCase();
    const isDeepak = empCode === 'TSMG018' || nameLower.includes('deepak');

    const deptFilter = [];
    if (req.user?.department) {
      deptFilter.push({ department: new RegExp(`^${req.user.department.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') });
    }
    const coiBranch = getCoiBranchForEmployee(req.user);
    if (coiBranch) {
      const escapedBranch = coiBranch.branchName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      deptFilter.push({ department: new RegExp(`^${escapedBranch}$`, 'i') });
    }
    if (isDeepak) {
      deptFilter.push({ department: /(sales\s*(and|&)\s*marketing|marketing|mechanical)/i });
    }
    const tasks = await Task.find({ $or: [{ assignedTo: empId }, ...deptFilter] })
      .sort({ createdAt: -1 })
      .populate('assignedTo', 'name employeeId department designation')
      .lean();

    res.json(tasks);
  } catch (error) {
    console.error('Get My Tasks Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};
