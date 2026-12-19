import Attendance from '../models/Attendance.js';
import Employee from '../models/Employee.js';
import Holiday from '../models/Holiday.js';
import AttendanceRequest from '../models/AttendanceRequest.js';
import SystemSetting from '../models/SystemSetting.js';
import { uploadCheckInPhoto, getPhotoStream } from '../services/googleDriveService.js';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import sharp from 'sharp';

/**
 * Format server time to HH:mm AM/PM
 */
const formatTimeAMPM = (date) => {
  return new Date(date).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
};

/**
 * Calculate working hours string (e.g., "8h 53m")
 */
const calculateWorkingHours = (checkIn, checkOut) => {
  const diffMs = new Date(checkOut) - new Date(checkIn);
  if (diffMs <= 0) return '0h 0m';
  const totalMinutes = Math.floor(diffMs / (1000 * 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}h ${minutes}m`;
};

/**
 * Helper: Find employee record from req.user
 */
const findEmployeeFromUser = async (user) => {
  if (user.role === 'employee' && user.employeeId) {
    return user;
  }
  // Fallback search by email
  const emp = await Employee.findOne({ email: user.email });
  return emp;
};

/**
 * @desc    Check In Employee (Upload Jio Tag Photo & Mark Attendance)
 * @route   POST /api/attendance/check-in
 * @access  Private (Employee)
 */
export const checkIn = async (req, res) => {
  try {
    const file = req.file;
    if (!file) {
      return res.status(400).json({ message: 'Please select your Jio Tag photo to check in.' });
    }

    // Identify authenticated employee from DB
    const emp = await findEmployeeFromUser(req.user);
    if (!emp) {
      return res.status(404).json({ message: 'Employee profile not found in database.' });
    }

    // Determine official server date (YYYY-MM-DD)
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];

    // Check if employee has already checked in today
    const existingRecord = await Attendance.findOne({ employeeId: emp.employeeId, date: dateStr });
    if (existingRecord) {
      return res.status(400).json({ message: 'You have already checked in today.' });
    }

    // Generate filename: EMPLOYEE_ID_check-in_HH-mm-ss.ext
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    const timeStr = `${hours}-${minutes}-${seconds}`;

    let finalBuffer = file.buffer;
    let finalMimeType = file.mimetype || 'image/jpeg';
    let ext = (path.extname(file.originalname || '').toLowerCase()) || '.jpg';

    // Convert non-JPEG/WebP/HEIC/PNG uploads to universally viewable JPEG when supported by sharp
    try {
      finalBuffer = await sharp(file.buffer)
        .rotate()
        .jpeg({ quality: 88, mozjpeg: true })
        .toBuffer();
      finalMimeType = 'image/jpeg';
      ext = '.jpg';
    } catch (convErr) {
      console.warn('Sharp normalization skipped, using original buffer:', convErr.message);
      if (!/^\.[a-z0-9]{2,5}$/.test(ext)) {
        ext = '.jpg';
      }
    }
    const fileName = `${emp.employeeId}_check-in_${timeStr}${ext}`;

    // Upload photo to Google Drive (with local storage backup)
    const uploadResult = await uploadCheckInPhoto({
      fileBuffer: finalBuffer,
      fileName: fileName,
      mimeType: finalMimeType,
      department: emp.department || 'General',
      employeeId: emp.employeeId,
      employeeName: emp.name,
      dateStr: dateStr
    });

    if (!uploadResult) {
      return res.status(500).json({ message: 'Unable to upload attendance photo. Please try again.' });
    }

    // Parse location data if provided
    let locationData = null;
    if (req.body.location) {
      try {
        locationData = JSON.parse(req.body.location);
      } catch (err) {
        console.error('Failed to parse location data:', err);
      }
    }

    // Create attendance record in MongoDB
    const newAttendance = await Attendance.create({
      employeeId: emp.employeeId,
      employee: emp._id,
      department: emp.department || 'General',
      date: dateStr,
      checkIn: now,
      checkInPhoto: {
        fileId: uploadResult.fileId,
        fileName: uploadResult.fileName,
        driveUrl: uploadResult.driveUrl,
        localPath: uploadResult.localPath,
        uploadedAt: now
      },
      location: locationData,
      status: 'Present'
    });

    res.status(201).json({
      success: true,
      message: 'Attendance marked successfully',
      attendance: newAttendance
    });

  } catch (error) {
    console.error('Check In Error:', error);
    if (error.code === 11000) {
      return res.status(400).json({ message: 'You have already checked in today.' });
    }
    res.status(500).json({ message: 'Server error during check-in: ' + error.message });
  }
};

/**
 * @desc    Check Out Employee (No Photo Required)
 * @route   POST /api/attendance/check-out
 * @access  Private (Employee)
 */
export const checkOut = async (req, res) => {
  try {
    const emp = await findEmployeeFromUser(req.user);
    if (!emp) {
      return res.status(404).json({ message: 'Employee profile not found.' });
    }

    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];

    const empIdStr = (emp.employeeId || '').trim();
    const attendance = await Attendance.findOne({ 
      employeeId: { $in: [empIdStr, empIdStr.toUpperCase(), empIdStr.toLowerCase()] },
      $or: [
        { date: dateStr },
        { checkOut: null, status: 'Present' }
      ]
    }).sort({ createdAt: -1 });
    if (!attendance) {
      return res.status(400).json({ message: 'You have not checked in today.' });
    }

    if (attendance.checkOut) {
      return res.status(400).json({ message: 'You have already checked out today.' });
    }

    // Parse location data if provided
    let locationData = null;
    if (req.body.location) {
      try {
        locationData = JSON.parse(req.body.location);
      } catch (err) {
        console.error('Failed to parse location data:', err);
      }
    }

    attendance.checkOut = now;
    attendance.workingHours = calculateWorkingHours(attendance.checkIn, now);
    attendance.status = 'Checked Out';
    if (locationData) {
      attendance.checkOutLocation = locationData;
    }

    await attendance.save();

    res.json({
      success: true,
      message: 'Checked out successfully',
      attendance
    });
  } catch (error) {
    console.error('Check Out Error:', error);
    res.status(500).json({ message: 'Server error during check-out: ' + error.message });
  }
};

/**
 * @desc    Revert / Undo Accidental Check Out
 * @route   POST /api/attendance/revert-check-out
 * @access  Private (Employee)
 */
export const revertCheckOut = async (req, res) => {
  try {
    const emp = await findEmployeeFromUser(req.user);
    if (!emp) {
      return res.status(404).json({ message: 'Employee profile not found.' });
    }

    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    const empIdStr = (emp.employeeId || '').trim();

    const attendance = await Attendance.findOne({ 
      employeeId: { $in: [empIdStr, empIdStr.toUpperCase(), empIdStr.toLowerCase()] },
      $or: [
        { date: dateStr },
        { status: 'Checked Out' }
      ]
    }).sort({ createdAt: -1 });

    if (!attendance || attendance.status !== 'Checked Out') {
      return res.status(400).json({ message: 'No checked out record found for today.' });
    }

    attendance.checkOut = null;
    attendance.workingHours = null;
    attendance.status = 'Present';
    attendance.checkOutLocation = null;
    attendance.isAutoCheckOut = false;

    await attendance.save();

    res.json({
      success: true,
      message: 'Check-out reverted successfully! You are now marked as working.',
      attendance
    });
  } catch (error) {
    console.error('Revert Check Out Error:', error);
    res.status(500).json({ message: 'Server error reverting check-out: ' + error.message });
  }
};

/**
 * @desc    Get Today's Attendance for Logged In Employee
 * @route   GET /api/attendance/today
 * @access  Private (Employee)
 */
export const getTodayAttendance = async (req, res) => {
  try {
    const emp = await findEmployeeFromUser(req.user);
    if (!emp) {
      return res.status(404).json({ message: 'Employee profile not found.' });
    }

    const dateStr = new Date().toISOString().split('T')[0];
    const empIdStr = (emp.employeeId || '').trim();
    const attendance = await Attendance.findOne({ 
      employeeId: { $in: [empIdStr, empIdStr.toUpperCase(), empIdStr.toLowerCase()] },
      $or: [
        { date: dateStr },
        { checkOut: null, status: 'Present' }
      ]
    }).sort({ createdAt: -1 });

    res.json({
      employee: {
        name: emp.name,
        employeeId: emp.employeeId,
        department: emp.department
      },
      attendance: attendance || null
    });
  } catch (error) {
    console.error('Get Today Attendance Error:', error);
    res.status(500).json({ message: 'Server error fetching today attendance.' });
  }
};

/**
 * @desc    Get Attendance History for Logged In Employee
 * @route   GET /api/attendance/my-history
 * @access  Private (Employee)
 */
export const getMyAttendanceHistory = async (req, res) => {
  try {
    const emp = await findEmployeeFromUser(req.user);
    if (!emp) {
      return res.status(404).json({ message: 'Employee profile not found.' });
    }

    const history = await Attendance.find({ employeeId: emp.employeeId }).sort({ date: -1 });

    res.json(history);
  } catch (error) {
    console.error('Get My Attendance History Error:', error);
    res.status(500).json({ message: 'Server error fetching attendance history.' });
  }
};

/**
 * @desc    Get Admin Attendance Dashboard Records with Filters
 * @route   GET /api/attendance/admin
 * @access  Private (Admin Only)
 */
export const getAdminAttendance = async (req, res) => {
  try {
    const { date, startDate, endDate, fromDate, toDate, department, search, status, employeeId } = req.query;

    const from = fromDate || startDate || (date && !endDate && !toDate ? date : null) || new Date().toISOString().split('T')[0];
    const to = toDate || endDate || (date && !startDate && !fromDate ? date : from);

    const [startDateVal, endDateVal] = from <= to ? [from, to] : [to, from];
    const isSingleDay = startDateVal === endDateVal;

    // Build Mongoose query
    const query = {};

    if (isSingleDay) {
      query.date = startDateVal;
    } else {
      query.date = { $gte: startDateVal, $lte: endDateVal };
    }

    if (department && department !== 'All') {
      query.department = department;
    }

    if (status && status !== 'All') {
      query.status = status;
    }

    if (employeeId && employeeId !== 'All') {
      query.employeeId = { $regex: new RegExp(`^${employeeId.trim()}$`, 'i') };
    }

    const [recordsRaw, employeesList, matchedRecords, holidaysList] = await Promise.all([
      Attendance.find(query).sort({ date: -1, checkIn: 1 }).lean(),
      Employee.find({}).select('name employeeId designation department status profilePhoto').lean(),
      Attendance.find(query).select('status employeeId date').lean(),
      Holiday.find({
        date: isSingleDay ? startDateVal : { $gte: startDateVal, $lte: endDateVal }
      }).sort({ date: 1 }).lean()
    ]);

    const empMap = new Map();
    for (const emp of employeesList) {
      empMap.set(String(emp._id), emp);
      if (emp.employeeId) empMap.set(emp.employeeId.toUpperCase(), emp);
    }

    let records = recordsRaw.map(r => {
      const emp = empMap.get(String(r.employee)) || empMap.get((r.employeeId || '').toUpperCase()) || null;
      return {
        ...r,
        employee: emp ? {
          _id: emp._id,
          name: emp.name,
          employeeId: emp.employeeId,
          designation: emp.designation,
          department: emp.department,
          profilePhoto: emp.profilePhoto
        } : null
      };
    });

    // Optional Search Filter by Employee Name or ID
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      records = records.filter(r => 
        (r.employeeId && r.employeeId.toLowerCase().includes(q)) ||
        (r.employee?.name && r.employee.name.toLowerCase().includes(q)) ||
        (r.department && r.department.toLowerCase().includes(q))
      );
    }

    // Exclude executive management (Sankarganesh Rathinavel - TSMG001) from employee attendance tracking
    const isExcludedEmployee = (id, name = '') => {
      const cleanId = (id || '').toUpperCase().trim();
      const cleanName = (name || '').toLowerCase().trim();
      return cleanId === 'TSMG001' || cleanName.includes('sankarganesh');
    };

    records = records.filter(r => !isExcludedEmployee(r.employeeId, r.employee?.name));

    const validMatchedRecords = matchedRecords.filter(r => !isExcludedEmployee(r.employeeId));
    const activeEmployees = employeesList.filter(e => e.status === 'Active' && !isExcludedEmployee(e.employeeId, e.name));
    const totalEmployees = activeEmployees.length;
    const presentCount = validMatchedRecords.length;
    const uniqueEmployeesPresent = new Set(validMatchedRecords.map(r => (r.employeeId || '').toUpperCase())).size;

    // Check if the single day is a scheduled company holiday or Sunday
    let singleDayHoliday = null;
    let isSunday = false;
    if (isSingleDay) {
      singleDayHoliday = holidaysList.find(h => h.date === startDateVal) || null;
      const [sy, sm, sd] = startDateVal.split('-').map(Number);
      const dateObj = new Date(sy, sm - 1, sd);
      isSunday = dateObj.getDay() === 0;
    }

    // If it is an official company holiday or Sunday, employees without punches are NOT absent
    const isExcusedRestDay = isSingleDay && (Boolean(singleDayHoliday) || isSunday);
    const absentCount = isExcusedRestDay
      ? 0
      : (isSingleDay 
          ? Math.max(0, totalEmployees - presentCount)
          : Math.max(0, totalEmployees - uniqueEmployeesPresent));

    const workingCount = validMatchedRecords.filter(r => r.status === 'Present').length;
    const checkedOutCount = validMatchedRecords.filter(r => r.status === 'Checked Out').length;

    res.json({
      summary: {
        totalEmployees,
        presentCount,
        uniqueEmployeesPresent,
        absentCount,
        workingCount,
        checkedOutCount,
        filterDate: isSingleDay ? startDateVal : `${startDateVal} to ${endDateVal}`,
        startDate: startDateVal,
        endDate: endDateVal,
        isSingleDay,
        isHoliday: Boolean(singleDayHoliday),
        holiday: singleDayHoliday,
        isSunday,
        isExcusedRestDay
      },
      holidays: holidaysList,
      records
    });
  } catch (error) {
    console.error('Admin Attendance Fetch Error:', error);
    res.status(500).json({ message: 'Server error fetching admin attendance data: ' + error.message });
  }
};

/**
 * @desc    Stream Attendance Check-In Photo (Secure Access)
 * @route   GET /api/attendance/photo/:attendanceId
 * @access  Private (Owner Employee or Admin)
 */
export const getAttendancePhoto = async (req, res) => {
  try {
    const { attendanceId } = req.params;
    const attendance = await Attendance.findById(attendanceId);

    if (!attendance) {
      return res.status(404).json({ message: 'Attendance record not found.' });
    }

    const { stream, contentType } = await getPhotoStream(attendance);
    res.setHeader('Content-Type', contentType || 'image/jpeg');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    stream.pipe(res);
  } catch (error) {
    console.warn('Photo Stream Notice:', error.message);
    const fallbackSvg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="600" height="450" viewBox="0 0 600 450" fill="#0f172a">
        <rect width="600" height="450" rx="16" fill="#0f172a"/>
        <circle cx="300" cy="180" r="48" fill="#1e293b"/>
        <path d="M280 180a20 20 0 1 0 40 0 20 20 0 1 0-40 0zm20 30c-26 0-48 16-48 36v14h96v-14c0-20-22-36-48-36z" fill="#64748b"/>
        <text x="300" y="290" text-anchor="middle" font-family="system-ui, sans-serif" font-size="16" font-weight="bold" fill="#94a3b8">Photo Evidence Not Available</text>
        <text x="300" y="318" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" fill="#64748b">Check-in was recorded without uploaded photo</text>
      </svg>
    `.trim();
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'no-cache');
    return res.status(200).send(fallbackSvg);
  }
};

