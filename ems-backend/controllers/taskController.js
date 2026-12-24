import Task from '../models/Task.js';
import Employee from '../models/Employee.js';
import ActivityLog from '../models/ActivityLog.js';

// @desc    Get all tasks (Admin)
// @route   GET /api/tasks
// @access  Private/Admin
export const getTasks = async (req, res) => {
  try {
    const tasks = await Task.find({})
      .sort({ createdAt: -1 })
      .populate('assignedTo', 'name employeeId department designation')
      .lean();
    res.json(tasks);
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

    const referenceDocs = (req.files || []).map((f) => ({
      filename: f.filename,
      originalName: f.originalname,
      mimeType: f.mimetype,
      size: f.size,
      url: `/uploads/tasks/${f.filename}`
    }));

    const task = await Task.create({
      referenceDocs,
      title: title.trim(),
      description: description ? description.trim() : '',
      assignedTo: assignedTo || undefined,
      department: department || '',
      points: points ? Number(points) : 20,
      priority: priority || 'Medium',
      dueDate: new Date(`${normalizedDueDateStr}T00:00:00.000Z`),
      status: 'In Progress', // ALWAYS automatically set to 'In Progress' upon assignment
      createdBy: req.user._id
    });

    try {
      const employee = await Employee.findById(assignedTo);
      await ActivityLog.create({
        action: 'Created Task',
        performedBy: req.user ? `Admin: ${req.user.name}` : 'Admin',
        employeeId: assignedTo,
        taskId: task._id,
        description: `Assigned task "${title}" to ${employee ? employee.name : 'Employee'}`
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
      
      // If assignment changed
      if (req.body.assignedTo && req.body.assignedTo !== task.assignedTo.toString()) {
        task.assignedTo = req.body.assignedTo;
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
      const uploaded = req.files.map((f) => ({
        filename: f.filename,
        originalName: f.originalname,
        mimeType: f.mimetype,
        size: f.size,
        url: `/uploads/tasks/${f.filename}`
      }));
      task.attachments = [...(task.attachments || []), ...uploaded];
    }

    if (status === 'Completed' && oldStatus !== 'Completed') {
      task.completedAt = Date.now();
    } else if (status !== 'Completed') {
      task.completedAt = undefined;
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

    const populatedTask = await Task.findById(task._id).populate('assignedTo', 'name employeeId department designation');

    return res.json(populatedTask || task);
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

    const deptFilter = req.user?.department
      ? [{ department: new RegExp(`^${req.user.department.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }]
      : [];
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
