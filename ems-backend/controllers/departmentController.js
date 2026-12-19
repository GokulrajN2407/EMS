import Department from '../models/Department.js';
import Employee from '../models/Employee.js';
import Attendance from '../models/Attendance.js';
import Task from '../models/Task.js';
import ActivityLog from '../models/ActivityLog.js';

import { normalizeDepartment } from './employeeController.js';

// Default initial department list
const DEFAULT_DEPARTMENTS = [
  { name: 'COI (Center Of Information)', description: 'Center of Information & Operations', color: '#DC2C2B' },
  { name: 'Sales And Marketing', description: 'Sales outreach and marketing campaigns', color: '#2563EB' },
  { name: 'Software Development', description: 'Software engineering and technology solutions', color: '#10B981' }
];

/**
 * Helper: Ensure default departments exist in DB
 */
const ensureInitialDepartments = async () => {
  const count = await Department.countDocuments();
  if (count === 0) {
    // Seed default departments
    for (const def of DEFAULT_DEPARTMENTS) {
      await Department.create(def);
    }
    // Also scan existing employees to include any other distinct departments
    const distinctDepts = await Employee.distinct('department');
    for (const deptName of distinctDepts) {
      if (deptName && !DEFAULT_DEPARTMENTS.some(d => d.name.toLowerCase() === deptName.toLowerCase())) {
        await Department.create({
          name: deptName,
          description: `${deptName} Department`,
          color: '#6366F1'
        });
      }
    }
  }
};

/**
 * @desc    Get all departments (with employee counts)
 * @route   GET /api/departments
 * @access  Private
 */
export const getDepartments = async (req, res) => {
  try {
    await ensureInitialDepartments();

    const departments = await Department.find({}).sort({ name: 1 }).lean();

    // Calculate live employee counts for each department with normalization
    const allEmployees = await Employee.find({}, 'department').lean();
    const countMap = new Map();
    for (const emp of allEmployees) {
      if (emp.department) {
        const norm = normalizeDepartment(emp.department).toLowerCase().trim();
        countMap.set(norm, (countMap.get(norm) || 0) + 1);
        const raw = String(emp.department).toLowerCase().trim();
        if (raw !== norm) {
          countMap.set(raw, (countMap.get(raw) || 0) + 1);
        }
      }
    }

    const result = departments.map(dept => {
      const normName = normalizeDepartment(dept.name).toLowerCase().trim();
      const rawName = String(dept.name).toLowerCase().trim();
      return {
        ...dept,
        employeeCount: countMap.get(normName) || countMap.get(rawName) || 0
      };
    });

    res.json(result);
  } catch (error) {
    console.error('Get Departments Error:', error);
    res.status(500).json({ message: 'Server error fetching departments: ' + error.message });
  }
};

/**
 * @desc    Create new department
 * @route   POST /api/departments
 * @access  Private/Admin
 */