/**
 * @desc    Manually Trigger Auto Check-Out (Admin only)
 * @route   POST /api/attendance/auto-checkout
 * @access  Private (Admin Only)
 */
export const triggerAutoCheckOut = async (req, res) => {
  try {
    const { performAutoCheckOut } = await import('../services/autoCheckoutCron.js');
    const result = await performAutoCheckOut();
    res.json({
      success: true,
      message: result.message || 'Auto check-out completed',
      details: result
    });
  } catch (error) {
    console.error('Trigger Auto Check-Out Error:', error);
    res.status(500).json({ message: 'Error executing auto check-out: ' + error.message });
  }
};

/**
 * @desc    Submit Missed Attendance / Regularization Request
 * @route   POST /api/attendance/regularization-request
 * @access  Private (Employee)
 */
export const submitRegularizationRequest = async (req, res) => {
  try {
    const emp = await findEmployeeFromUser(req.user);
    if (!emp) {
      return res.status(404).json({ message: 'Employee profile not found.' });
    }

    const { date, checkInTime, checkOutTime, reason, explanation } = req.body;

    if (!date) {
      return res.status(400).json({ message: 'Please specify the date for which attendance was missed.' });
    }

    // Verify date is not in future
    const todayStr = new Date().toISOString().split('T')[0];
    if (date > todayStr) {
      return res.status(400).json({ message: 'Cannot request attendance regularization for future dates.' });
    }

    // Check if attendance already exists and completed
    const existingAttendance = await Attendance.findOne({ employeeId: emp.employeeId, date });
    if (existingAttendance && existingAttendance.status === 'Checked Out' && !existingAttendance.isRegularized) {
      return res.status(400).json({ message: 'Attendance for this date is already recorded and completed.' });
    }

    // Check if a Pending request already exists for this date
    const pendingRequest = await AttendanceRequest.findOne({
      employeeId: emp.employeeId,
      date,
      status: 'Pending'
    });
    if (pendingRequest) {
      return res.status(400).json({ message: 'A regularization request for this date is already pending admin review.' });
    }

    const newRequest = await AttendanceRequest.create({
      employeeId: emp.employeeId,
      employee: emp._id,
      department: emp.department || 'General',
      date,
      checkInTime: checkInTime || '09:30 AM',
      checkOutTime: checkOutTime || '06:30 PM',
      reason: reason || 'Forgot to punch in',
      explanation: (explanation || '').trim(),
      status: 'Pending'
    });

    res.status(201).json({
      success: true,
      message: `Missed attendance request for ${date} submitted for Admin review.`,
      request: newRequest
    });
  } catch (error) {
    console.error('Submit Regularization Request Error:', error);
    res.status(500).json({ message: 'Server error submitting regularization request: ' + error.message });
  }
};

/**
 * @desc    Get Missed Attendance Requests for Logged-In Employee
 * @route   GET /api/attendance/my-regularization-requests
 * @access  Private (Employee)
 */
export const getMyRegularizationRequests = async (req, res) => {
  try {
    const emp = await findEmployeeFromUser(req.user);
    if (!emp) {
      return res.status(404).json({ message: 'Employee profile not found.' });
    }

    const requests = await AttendanceRequest.find({ employeeId: emp.employeeId })
      .sort({ createdAt: -1 })
      .lean();

    res.json(requests);
  } catch (error) {
    console.error('Get My Regularization Requests Error:', error);
    res.status(500).json({ message: 'Server error fetching regularization requests.' });
  }
};

/**
 * @desc    Get All Regularization Requests for Admin
 * @route   GET /api/attendance/admin/regularization-requests
 * @access  Private (Admin Only)
 */
export const getAdminRegularizationRequests = async (req, res) => {
  try {
    const { status, search, department } = req.query;

    const query = {};
    if (status && status !== 'All') {
      query.status = status;
    }
    if (department && department !== 'All') {
      query.department = department;
    }

    const [requestsRaw, employeesList] = await Promise.all([
      AttendanceRequest.find(query).sort({ createdAt: -1 }).lean(),
      Employee.find({}).select('name employeeId department designation profilePhoto').lean()
    ]);

    const empMap = new Map();
    for (const e of employeesList) {
      empMap.set(String(e._id), e);
      if (e.employeeId) empMap.set(e.employeeId.toUpperCase(), e);
    }

    let requests = requestsRaw.map(r => {
      const emp = empMap.get(String(r.employee)) || empMap.get((r.employeeId || '').toUpperCase()) || null;
      return {
        ...r,
        employee: emp ? {
          _id: emp._id,
          name: emp.name,
          employeeId: emp.employeeId,
          department: emp.department,
          designation: emp.designation,
          profilePhoto: emp.profilePhoto
        } : null
      };
    });

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      requests = requests.filter(r =>
        (r.employeeId && r.employeeId.toLowerCase().includes(q)) ||
        (r.employee?.name && r.employee.name.toLowerCase().includes(q)) ||
        (r.reason && r.reason.toLowerCase().includes(q)) ||
        (r.date && r.date.includes(q))
      );
    }

    const allRequests = await AttendanceRequest.find({}).select('status').lean();
    const summary = {
      totalCount: allRequests.length,
      pendingCount: allRequests.filter(r => r.status === 'Pending').length,
      approvedCount: allRequests.filter(r => r.status === 'Approved').length,
      rejectedCount: allRequests.filter(r => r.status === 'Rejected').length
    };

    res.json({
      summary,
      requests
    });
  } catch (error) {
    console.error('Get Admin Regularization Requests Error:', error);
    res.status(500).json({ message: 'Server error fetching regularization requests: ' + error.message });
  }
};