export const createDepartment = async (req, res) => {
  try {
    const { name, description, color, head, teamLeader } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Department name is required' });
    }

    const cleanName = name.trim();

    // Check if department already exists (case-insensitive)
    const existing = await Department.findOne({
      name: { $regex: new RegExp(`^${cleanName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }
    });

    if (existing) {
      return res.status(400).json({ message: `Department "${cleanName}" already exists` });
    }

    const newDept = await Department.create({
      name: cleanName,
      description: description ? description.trim() : '',
      color: color || '#DC2C2B',
      head: head ? head.trim() : '',
      teamLeader: teamLeader ? teamLeader.trim() : ''
    });

    ActivityLog.create({
      action: 'Created Department',
      performedBy: `Admin: ${req.user?.name || 'Admin'}`,
      description: `Added new department: "${cleanName}"`
    }).catch(() => {});

    res.status(201).json({
      success: true,
      message: `Department "${cleanName}" created successfully`,
      department: newDept
    });
  } catch (error) {
    console.error('Create Department Error:', error);
    res.status(500).json({ message: 'Server error creating department: ' + error.message });
  }
};

/**
 * @desc    Update / Rename existing department (with cascading update)
 * @route   PUT /api/departments/:id
 * @access  Private/Admin
 */
export const updateDepartment = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, color, head, teamLeader, isActive } = req.body;

    const department = await Department.findById(id);
    if (!department) {
      return res.status(404).json({ message: 'Department not found' });
    }

    const oldName = department.name;
    const newName = name ? name.trim() : oldName;

    // If name is changing, check if target name is already taken by another record
    if (newName.toLowerCase() !== oldName.toLowerCase()) {
      const conflict = await Department.findOne({
        _id: { $ne: id },
        name: { $regex: new RegExp(`^${newName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }
      });
      if (conflict) {
        return res.status(400).json({ message: `Department "${newName}" already exists` });
      }
    }

    department.name = newName;
    if (description !== undefined) department.description = description.trim();
    if (color !== undefined) department.color = color;
    if (head !== undefined) department.head = head.trim();
    if (teamLeader !== undefined) department.teamLeader = teamLeader.trim();
    if (isActive !== undefined) department.isActive = Boolean(isActive);

    const saved = await department.save();

    // If department was renamed, cascade update to all Employees, Attendance, and Tasks
    if (oldName !== newName) {
      console.log(`[Department Rename] Cascading "${oldName}" -> "${newName}"...`);
      await Promise.all([
        Employee.updateMany({ department: oldName }, { $set: { department: newName } }),
        Attendance.updateMany({ department: oldName }, { $set: { department: newName } }),
        Task.updateMany({ department: oldName }, { $set: { department: newName } })
      ]);
    }

    ActivityLog.create({
      action: 'Updated Department',
      performedBy: `Admin: ${req.user?.name || 'Admin'}`,
      description: oldName !== newName 
        ? `Renamed department "${oldName}" to "${newName}"` 
        : `Updated department details for "${newName}"`
    }).catch(() => {});

    res.json({
      success: true,
      message: `Department "${newName}" updated successfully`,
      department: saved
    });
  } catch (error) {
    console.error('Update Department Error:', error);
    res.status(500).json({ message: 'Server error updating department: ' + error.message });
  }
};

/**
 * @desc    Delete department (with optional employee reassignment)
 * @route   DELETE /api/departments/:id
 * @access  Private/Admin
 */
export const deleteDepartment = async (req, res) => {
  try {
    const { id } = req.params;
    const { reassignTo } = req.query; // optional target department name

    const department = await Department.findById(id);
    if (!department) {
      return res.status(404).json({ message: 'Department not found' });
    }

    const deptName = department.name;
    const employeeCount = await Employee.countDocuments({ department: deptName });

    if (employeeCount > 0) {
      if (reassignTo && reassignTo.trim()) {
        const targetDept = await Department.findOne({ name: reassignTo.trim() });
        if (!targetDept) {
          return res.status(400).json({ message: `Reassignment department "${reassignTo}" does not exist` });
        }
        // Reassign employees to target department
        await Employee.updateMany({ department: deptName }, { $set: { department: targetDept.name } });
        await Attendance.updateMany({ department: deptName }, { $set: { department: targetDept.name } });
        await Task.updateMany({ department: deptName }, { $set: { department: targetDept.name } });
      } else {
        return res.status(400).json({
          message: `Cannot delete department "${deptName}" because ${employeeCount} employee(s) are currently assigned to it. Please reassign them first.`
        });
      }
    }

    await Department.findByIdAndDelete(id);

    ActivityLog.create({
      action: 'Deleted Department',
      performedBy: `Admin: ${req.user?.name || 'Admin'}`,
      description: `Deleted department: "${deptName}"`
    }).catch(() => {});

    res.json({
      success: true,
      message: `Department "${deptName}" deleted successfully`
    });
  } catch (error) {
    console.error('Delete Department Error:', error);
    res.status(500).json({ message: 'Server error deleting department: ' + error.message });
  }
};