/**
 * Helper to parse time string on a given YYYY-MM-DD date
 */
const parseTimeOnDate = (dateStr, timeStr, defaultHours = 9, defaultMinutes = 30) => {
  try {
    let hours = defaultHours;
    let minutes = defaultMinutes;
    if (timeStr && typeof timeStr === 'string') {
      const isPM = /pm/i.test(timeStr);
      const isAM = /am/i.test(timeStr);
      const clean = timeStr.replace(/[^0-9:]/g, '');
      const parts = clean.split(':').map(Number);
      if (parts.length >= 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
        hours = parts[0];
        minutes = parts[1];
        if (isPM && hours < 12) hours += 12;
        if (isAM && hours === 12) hours = 0;
      }
    }
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d, hours, minutes, 0, 0);
  } catch (e) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d, defaultHours, defaultMinutes, 0, 0);
  }
};

/**
 * @desc    Approve or Reject Missed Attendance Request
 * @route   PUT /api/attendance/admin/regularization-requests/:id
 * @access  Private (Admin Only)
 */
export const reviewRegularizationRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, adminRemarks } = req.body;

    if (!['Approved', 'Rejected'].includes(status)) {
      return res.status(400).json({ message: "Status must be 'Approved' or 'Rejected'." });
    }

    const request = await AttendanceRequest.findById(id);
    if (!request) {
      return res.status(404).json({ message: 'Regularization request not found.' });
    }

    request.status = status;
    request.adminRemarks = adminRemarks || '';
    request.approvedBy = req.user?._id;
    request.actionDate = new Date();

    let attendanceRecord = null;

    if (status === 'Approved') {
      const checkInDate = parseTimeOnDate(request.date, request.checkInTime, 9, 30);
      const checkOutDate = parseTimeOnDate(request.date, request.checkOutTime, 18, 30);
      const hoursStr = calculateWorkingHours(checkInDate, checkOutDate);

      // Find or create Attendance for that employee and date
      let existing = await Attendance.findOne({
        employeeId: request.employeeId,
        date: request.date
      });

      if (!existing) {
        existing = new Attendance({
          employeeId: request.employeeId,
          employee: request.employee,
          department: request.department,
          date: request.date,
          checkIn: checkInDate,
          checkOut: checkOutDate,
          workingHours: hoursStr || '9h 0m',
          status: 'Checked Out',
          isRegularized: true,
          regularizationReason: request.reason + (request.explanation ? `: ${request.explanation}` : ''),
          regularizedBy: req.user?._id,
          checkInPhoto: {
            fileName: 'Regularized_By_Admin',
            driveUrl: '',
            uploadedAt: new Date()
          }
        });
      } else {
        existing.checkIn = existing.checkIn || checkInDate;
        existing.checkOut = checkOutDate;
        existing.workingHours = hoursStr || existing.workingHours || '9h 0m';
        existing.status = 'Checked Out';
        existing.isRegularized = true;
        existing.regularizationReason = request.reason + (request.explanation ? `: ${request.explanation}` : '');
        existing.regularizedBy = req.user?._id;
        if (!existing.checkInPhoto || !existing.checkInPhoto.fileName) {
          existing.checkInPhoto = {
            fileName: 'Regularized_By_Admin',
            driveUrl: '',
            uploadedAt: new Date()
          };
        }
      }

      await existing.save();
      attendanceRecord = existing;
    }

    await request.save();

    res.json({
      success: true,
      message: `Missed attendance request for ${request.date} successfully ${status.toLowerCase()}!`,
      request,
      attendance: attendanceRecord
    });
  } catch (error) {
    console.error('Review Regularization Request Error:', error);
    res.status(500).json({ message: 'Server error reviewing regularization request: ' + error.message });
  }
};

/**
 * Helper: Extract Employee ID from QR URL, raw ID, query param, or JSON token.
 */
const extractStaffIdFromQrToken = (rawInput = '') => {
  const text = String(rawInput || '').trim();
  if (!text) return '';

  // Try JSON payload first
  if (text.startsWith('{') && text.endsWith('}')) {
    try {
      const parsed = JSON.parse(text);
      const val = parsed.staff_id || parsed.employeeId || parsed.id;
      if (val) return String(val).trim();
    } catch {
      // fall through
    }
  }

  let clean = text;
  try {
    clean = decodeURIComponent(clean);
  } catch {
    // keep raw if malformed URI
  }

  if (clean.includes('/verify/')) {
    clean = clean.split('/verify/')[1] || clean;
  }

  // Extract query param id/employeeId/staff_id if present
  if (clean.includes('?')) {
    const [beforeQ, queryStr] = clean.split('?');
    const params = new URLSearchParams(queryStr.split('#')[0]);
    const paramId = params.get('staff_id') || params.get('employeeId') || params.get('id');
    if (paramId) return paramId.trim();
    clean = beforeQ;
  }

  clean = clean.split('#')[0].replace(/^\/+|\/+$/g, '').trim();
  if (clean.includes('/')) {
    const segs = clean.split('/').filter(Boolean);
    clean = segs[segs.length - 1] || clean;
  }
  return clean.trim();
};

const getIstTodayDateStr = () =>
  new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

/**
 * @desc    Step 1 Kiosk QR Guard — Verify staff ID & check if already checked in today
 * @route   POST /api/attendance/kiosk/verify-qr
 * @access  Kiosk API Key or Admin
 */
export const kioskVerifyQr = async (req, res) => {
  try {
    const rawToken =
      req.body?.qrToken ||
      req.body?.qr_token ||
      req.body?.staff_id ||
      req.body?.employeeId ||
      '';

    const extractedId = extractStaffIdFromQrToken(rawToken);
    if (!extractedId) {
      return res.status(400).json({
        success: false,
        status: 'invalid_qr',
        message: 'Could not extract Employee ID from QR code.'
      });
    }

    const safeIdRegex = new RegExp(`^${extractedId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    const emp = await Employee.findOne({ employeeId: safeIdRegex })
      .select('name employeeId department designation status profilePhoto')
      .lean();

    if (!emp) {
      return res.status(404).json({
        success: false,
        status: 'not_found',
        message: `Employee "${extractedId}" not found in EMS.`
      });
    }

    if (emp.status !== 'Active') {
      return res.status(403).json({
        success: false,
        status: 'inactive',
        message: `${emp.name} (${emp.employeeId}) is marked ${emp.status}.`
      });
    }

    const dateStr =
      req.body?.date && /^\d{4}-\d{2}-\d{2}$/.test(req.body.date)
        ? req.body.date
        : getIstTodayDateStr();

    const existing = await Attendance.findOne({
      employeeId: emp.employeeId,
      date: dateStr
    }).lean();

    if (existing) {
      return res.json({
        success: false,
        status: 'duplicate',
        alreadyCheckedIn: true,
        message: `${emp.name} is already checked in today.`,
        date: dateStr,
        employee: emp,
        attendance: existing
      });
    }

    return res.json({
      success: true,
      status: 'verified',
      alreadyCheckedIn: false,
      message: `${emp.name} verified. Proceed to selfie capture.`,
      date: dateStr,
      employee: emp
    });
  } catch (error) {
    console.error('Kiosk Verify QR Error:', error);
    res.status(500).json({ success: false, message: 'Failed to verify QR: ' + error.message });
  }
};

/**
 * @desc    Step 2 Kiosk Check-In & Sync (Deduplicated Drive + SHA-256 hash + DB Unique Guard)
 * @route   POST /api/attendance/kiosk/checkin | POST /api/attendance/sync
 * @access  Kiosk API Key or Admin
 */
export const kioskCheckInSync = async (req, res) => {
  try {
    const rawStaff =
      req.body?.staff_id ||
      req.body?.employeeId ||
      req.body?.qrToken ||
      '';
    const extractedId = extractStaffIdFromQrToken(rawStaff);

    if (!extractedId) {
      return res.status(400).json({ success: false, message: 'staff_id or employeeId is required.' });
    }

    const safeIdRegex = new RegExp(`^${extractedId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    const emp = await Employee.findOne({ employeeId: safeIdRegex });
    if (!emp) {
      return res.status(404).json({ success: false, message: `Employee "${extractedId}" not found.` });
    }
    if (emp.status !== 'Active') {
      return res.status(403).json({ success: false, message: `${emp.name} is ${emp.status}.` });
    }

    const dateStr =
      req.body?.date && /^\d{4}-\d{2}-\d{2}$/.test(req.body.date)
        ? req.body.date
        : getIstTodayDateStr();

    // Pre-Insert Duplicate Check (Layer 1)
    const existing = await Attendance.findOne({ employeeId: emp.employeeId, date: dateStr });
    if (existing) {
      return res.status(409).json({
        success: false,
        status: 'duplicate',
        alreadyCheckedIn: true,
        message: 'Already Checked In Today',
        attendance: existing
      });
    }

    // Resolve image buffer from multipart file OR base64 payload
    let imageBuffer = req.file?.buffer || null;
    let mimeType = req.file?.mimetype || 'image/jpeg';
    const base64Raw = req.body?.image_base64 || req.body?.imageBase64 || '';
    if (!imageBuffer && base64Raw) {
      const dataUriMatch = String(base64Raw).match(/^data:([^;]+);base64,(.+)$/);
      if (dataUriMatch) {
        mimeType = dataUriMatch[1] || 'image/jpeg';
        imageBuffer = Buffer.from(dataUriMatch[2], 'base64');
      } else {
        imageBuffer = Buffer.from(String(base64Raw), 'base64');
      }
    }

    // Compute SHA-256 hash (Layer 3)
    const imageHash =
      req.body?.image_hash ||
      (imageBuffer ? crypto.createHash('sha256').update(imageBuffer).digest('hex') : '');

    if (imageHash) {
      const duplicatePhoto = await Attendance.findOne({ date: dateStr, imageHash }).lean();
      if (duplicatePhoto) {
        return res.status(409).json({
          success: false,
          status: 'duplicate_hash',
          message: 'Duplicate selfie image detected for today.',
          existingEmployeeId: duplicatePhoto.employeeId
        });
      }
    }

    const locationTag = String(req.body?.location_tag || req.body?.locationTag || 'Main Office Reception (Kiosk)').trim();
    const canonicalFileName = `${emp.employeeId}_${dateStr}.jpg`;

    // Determine timestamp for checkIn
    let checkInDate = new Date();
    if (req.body?.check_in_time && /^\d{2}:\d{2}(:\d{2})?$/.test(req.body.check_in_time.trim())) {
      const t = req.body.check_in_time.trim().length === 5
        ? `${req.body.check_in_time.trim()}:00`
        : req.body.check_in_time.trim();
      const parsed = new Date(`${dateStr}T${t}+05:30`);
      if (!isNaN(parsed.getTime())) checkInDate = parsed;
    }

    let photoInfo = {
      fileId: req.body?.drive_file_id || null,
      fileName: canonicalFileName,
      driveUrl: req.body?.drive_view_link || req.body?.driveUrl || '',
      localPath: null,
      uploadedAt: new Date()
    };
    let driveStatus = req.body?.drive_status || (photoInfo.driveUrl ? 'uploaded' : 'local_only');

    // Upload to Google Drive with deduplication if bridge did not already supply Drive info
    if (imageBuffer && !photoInfo.driveUrl) {
      try {
        const uploadRes = await uploadCheckInPhoto({
          fileBuffer: imageBuffer,
          fileName: canonicalFileName,
          mimeType,
          department: emp.department || 'General',
          employeeId: emp.employeeId,
          employeeName: emp.name,
          dateStr
        });
        photoInfo.fileId = uploadRes.fileId;
        photoInfo.fileName = uploadRes.fileName;
        photoInfo.driveUrl = uploadRes.driveUrl;
        driveStatus = uploadRes.driveStatus || (uploadRes.deduplicated ? 'deduplicated' : 'uploaded');
      } catch (driveErr) {
        console.warn('Kiosk Drive upload fallback to local disk:', driveErr.message);
        const dir = path.join(process.cwd(), 'uploads', 'attendance');
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        const diskPath = path.join(dir, canonicalFileName);
        fs.writeFileSync(diskPath, imageBuffer);
        photoInfo.localPath = diskPath;
        photoInfo.driveUrl = `/uploads/attendance/${canonicalFileName}`;
        driveStatus = 'local_only';
      }
    }

    const source = req.body?.source || (req.isKioskClient ? 'esp32_kiosk' : 'webcam_kiosk');

    const newAttendance = await Attendance.create({
      employeeId: emp.employeeId,
      employee: emp._id,
      department: emp.department || 'General',
      date: dateStr,
      checkIn: checkInDate,
      checkInPhoto: photoInfo,
      location: { address: locationTag },
      kioskLocationTag: locationTag,
      imageHash,
      source,
      driveStatus,
      status: 'Present'
    });

    return res.status(201).json({
      success: true,
      status: 'checked_in',
      driveStatus,
      message: `${emp.name} (${emp.employeeId}) checked in via Kiosk.`,
      employee: {
        _id: emp._id,
        employeeId: emp.employeeId,
        name: emp.name,
        department: emp.department,
        designation: emp.designation
      },
      attendance: newAttendance
    });
  } catch (error) {
    console.error('Kiosk Check-In Sync Error:', error);
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        status: 'duplicate',
        alreadyCheckedIn: true,
        message: 'Already Checked In Today (Unique DB constraint)'
      });
    }
    res.status(500).json({ success: false, message: 'Kiosk check-in failed: ' + error.message });
  }
};

const DEFAULT_KIOSK_CONFIG = {
  esp32Ip: '10.41.152.139',
  localBridgeUrl: 'http://localhost:8000',
  locationTag: 'Main Office Reception',
  googleDriveMode: 'ems_native_drive',
  appsScriptUrl: '',
  driveFolderId: '',
  kioskApiKey: ''
};

/**
 * @desc    Get ESP32 Kiosk & Drive Configuration (auto-generates API key if empty)
 * @route   GET /api/attendance/kiosk/config
 * @access  Private (Admin)
 */
export const getKioskConfig = async (req, res) => {
  try {
    let setting = await SystemSetting.findOne({ key: 'esp32_kiosk_config' });
    if (!setting) {
      const generatedKey = `smk_${crypto.randomBytes(18).toString('hex')}`;
      setting = await SystemSetting.create({
        key: 'esp32_kiosk_config',
        value: { ...DEFAULT_KIOSK_CONFIG, kioskApiKey: generatedKey },
        description: 'ESP32-CAM Smart Attendance Kiosk configuration & API key'
      });
    } else if (!setting.value?.kioskApiKey) {
      setting.value = {
        ...DEFAULT_KIOSK_CONFIG,
        ...(setting.value || {}),
        kioskApiKey: `smk_${crypto.randomBytes(18).toString('hex')}`
      };
      setting.markModified('value');
      await setting.save();
    }

    res.json({ success: true, config: { ...DEFAULT_KIOSK_CONFIG, ...(setting.value || {}) } });
  } catch (error) {
    console.error('Get Kiosk Config Error:', error);
    res.status(500).json({ message: 'Failed to load Kiosk config: ' + error.message });
  }
};

/**
 * @desc    Update ESP32 Kiosk & Drive Configuration
 * @route   PUT /api/attendance/kiosk/config
 * @access  Private (Admin)
 */
export const updateKioskConfig = async (req, res) => {
  try {
    const existing = await SystemSetting.findOne({ key: 'esp32_kiosk_config' });
    const prevVal = existing?.value || DEFAULT_KIOSK_CONFIG;

    const nextKey = req.body?.regenerateKey
      ? `smk_${crypto.randomBytes(18).toString('hex')}`
      : (req.body?.kioskApiKey?.trim() || prevVal.kioskApiKey || `smk_${crypto.randomBytes(18).toString('hex')}`);

    const updatedVal = {
      ...DEFAULT_KIOSK_CONFIG,
      ...prevVal,
      esp32Ip: String(req.body?.esp32Ip ?? prevVal.esp32Ip).trim(),
      localBridgeUrl: String(req.body?.localBridgeUrl ?? prevVal.localBridgeUrl).trim().replace(/\/+$/, ''),
      locationTag: String(req.body?.locationTag ?? prevVal.locationTag).trim(),
      googleDriveMode: String(req.body?.googleDriveMode ?? prevVal.googleDriveMode).trim(),
      appsScriptUrl: String(req.body?.appsScriptUrl ?? prevVal.appsScriptUrl).trim(),
      driveFolderId: String(req.body?.driveFolderId ?? prevVal.driveFolderId).trim(),
      kioskApiKey: nextKey
    };

    const setting = await SystemSetting.findOneAndUpdate(
      { key: 'esp32_kiosk_config' },
      {
        value: updatedVal,
        description: 'ESP32-CAM Smart Attendance Kiosk configuration & API key'
      },
      { upsert: true, new: true }
    );

    res.json({ success: true, message: 'Kiosk settings saved.', config: setting.value });
  } catch (error) {
    console.error('Update Kiosk Config Error:', error);
    res.status(500).json({ message: 'Failed to update Kiosk config: ' + error.message });
  }
};
