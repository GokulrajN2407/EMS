import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import Welder from '../models/Welder.js';
import WelderAttendance from '../models/WelderAttendance.js';
import WelderAdvance from '../models/WelderAdvance.js';
import SystemSetting from '../models/SystemSetting.js';
import { streamWelderPayoutPDF } from '../utils/welderPdfReport.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const WELDERS_UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'welders');
if (!fs.existsSync(WELDERS_UPLOAD_DIR)) {
  fs.mkdirSync(WELDERS_UPLOAD_DIR, { recursive: true });
}

const WEEK_SETTING_KEY = 'welder_week_cycle';

const normalizePhoneId = (val) => {
  const digits = String(val || '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.length > 10 ? digits.slice(-10) : digits;
};

const toNumOrNull = (v) => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

// Middleware for welder-only self-service JWT auth
export const protectWelder = async (req, res, next) => {
  try {
    let token = '';
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    }
    if (!token) {
      return res.status(401).json({ success: false, message: 'Please log in with your phone number.' });
    }
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (!decoded || decoded.role !== 'welder' || !decoded.id) {
      return res.status(401).json({ success: false, message: 'Invalid welder session. Please log in again.' });
    }
    const welder = await Welder.findById(decoded.id).lean();
    if (!welder || !welder.isActive) {
      return res.status(401).json({ success: false, message: 'Welder account not found or inactive.' });
    }
    req.welder = welder;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Session expired. Please log in again.' });
  }
};

// POST /api/welders/auth/login (Public — login with phone number & password)
export const welderLogin = async (req, res) => {
  try {
    const rawId = req.body?.loginId || req.body?.phone || '';
    const password = String(req.body?.password || '');
    const loginId = normalizePhoneId(rawId);

    if (!loginId || !password) {
      return res.status(400).json({ success: false, message: 'Phone number and password are required.' });
    }

    const welder = await Welder.findOne({
      $or: [{ loginId }, { phone: loginId }, { phone: String(rawId).trim() }]
    }).select('+passwordHash');

    if (!welder) {
      return res.status(401).json({ success: false, message: 'No welder found with this phone number.' });
    }
    if (!welder.isActive) {
      return res.status(403).json({ success: false, message: 'This welder account is inactive. Contact admin.' });
    }
    if (!welder.passwordHash) {
      return res.status(403).json({ success: false, message: 'Login password not set yet. Ask admin to set your password.' });
    }

    const ok = await bcrypt.compare(password, welder.passwordHash);
    if (!ok) {
      return res.status(401).json({ success: false, message: 'Incorrect password. Please try again.' });
    }

    welder.lastLoginAt = new Date();
    if (!welder.loginId) welder.loginId = loginId;
    await welder.save();

    const token = jwt.sign(
      { id: welder._id, role: 'welder', loginId: welder.loginId },
      process.env.JWT_SECRET,
      { expiresIn: '30d' }
    );

    res.json({
      success: true,
      token,
      welder: {
        _id: welder._id,
        name: welder.name,
        nameTamil: welder.nameTamil || '',
        phone: welder.phone,
        loginId: welder.loginId,
        defaultDailyWage: welder.defaultDailyWage
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Login failed', error: err.message });
  }
};

// GET /api/welders/self/today
export const getWelderToday = async (req, res) => {
  try {
    const today = getTodayIST();
    const [todayRecord, recent] = await Promise.all([
      WelderAttendance.findOne({ welderId: req.welder._id, date: today }).lean(),
      WelderAttendance.find({ welderId: req.welder._id }).sort({ date: -1 }).limit(7).lean()
    ]);
    res.json({
      success: true,
      today,
      welder: req.welder,
      attendance: todayRecord || null,
      recent
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load today attendance', error: err.message });
  }
};

// POST /api/welders/self/check-in (multipart/form-data: photo, lat, lng, address)
export const welderCheckIn = async (req, res) => {
  try {
    const today = getTodayIST();
    const file = req.files?.photo?.[0] || req.file || null;
    if (!file) {
      return res.status(400).json({ success: false, message: 'Check-In photo is required.' });
    }
    const photoUrl = `/uploads/welders/${file.filename}`;
    const lat = toNumOrNull(req.body?.lat);
    const lng = toNumOrNull(req.body?.lng);
    const address = String(req.body?.address || '').trim();

    const existing = await WelderAttendance.findOne({ welderId: req.welder._id, date: today });
    if (existing?.checkInAt) {
      if (file.path && fs.existsSync(file.path)) fs.unlinkSync(file.path);
      return res.status(400).json({ success: false, message: 'You have already checked in today.' });
    }

    const now = new Date();
    const wage = Number(existing?.dailyAmount || 0) > 0
      ? Number(existing.dailyAmount)
      : Math.max(0, Number(req.welder.defaultDailyWage || 0));

    const doc = await WelderAttendance.findOneAndUpdate(
      { welderId: req.welder._id, date: today },
      {
        $set: {
          status: existing?.status || 'Present',
          dailyAmount: wage,
          photoUrl: existing?.photoUrl || photoUrl,
          checkInAt: now,
          checkInPhotoUrl: photoUrl,
          checkInLat: lat,
          checkInLng: lng,
          checkInAddress: address,
          source: 'welder',
          markedByName: existing?.markedByName || `${req.welder.name} (Self)`
        }
      },
      { upsert: true, new: true }
    );

    res.json({ success: true, attendance: doc, message: 'Check-In recorded successfully!' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Check-In failed', error: err.message });
  }
};

// POST /api/welders/self/check-out (multipart/form-data: photo, lat, lng, address)
export const welderCheckOut = async (req, res) => {
  try {
    const today = getTodayIST();
    const file = req.files?.photo?.[0] || req.file || null;
    if (!file) {
      return res.status(400).json({ success: false, message: 'Check-Out photo is required.' });
    }
    const photoUrl = `/uploads/welders/${file.filename}`;
    const lat = toNumOrNull(req.body?.lat);
    const lng = toNumOrNull(req.body?.lng);
    const address = String(req.body?.address || '').trim();

    const existing = await WelderAttendance.findOne({ welderId: req.welder._id, date: today });
    if (!existing?.checkInAt) {
      if (file.path && fs.existsSync(file.path)) fs.unlinkSync(file.path);
      return res.status(400).json({ success: false, message: 'Please Check-In first before checking out.' });
    }
    if (existing?.checkOutAt) {
      if (file.path && fs.existsSync(file.path)) fs.unlinkSync(file.path);
      return res.status(400).json({ success: false, message: 'You have already checked out today.' });
    }

    const now = new Date();
    const workingMinutes = Math.max(0, Math.round((now.getTime() - new Date(existing.checkInAt).getTime()) / 60000));

    existing.checkOutAt = now;
    existing.checkOutPhotoUrl = photoUrl;
    existing.checkOutLat = lat;
    existing.checkOutLng = lng;
    existing.checkOutAddress = address;
    existing.workingMinutes = workingMinutes;
    if (!existing.photoUrl2) existing.photoUrl2 = photoUrl;
    // NOTE: Do NOT automatically change status (Present/Half Day) — admin controls status manually.
    await existing.save();

    res.json({ success: true, attendance: existing, message: 'Check-Out recorded successfully!' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Check-Out failed', error: err.message });
  }
};

// POST /api/welders/self/stove-photo  (multipart: photo + optional note)
export const welderUploadStovePhoto = async (req, res) => {
  try {
    const today = getTodayIST();
    const file = req.files?.photo?.[0] || req.file || null;
    if (!file) {
      return res.status(400).json({ success: false, message: 'Stove work photo is required.' });
    }
    const stovePhotoUrl = `/uploads/welders/${file.filename}`;
    const stoveModel = String(req.body?.stoveModel || '').trim();
    const stoveNote = String(req.body?.note || '').trim();

    let existing = await WelderAttendance.findOne({ welderId: req.welder._id, date: today });
    if (!existing) {
      existing = new WelderAttendance({
        welderId: req.welder._id,
        date: today,
        status: 'Present',
        dailyAmount: Number(req.welder.defaultDailyWage || 0),
        photoUrl2: stovePhotoUrl,
        stoveModel,
        notes: stoveNote
      });
    } else {
      existing.photoUrl2 = stovePhotoUrl;
      if (stoveModel) existing.stoveModel = stoveModel;
      if (stoveNote) existing.notes = stoveNote;
    }

    await existing.save();
    res.json({ success: true, attendance: existing, message: 'Stove photo saved!' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to save stove photo', error: err.message });
  }
};

const toISODate = (d) => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getTodayIST = () => {
  const now = new Date();
  const ist = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  return toISODate(ist);
};

// Given any YYYY-MM-DD date, return the Saturday (weekEnd) on or after that date
const getSaturdayForDate = (dateStr) => {
  const [y, m, d] = String(dateStr || getTodayIST()).split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const day = dt.getDay(); // 0=Sun .. 6=Sat
  const diffToSat = (6 - day + 7) % 7;
  dt.setDate(dt.getDate() + diffToSat);
  return toISODate(dt);
};

// Given any YYYY-MM-DD date, return the Friday on or after that date (for Sat -> Fri cycle)
const getFridayForDate = (dateStr) => {
  const [y, m, d] = String(dateStr || getTodayIST()).split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const day = dt.getDay(); // 0=Sun .. 5=Fri .. 6=Sat
  const diffToFri = (5 - day + 7) % 7;
  dt.setDate(dt.getDate() + diffToFri);
  return toISODate(dt);
};

// Given any YYYY-MM-DD date, return the Sunday on or after that date (for Mon -> Sun cycle)
const getSundayForDate = (dateStr) => {
  const [y, m, d] = String(dateStr || getTodayIST()).split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const day = dt.getDay(); // 0=Sun .. 6=Sat
  const diffToSun = day === 0 ? 0 : 7 - day;
  dt.setDate(dt.getDate() + diffToSun);
  return toISODate(dt);
};

// Helper: is an advance entry a separate Big Advance / Opening Balance (NOT a weekly cash deduction)?
const isBigAdvanceDoc = (a) =>
  a?.entryType === 'big_advance' ||
  a?.entryType === 'opening_balance' ||
  a?.entryType === 'big_advance_repayment';
const getSignedAdvanceAmount = (a) =>
  a?.entryType === 'big_advance_repayment'
    ? -Math.abs(Number(a?.amount || 0))
    : Number(a?.amount || 0);

// Given a weekEnd YYYY-MM-DD and cycle ('sat-fri' | 'mon-sun' | 'mon-sat' | 'sun-sat'), return array of dates
const getWeekDates = (weekEndStr, cycle = 'sat-fri') => {
  const isSatFri = cycle === 'sat-fri';
  const isMonSun = cycle === 'mon-sun';
  const endStr = isSatFri
    ? getFridayForDate(weekEndStr)
    : isMonSun
    ? getSundayForDate(weekEndStr)
    : getSaturdayForDate(weekEndStr);
  const [y, m, d] = endStr.split('-').map(Number);
  const endDate = new Date(y, (m || 1) - 1, d || 1);
  const totalDays = cycle === 'mon-sat' ? 6 : 7;
  const dates = [];
  for (let i = totalDays - 1; i >= 0; i--) {
    const cur = new Date(endDate);
    cur.setDate(endDate.getDate() - i);
    const label = cur.toLocaleDateString('en-US', { weekday: 'short' });
    const isHoliday = (isSatFri || isMonSun) && cur.getDay() === 0; // Sunday marked holiday/off
    dates.push({ date: toISODate(cur), label, isHoliday });
  }
  return {
    weekStart: dates[0].date,
    weekEnd: dates[dates.length - 1].date,
    days: dates
  };
};

const VALID_CYCLES = ['sat-fri', 'mon-sun', 'mon-sat', 'sun-sat'];

const readStoredCycle = async () => {
  const doc = await SystemSetting.findOne({ key: WEEK_SETTING_KEY }).lean();
  return VALID_CYCLES.includes(doc?.value) ? doc.value : 'mon-sun';
};

// GET /api/welders/settings
export const getWeekSettings = async (req, res) => {
  try {
    const cycle = await readStoredCycle();
    res.json({ success: true, cycle });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load week settings', error: err.message });
  }
};

// PUT /api/welders/settings
export const updateWeekSettings = async (req, res) => {
  try {
    const raw = req.body?.cycle;
    const cycle = VALID_CYCLES.includes(raw) ? raw : 'mon-sun';
    await SystemSetting.findOneAndUpdate(
      { key: WEEK_SETTING_KEY },
      { $set: { value: cycle } },
      { upsert: true, new: true }
    );
    const label =
      cycle === 'sat-fri'
        ? 'Saturday – Friday (Sunday Holiday)'
        : cycle === 'mon-sun'
        ? 'Monday – Sunday (Excel Cycle)'
        : cycle === 'sun-sat'
        ? 'Sunday – Saturday'
        : 'Monday – Saturday';
    res.json({ success: true, cycle, message: `Week cycle updated to ${label}` });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update week settings', error: err.message });
  }
};

// GET /api/welders
export const getWelders = async (req, res) => {
  try {
    const includeInactive = req.query.includeInactive === 'true';
    const filter = includeInactive ? {} : { isActive: true };
    const weldersRaw = await Welder.find(filter).select('+passwordHash').sort({ isActive: -1, name: 1 }).lean();
    const welders = weldersRaw.map(({ passwordHash, ...rest }) => ({
      ...rest,
      hasPassword: Boolean(passwordHash)
    }));
    res.json({ success: true, welders });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load welders', error: err.message });
  }
};

// POST /api/welders
export const createWelder = async (req, res) => {
  try {
    const { name, phone = '', defaultDailyWage = 0, notes = '', password = '' } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'Welder name is required.' });
    }
    const cleanPhone = String(phone || '').trim();
    const loginId = normalizePhoneId(cleanPhone) || undefined;
    if (loginId) {
      const exists = await Welder.findOne({ loginId }).lean();
      if (exists) {
        return res.status(400).json({ message: `Phone login ID ${loginId} is already assigned to ${exists.name}.` });
      }
    }
    let passwordHash = '';
    if (password && String(password).trim().length >= 4) {
      passwordHash = await bcrypt.hash(String(password).trim(), 10);
    }
    const welder = await Welder.create({
      name: String(name).trim(),
      phone: cleanPhone,
      loginId,
      passwordHash,
      defaultDailyWage: Math.max(0, Number(defaultDailyWage) || 0),
      notes: String(notes || '').trim(),
      isActive: true,
      createdBy: req.user?._id || null,
      createdByName: req.user?.name || req.user?.employeeId || 'Admin'
    });
    const out = welder.toObject();
    delete out.passwordHash;
    out.hasPassword = Boolean(passwordHash);
    res.status(201).json({ success: true, welder: out, message: 'Welder added successfully!' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to add welder', error: err.message });
  }
};

// PUT /api/welders/:id
export const updateWelder = async (req, res) => {
  try {
    const welder = await Welder.findById(req.params.id).select('+passwordHash');
    if (!welder) return res.status(404).json({ message: 'Welder not found.' });

    const { name, phone, defaultDailyWage, notes, isActive } = req.body || {};
    if (name !== undefined && String(name).trim()) welder.name = String(name).trim();
    if (phone !== undefined) {
      const cleanPhone = String(phone || '').trim();
      welder.phone = cleanPhone;
      const newLoginId = normalizePhoneId(cleanPhone);
      if (newLoginId && newLoginId !== welder.loginId) {
        const dup = await Welder.findOne({ loginId: newLoginId, _id: { $ne: welder._id } }).lean();
        if (dup) {
          return res.status(400).json({ message: `Phone login ID ${newLoginId} is already assigned to ${dup.name}.` });
        }
        welder.loginId = newLoginId;
      }
    }
    if (defaultDailyWage !== undefined) welder.defaultDailyWage = Math.max(0, Number(defaultDailyWage) || 0);
    if (notes !== undefined) welder.notes = String(notes || '').trim();
    if (isActive !== undefined) welder.isActive = Boolean(isActive);

    await welder.save();
    const out = welder.toObject();
    out.hasPassword = Boolean(out.passwordHash);
    delete out.passwordHash;
    res.json({ success: true, welder: out, message: 'Welder updated successfully!' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update welder', error: err.message });
  }
};

// PATCH /api/welders/:id/login (Admin sets/resets phone login ID & password)
export const setWelderLogin = async (req, res) => {
  try {
    const welder = await Welder.findById(req.params.id).select('+passwordHash');
    if (!welder) return res.status(404).json({ message: 'Welder not found.' });

    const rawPhone = req.body?.loginId ?? req.body?.phone ?? welder.phone;
    const loginId = normalizePhoneId(rawPhone);
    const password = String(req.body?.password || '').trim();

    if (!loginId || loginId.length < 6) {
      return res.status(400).json({ message: 'Valid phone number is required as Login ID.' });
    }
    const dup = await Welder.findOne({ loginId, _id: { $ne: welder._id } }).lean();
    if (dup) {
      return res.status(400).json({ message: `Phone number ${loginId} is already used by ${dup.name}.` });
    }
    if (password && password.length < 4) {
      return res.status(400).json({ message: 'Password must be at least 4 characters.' });
    }
    if (!password && !welder.passwordHash) {
      return res.status(400).json({ message: 'Please enter a password (minimum 4 characters).' });
    }

    welder.phone = String(rawPhone || loginId).trim();
    welder.loginId = loginId;
    if (password) {
      welder.passwordHash = await bcrypt.hash(password, 10);
    }
    await welder.save();

    res.json({
      success: true,
      welder: {
        _id: welder._id,
        name: welder.name,
        phone: welder.phone,
        loginId: welder.loginId,
        hasPassword: true
      },
      message: `Login updated for ${welder.name} (ID: ${loginId}).`
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update login credentials', error: err.message });
  }
};

// GET /api/welders/attendance?date=YYYY-MM-DD
export const getDailyAttendance = async (req, res) => {
  try {
    const date = String(req.query.date || getTodayIST()).trim();
    const [welders, records, dayAdvances] = await Promise.all([
      Welder.find({ isActive: true }).sort({ name: 1 }).lean(),
      WelderAttendance.find({ date }).lean(),
      WelderAdvance.find({ date }).sort({ createdAt: -1 }).lean()
    ]);

    const recordMap = {};
    for (const r of records) recordMap[String(r.welderId)] = r;

    const advanceMap = {};
    const pocketAdvanceMap = {};
    const otherAdvanceMap = {};
    for (const a of dayAdvances) {
      if (isBigAdvanceDoc(a)) continue; // keep big advance ledger separate from daily pocket cash
      const k = String(a.welderId);
      const amt = Number(a.amount || 0);
      advanceMap[k] = (advanceMap[k] || 0) + amt;
      if (a.source === 'daily_attendance') {
        pocketAdvanceMap[k] = (pocketAdvanceMap[k] || 0) + amt;
      } else {
        otherAdvanceMap[k] = (otherAdvanceMap[k] || 0) + amt;
      }
    }

    const rows = welders.map((w) => {
      const k = String(w._id);
      return {
        welder: w,
        attendance: recordMap[k] || null,
        dayAdvance: advanceMap[k] || 0,
        dailyPocketAdvance: pocketAdvanceMap[k] || 0,
        otherDayAdvance: otherAdvanceMap[k] || 0
      };
    });

    res.json({ success: true, date, rows, dayAdvances });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load daily attendance', error: err.message });
  }
};

// POST /api/welders/attendance (multipart/form-data with optional/required photo)
export const saveDailyAttendance = async (req, res) => {
  try {
    const { welderId, date, status, dailyAmount, notes = '', stoveModel = '', extraHours = 0, extraAmount = 0, extraRemark = '' } = req.body || {};
    if (!welderId || !mongoose.Types.ObjectId.isValid(welderId)) {
      return res.status(400).json({ message: 'Valid welder is required.' });
    }
    const cleanDate = String(date || getTodayIST()).trim();
    const cleanStatus = ['Present', 'Half Day', 'Absent'].includes(status) ? status : 'Present';

    const existing = await WelderAttendance.findOne({ welderId, date: cleanDate });
    const file1 = req.files?.photo?.[0] || req.file || null;
    const file2 = req.files?.photo2?.[0] || null;
    const uploadedPhotoUrl = file1 ? `/uploads/welders/${file1.filename}` : '';
    const uploadedPhotoUrl2 = file2 ? `/uploads/welders/${file2.filename}` : '';
    const finalPhotoUrl = uploadedPhotoUrl || existing?.photoUrl || '';
    const finalPhotoUrl2 = uploadedPhotoUrl2 || existing?.photoUrl2 || '';
    const hasSelfPhoto = Boolean(existing?.checkInPhotoUrl || existing?.checkOutPhotoUrl);

    // Enforce MANDATORY at least 1 photo for Present & Half Day
    if ((cleanStatus === 'Present' || cleanStatus === 'Half Day') && !finalPhotoUrl && !finalPhotoUrl2 && !hasSelfPhoto) {
      if (file1?.path && fs.existsSync(file1.path)) fs.unlinkSync(file1.path);
      if (file2?.path && fs.existsSync(file2.path)) fs.unlinkSync(file2.path);
      return res.status(400).json({
        message: 'Photo proof is mandatory when marking a welder Present or Half Day.'
      });
    }

    const amount = cleanStatus === 'Absent' ? 0 : Math.max(0, Number(dailyAmount) || 0);
    const cleanExtraHours = Math.max(0, Number(extraHours) || 0);
    const cleanExtraAmount = Math.max(0, Number(extraAmount) || 0);
    const actorName = req.user?.name || req.user?.employeeId || 'Admin';

    const doc = await WelderAttendance.findOneAndUpdate(
      { welderId, date: cleanDate },
      {
        $set: {
          status: cleanStatus,
          dailyAmount: amount,
          photoUrl: finalPhotoUrl,
          photoUrl2: finalPhotoUrl2,
          stoveModel: String(stoveModel || '').trim(),
          extraHours: cleanExtraHours,
          extraAmount: cleanExtraAmount,
          extraRemark: String(extraRemark || '').trim(),
          notes: String(notes || '').trim(),
          markedBy: req.user?._id || null,
          markedByName: actorName
        }
      },
      { upsert: true, new: true }
    );

    // Optional inline Daily Advance / Pocket Cash entry (e.g. ₹200 given today)
    // Kept separate from manual emergency/big advances via source='daily_attendance'
    let syncedPocketAdvance = undefined;
    if (req.body?.dailyAdvance !== undefined) {
      const advAmt = Math.max(0, Number(req.body.dailyAdvance) || 0);
      const existingPocket = await WelderAdvance.findOne({
        welderId,
        date: cleanDate,
        source: 'daily_attendance'
      });
      if (advAmt > 0) {
        if (existingPocket) {
          existingPocket.amount = advAmt;
          existingPocket.entryType = 'daily_advance';
          await existingPocket.save();
        } else {
          await WelderAdvance.create({
            welderId,
            date: cleanDate,
            amount: advAmt,
            paymentMode: 'Cash',
            notes: 'Daily advance',
            entryType: 'daily_advance',
            source: 'daily_attendance',
            isDeducted: false,
            givenBy: req.user?._id || null,
            givenByName: actorName
          });
        }
      } else if (existingPocket) {
        await WelderAdvance.deleteOne({ _id: existingPocket._id });
      }
      syncedPocketAdvance = advAmt;
    }

    res.json({
      success: true,
      attendance: doc,
      dailyPocketAdvance: syncedPocketAdvance,
      message: 'Attendance saved successfully!'
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to save attendance', error: err.message });
  }
};

// GET /api/welders/advances?scope=all|week|month|range&weekEnd=YYYY-MM-DD&cycle=sat-fri&month=YYYY-MM&from=YYYY-MM-DD&to=YYYY-MM-DD&welderId=...&status=all|paid|pending
export const getAdvances = async (req, res) => {
  try {
    const cycle = VALID_CYCLES.includes(req.query.cycle)
      ? req.query.cycle
      : await readStoredCycle();

    const scope = ['all', 'week', 'month', 'range'].includes(req.query.scope)
      ? req.query.scope
      : req.query.weekEnd
      ? 'week'
      : 'all';

    const filter = {};
    if (req.query.welderId && mongoose.Types.ObjectId.isValid(req.query.welderId)) {
      filter.welderId = req.query.welderId;
    }

    if (scope === 'week' && req.query.weekEnd) {
      const { weekStart, weekEnd } = getWeekDates(req.query.weekEnd, cycle);
      filter.date = { $gte: weekStart, $lte: weekEnd };
    } else if (scope === 'month' && /^\d{4}-\d{2}$/.test(String(req.query.month || ''))) {
      const [yy, mm] = String(req.query.month).split('-').map(Number);
      const lastDay = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
      const mStr = String(mm).padStart(2, '0');
      filter.date = { $gte: `${yy}-${mStr}-01`, $lte: `${yy}-${mStr}-${String(lastDay).padStart(2, '0')}` };
    } else if (scope === 'range' && (req.query.from || req.query.to)) {
      const f = String(req.query.from || '2000-01-01').trim();
      const t = String(req.query.to || getTodayIST()).trim();
      filter.date = f <= t ? { $gte: f, $lte: t } : { $gte: t, $lte: f };
    }

    const statusFilter = String(req.query.status || 'all').toLowerCase();
    if (statusFilter === 'paid') filter.isDeducted = true;
    else if (statusFilter === 'pending') filter.isDeducted = false;

    const entryTypeFilter = String(req.query.entryType || 'all').toLowerCase();
    if (entryTypeFilter === 'daily_advance') {
      filter.entryType = { $nin: ['big_advance', 'opening_balance', 'big_advance_repayment'] };
    } else if (entryTypeFilter === 'big_advance') {
      filter.entryType = { $in: ['big_advance', 'opening_balance', 'big_advance_repayment'] };
    }

    const advances = await WelderAdvance.find(filter)
      .populate('welderId', 'name phone')
      .sort({ date: -1, createdAt: -1 })
      .lean();

    let totalAmount = 0;
    let dailyAdvancesTotal = 0;
    let bigAdvancesTotal = 0;
    let paidAmount = 0;
    let pendingAmount = 0;
    const byWelderMap = new Map();

    for (const a of advances) {
      const amt = Number(a.amount || 0);
      const signedAmt = getSignedAdvanceAmount(a);
      const isBig = isBigAdvanceDoc(a);
      const isRepay = a.entryType === 'big_advance_repayment';
      totalAmount += signedAmt;
      if (isBig) bigAdvancesTotal += signedAmt;
      else dailyAdvancesTotal += amt;
      if (!isRepay) {
        if (a.isDeducted) paidAmount += amt;
        else pendingAmount += amt;
      }

      const wid = String(a.welderId?._id || a.welderId || 'unknown');
      const wName = a.welderId?.name || 'Unknown';
      if (!byWelderMap.has(wid)) {
        byWelderMap.set(wid, {
          welderId: wid,
          name: wName,
          count: 0,
          totalAmount: 0,
          dailyTotal: 0,
          bigTotal: 0,
          paidAmount: 0,
          pendingAmount: 0
        });
      }
      const b = byWelderMap.get(wid);
      b.count += 1;
      b.totalAmount += signedAmt;
      if (isBig) b.bigTotal += signedAmt;
      else b.dailyTotal += amt;
      if (!isRepay) {
        if (a.isDeducted) b.paidAmount += amt;
        else b.pendingAmount += amt;
      }
    }

    const byWelder = Array.from(byWelderMap.values()).sort((a, b) => b.totalAmount - a.totalAmount);

    res.json({
      success: true,
      advances,
      summary: {
        count: advances.length,
        totalAmount,
        dailyAdvancesTotal,
        bigAdvancesTotal,
        paidAmount,
        pendingAmount,
        byWelder
      }
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load advances', error: err.message });
  }
};

// PUT /api/welders/advances/:id
export const updateAdvance = async (req, res) => {
  try {
    const adv = await WelderAdvance.findById(req.params.id);
    if (!adv) return res.status(404).json({ message: 'Advance entry not found.' });

    const { welderId, date, amount, paymentMode, notes, isDeducted, entryType } = req.body || {};
    if (welderId && mongoose.Types.ObjectId.isValid(welderId)) adv.welderId = welderId;
    if (date) adv.date = String(date).trim();
    if (amount !== undefined) {
      const amt = Number(amount);
      if (!amt || amt <= 0) {
        return res.status(400).json({ message: 'Advance amount must be greater than 0.' });
      }
      adv.amount = amt;
    }
    if (paymentMode && ['Cash', 'UPI', 'Bank'].includes(paymentMode)) adv.paymentMode = paymentMode;
    if (entryType && ['daily_advance', 'big_advance', 'opening_balance', 'big_advance_repayment'].includes(entryType)) {
      adv.entryType = entryType;
    }
    if (notes !== undefined) adv.notes = String(notes).trim();
    if (isDeducted !== undefined) {
      adv.isDeducted = Boolean(isDeducted);
      adv.settledWeekEnd = adv.isDeducted ? (adv.settledWeekEnd || getTodayIST()) : '';
    }

    await adv.save();
    const populated = await WelderAdvance.findById(adv._id).populate('welderId', 'name phone').lean();
    res.json({ success: true, advance: populated, message: 'Advance updated successfully!' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update advance', error: err.message });
  }
};

// POST /api/welders/advances
export const createAdvance = async (req, res) => {
  try {
    const { welderId, date, amount, paymentMode = 'Cash', notes = '', entryType = 'daily_advance' } = req.body || {};
    if (!welderId || !mongoose.Types.ObjectId.isValid(welderId)) {
      return res.status(400).json({ message: 'Please select a valid welder.' });
    }
    const amt = Number(amount);
    if (!amt || amt <= 0) {
      return res.status(400).json({ message: 'Advance amount must be greater than 0.' });
    }
    const mode = ['Cash', 'UPI', 'Bank'].includes(paymentMode) ? paymentMode : 'Cash';
    const cleanType = ['daily_advance', 'big_advance', 'opening_balance', 'big_advance_repayment'].includes(entryType)
      ? entryType
      : 'daily_advance';
    const cleanDate = String(date || getTodayIST()).trim();

    const adv = await WelderAdvance.create({
      welderId,
      date: cleanDate,
      amount: amt,
      paymentMode: mode,
      notes: String(notes || '').trim(),
      entryType: cleanType,
      source: cleanType === 'daily_advance' ? 'manual' : 'big_advance_sheet',
      isDeducted: cleanType === 'big_advance_repayment' ? true : Boolean(req.body.isDeducted),
      givenBy: req.user?._id || null,
      givenByName: req.user?.name || req.user?.employeeId || 'Admin'
    });

    const populated = await WelderAdvance.findById(adv._id).populate('welderId', 'name phone').lean();
    res.status(201).json({ success: true, advance: populated, message: 'Advance recorded successfully!' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to record advance', error: err.message });
  }
};

// PATCH /api/welders/advances/:id/status
export const updateAdvanceStatus = async (req, res) => {
  try {
    const adv = await WelderAdvance.findById(req.params.id);
    if (!adv) return res.status(404).json({ message: 'Advance entry not found.' });

    const nextPaid = req.body.isDeducted !== undefined ? Boolean(req.body.isDeducted) : !adv.isDeducted;
    adv.isDeducted = nextPaid;
    adv.settledWeekEnd = nextPaid ? (adv.settledWeekEnd || getTodayIST()) : '';
    await adv.save();

    const populated = await WelderAdvance.findById(adv._id).populate('welderId', 'name phone').lean();
    res.json({
      success: true,
      advance: populated,
      message: nextPaid ? 'Advance marked as Paid!' : 'Advance marked as Not Paid (Pending).'
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update advance status', error: err.message });
  }
};

// DELETE /api/welders/advances/:id
export const deleteAdvance = async (req, res) => {
  try {
    const deleted = await WelderAdvance.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: 'Advance entry not found.' });
    res.json({ success: true, message: 'Advance entry deleted.' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete advance', error: err.message });
  }
};

// GET /api/welders/weekly-summary?weekEnd=YYYY-MM-DD&cycle=sat-fri|mon-sat|sun-sat
export const getWeeklySummary = async (req, res) => {
  try {
    const storedCycle = await readStoredCycle();
    const cycle = VALID_CYCLES.includes(req.query.cycle)
      ? req.query.cycle
      : storedCycle;

    const { weekStart, weekEnd, days } = getWeekDates(req.query.weekEnd || getTodayIST(), cycle);

    const [welders, attendanceList, advancesList, bigAdvAll, bigAdvRepayWeek] = await Promise.all([
      Welder.find().sort({ isActive: -1, name: 1 }).lean(),
      WelderAttendance.find({ date: { $gte: weekStart, $lte: weekEnd } }).lean(),
      WelderAdvance.find({
        date: { $gte: weekStart, $lte: weekEnd },
        entryType: { $nin: ['big_advance', 'opening_balance', 'big_advance_repayment'] }
      }).sort({ date: -1 }).lean(),
      WelderAdvance.find({
        entryType: { $in: ['big_advance', 'opening_balance', 'big_advance_repayment'] }
      }).lean(),
      WelderAdvance.find({
        date: { $gte: weekStart, $lte: weekEnd },
        entryType: 'big_advance_repayment'
      }).lean()
    ]);

    const attByWelder = {};
    for (const r of attendanceList) {
      const k = String(r.welderId);
      if (!attByWelder[k]) attByWelder[k] = {};
      attByWelder[k][r.date] = r;
    }

    const advByWelder = {};
    const advByWelderDay = {};
    for (const a of advancesList) {
      const k = String(a.welderId);
      if (!advByWelder[k]) advByWelder[k] = [];
      advByWelder[k].push(a);
      if (!advByWelderDay[k]) advByWelderDay[k] = {};
      advByWelderDay[k][a.date] = (advByWelderDay[k][a.date] || 0) + Number(a.amount || 0);
    }

    const bigAdvByWelder = {};
    for (const b of bigAdvAll) {
      const k = String(b.welderId);
      bigAdvByWelder[k] = (bigAdvByWelder[k] || 0) + getSignedAdvanceAmount(b);
    }

    const bigAdvDeductWeekByWelder = {};
    const bigAdvRepayListByWelder = {};
    for (const r of bigAdvRepayWeek) {
      const k = String(r.welderId);
      bigAdvDeductWeekByWelder[k] = (bigAdvDeductWeekByWelder[k] || 0) + Number(r.amount || 0);
      if (!bigAdvRepayListByWelder[k]) bigAdvRepayListByWelder[k] = [];
      bigAdvRepayListByWelder[k].push(r);
    }

    const summary = [];
    const totals = {
      activeWelders: 0,
      totalDaysWorked: 0,
      grossEarned: 0,
      totalExtraHours: 0,
      totalExtraAmount: 0,
      totalAdvances: 0,
      totalBigAdvDeducted: 0,
      netPayable: 0,
      carryForward: 0,
      totalBigAdvanceBalance: 0
    };

    for (const w of welders) {
      const wKey = String(w._id);
      const wAtt = attByWelder[wKey] || {};
      const wAdv = advByWelder[wKey] || [];
      const bigAdvDeducted = Number(bigAdvDeductWeekByWelder[wKey] || 0);
      const hasActivity = Object.keys(wAtt).length > 0 || wAdv.length > 0 || bigAdvDeducted > 0;
      if (!w.isActive && !hasActivity) continue;

      let presentCount = 0;
      let halfDayCount = 0;
      let absentCount = 0;
      let grossEarned = 0;
      let totalExtraHours = 0;
      let totalExtraAmount = 0;
      let totalWorkingMinutes = 0;
      let unpaidAttCount = 0;
      let paymentProofUrl = '';
      let paymentMode = '';
      let paymentRef = '';
      let paidAt = null;

      const dayBreakdown = days.map((d) => {
        const rec = wAtt[d.date] || null;
        if (rec) {
          if (rec.status === 'Present') presentCount += 1;
          else if (rec.status === 'Half Day') halfDayCount += 1;
          else if (rec.status === 'Absent') absentCount += 1;
          const extraAmt = Number(rec.extraAmount || 0);
          const extraHrs = Number(rec.extraHours || 0);
          grossEarned += Number(rec.dailyAmount || 0) + extraAmt;
          totalExtraHours += extraHrs;
          totalExtraAmount += extraAmt;
          totalWorkingMinutes += Number(rec.workingMinutes || 0);
          if (!rec.isPaid && (Number(rec.dailyAmount || 0) + extraAmt) > 0) unpaidAttCount += 1;
          if (rec.paymentProofUrl && !paymentProofUrl) paymentProofUrl = rec.paymentProofUrl;
          if (rec.paymentMode && !paymentMode) paymentMode = rec.paymentMode;
          if (rec.paymentRef && !paymentRef) paymentRef = rec.paymentRef;
          if (rec.paidAt && !paidAt) paidAt = rec.paidAt;
        }
        return {
          date: d.date,
          label: d.label,
          isHoliday: Boolean(d.isHoliday),
          status: rec?.status || null,
          amount: Number(rec?.dailyAmount || 0),
          dayAdvance: Number(advByWelderDay[wKey]?.[d.date] || 0),
          extraHours: Number(rec?.extraHours || 0),
          extraAmount: Number(rec?.extraAmount || 0),
          extraRemark: rec?.extraRemark || '',
          workingMinutes: Number(rec?.workingMinutes || 0),
          checkInAt: rec?.checkInAt || null,
          checkOutAt: rec?.checkOutAt || null,
          photoUrl: rec?.photoUrl || rec?.checkInPhotoUrl || '',
          photoUrl2: rec?.photoUrl2 || rec?.checkOutPhotoUrl || '',
          notes: rec?.notes || '',
          isPaid: Boolean(rec?.isPaid)
        };
      });

      const totalAdvances = wAdv.reduce((s, a) => s + Number(a.amount || 0), 0);
      const bigAdvanceBalance = Math.max(0, Number(bigAdvByWelder[wKey] || 0));
      const undeductedAdvCount = wAdv.filter((a) => !a.isDeducted).length;
      const totalDeductions = totalAdvances + bigAdvDeducted;
      const netPayable = Math.max(0, grossEarned - totalDeductions);
      const carryForward = Math.max(0, totalDeductions - grossEarned);
      const isPaid = hasActivity && unpaidAttCount === 0 && undeductedAdvCount === 0;

      totals.activeWelders += 1;
      totals.totalDaysWorked += presentCount + halfDayCount * 0.5;
      totals.grossEarned += grossEarned;
      totals.totalExtraHours += totalExtraHours;
      totals.totalExtraAmount += totalExtraAmount;
      totals.totalAdvances += totalAdvances;
      totals.totalBigAdvDeducted += bigAdvDeducted;
      totals.netPayable += netPayable;
      totals.carryForward += carryForward;
      totals.totalBigAdvanceBalance += bigAdvanceBalance;

      summary.push({
        welder: w,
        days: dayBreakdown,
        presentCount,
        halfDayCount,
        absentCount,
        grossEarned,
        totalExtraHours,
        totalExtraAmount,
        totalWorkingMinutes,
        totalAdvances,
        bigAdvDeducted,
        bigAdvRepayments: bigAdvRepayListByWelder[wKey] || [],
        bigAdvanceBalance,
        advances: wAdv,
        netPayable,
        carryForward,
        hasActivity,
        isPaid,
        paymentProofUrl,
        paymentMode,
        paymentRef,
        paidAt
      });
    }

    res.json({
      success: true,
      cycle,
      storedCycle,
      weekStart,
      weekEnd,
      days,
      totals,
      summary
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load weekly summary', error: err.message });
  }
};

// POST /api/welders/weekly-summary/mark-paid
export const markWeekPaid = async (req, res) => {
  try {
    const { weekEnd, welderId, cycle, paymentMode = 'Cash', paymentRef = '', bigAdvanceDeduct = 0 } = req.body || {};
    const useCycle = VALID_CYCLES.includes(cycle) ? cycle : await readStoredCycle();
    const { weekStart, weekEnd: resolvedEnd } = getWeekDates(weekEnd || getTodayIST(), useCycle);
    const mode = ['Cash', 'UPI', 'Bank'].includes(paymentMode) ? paymentMode : 'Cash';
    const proofFile = req.file || req.files?.proof?.[0] || null;
    const proofUrl = proofFile ? `/uploads/welders/${proofFile.filename}` : '';
    const deductAmt = Math.max(0, Number(bigAdvanceDeduct || 0));

    // MANDATORY payment proof for UPI & Bank Transfer
    if ((mode === 'UPI' || mode === 'Bank') && !proofUrl) {
      return res.status(400).json({
        success: false,
        message: `Payment proof screenshot/receipt is mandatory for ${mode} payments.`
      });
    }

    const attFilter = { date: { $gte: weekStart, $lte: resolvedEnd } };
    const advFilter = {
      date: { $gte: weekStart, $lte: resolvedEnd },
      entryType: { $nin: ['big_advance', 'opening_balance', 'big_advance_repayment'] }
    };
    if (welderId && mongoose.Types.ObjectId.isValid(welderId)) {
      attFilter.welderId = welderId;
      advFilter.welderId = welderId;
    }

    const setObj = {
      isPaid: true,
      paidAt: new Date(),
      paymentMode: mode,
      settledWeekEnd: resolvedEnd,
      paymentRef: String(paymentRef || '').trim()
    };
    if (proofUrl) setObj.paymentProofUrl = proofUrl;

    const ops = [
      WelderAttendance.updateMany(attFilter, { $set: setObj }),
      WelderAdvance.updateMany(advFilter, {
        $set: {
          isDeducted: true,
          settledWeekEnd: resolvedEnd
        }
      })
    ];

    // If admin chose to deduct from Big Advance while paying weekly salary, record a repayment entry
    if (welderId && mongoose.Types.ObjectId.isValid(welderId) && deductAmt > 0) {
      ops.push(
        WelderAdvance.create({
          welderId,
          date: resolvedEnd,
          amount: deductAmt,
          paymentMode: mode,
          entryType: 'big_advance_repayment',
          source: 'manual',
          isDeducted: true,
          settledWeekEnd: resolvedEnd,
          notes: `Deducted from Weekly Payout (${weekStart} to ${resolvedEnd})`,
          givenBy: req.user?._id || null,
          givenByName: req.user?.name || req.user?.employeeId || 'Admin'
        })
      );
    }

    await Promise.all(ops);

    res.json({
      success: true,
      paymentProofUrl: proofUrl,
      bigAdvanceDeducted: deductAmt,
      message: deductAmt > 0
        ? `Marked as Paid (${mode}) and deducted ₹${deductAmt.toLocaleString('en-IN')} from Big Advance.`
        : `Marked as Paid (${mode}) for week ending ${resolvedEnd}.`
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to mark week as paid', error: err.message });
  }
};

// GET /api/welders/report/pdf?mode=week|month|range|full&weekEnd=YYYY-MM-DD&cycle=sat-fri&month=YYYY-MM&from=YYYY-MM-DD&to=YYYY-MM-DD
export const downloadWelderReportPDF = async (req, res) => {
  try {
    const mode = ['week', 'month', 'range', 'full'].includes(req.query.mode) ? req.query.mode : 'week';
    const today = getTodayIST();
    let fromDate = today;
    let toDate = today;
    let reportTypeLabel = 'Weekly Report';
    let title = 'WELDERS PAYOUT REPORT';
    let monthLabelForFile = '';

    if (mode === 'week') {
      const cycle = VALID_CYCLES.includes(req.query.cycle) ? req.query.cycle : await readStoredCycle();
      const range = getWeekDates(req.query.weekEnd || today, cycle);
      fromDate = range.weekStart;
      toDate = range.weekEnd;
      reportTypeLabel =
        cycle === 'sat-fri'
          ? 'Weekly (Sat-Fri)'
          : cycle === 'mon-sun'
          ? 'Weekly (Mon-Sun)'
          : cycle === 'sun-sat'
          ? 'Weekly (Sun-Sat)'
          : 'Weekly (Mon-Sat)';
      title = 'WELDERS WEEKLY PAYOUT REPORT';
    } else if (mode === 'month') {
      const rawMonth = String(req.query.month || today.slice(0, 7)).trim();
      const mMatch = rawMonth.match(/^(\d{4})-(\d{2})$/);
      const y = mMatch ? Number(mMatch[1]) : Number(today.slice(0, 4));
      const m = mMatch ? Number(mMatch[2]) : Number(today.slice(5, 7));
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const mm = String(m).padStart(2, '0');
      fromDate = `${y}-${mm}-01`;
      toDate = `${y}-${mm}-${String(lastDay).padStart(2, '0')}`;
      const mName = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-IN', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC'
      });
      reportTypeLabel = `Monthly (${mName})`;
      title = `WELDERS MONTHLY PAYOUT REPORT`;
      monthLabelForFile = mName;
    } else if (mode === 'range') {
      fromDate = String(req.query.from || today).trim();
      toDate = String(req.query.to || today).trim();
      if (fromDate > toDate) {
        const tmp = fromDate;
        fromDate = toDate;
        toDate = tmp;
      }
      reportTypeLabel = 'Custom Date Range';
      title = 'WELDERS PAYOUT REPORT';
    } else if (mode === 'full') {
      const [firstAtt, firstAdv] = await Promise.all([
        WelderAttendance.findOne().sort({ date: 1 }).select('date').lean(),
        WelderAdvance.findOne().sort({ date: 1 }).select('date').lean()
      ]);
      const candidates = [firstAtt?.date, firstAdv?.date].filter(Boolean).sort();
      fromDate = candidates[0] || today;
      toDate = today;
      reportTypeLabel = 'Full Report (All Time)';
      title = 'WELDERS FULL PAYOUT REPORT';
    }

    const [welders, attList, advListRaw] = await Promise.all([
      Welder.find().sort({ isActive: -1, name: 1 }).lean(),
      WelderAttendance.find({ date: { $gte: fromDate, $lte: toDate } }).sort({ date: 1 }).lean(),
      WelderAdvance.find({ date: { $gte: fromDate, $lte: toDate } }).sort({ date: 1, createdAt: 1 }).lean()
    ]);

    // Separate Daily/Weekly advances from Big Advance / Opening Balance Ledger (never double-count!)
    const advList = advListRaw.filter((a) => !isBigAdvanceDoc(a));
    const bigAdvList = advListRaw.filter((a) => isBigAdvanceDoc(a));

    const welderMap = {};
    welders.forEach((w) => { welderMap[String(w._id)] = w; });

    const attByWelder = {};
    attList.forEach((r) => {
      const k = String(r.welderId);
      if (!attByWelder[k]) attByWelder[k] = [];
      attByWelder[k].push(r);
    });

    const advByWelder = {};
    advList.forEach((a) => {
      const k = String(a.welderId);
      if (!advByWelder[k]) advByWelder[k] = [];
      advByWelder[k].push(a);
    });

    const summaryRows = [];
    const totals = {
      activeWelders: 0,
      totalPresent: 0,
      totalHalf: 0,
      totalAbsent: 0,
      totalDaysWorked: 0,
      grossEarned: 0,
      totalExtraHours: 0,
      totalExtraAmount: 0,
      totalAdvances: 0,
      netPayable: 0,
      carryForward: 0
    };

    const hasAnyActivityInPeriod = attList.length > 0 || advList.length > 0;

    for (const w of welders) {
      const wKey = String(w._id);
      const wAtt = attByWelder[wKey] || [];
      const wAdv = advByWelder[wKey] || [];
      const hasActivity = wAtt.length > 0 || wAdv.length > 0;
      if (hasAnyActivityInPeriod && !hasActivity) continue;
      if (!w.isActive && !hasActivity) continue;

      let presentCount = 0;
      let halfDayCount = 0;
      let absentCount = 0;
      let grossEarned = 0;
      let totalExtraHours = 0;
      let totalExtraAmount = 0;
      let unpaidCount = 0;

      wAtt.forEach((r) => {
        if (r.status === 'Present') presentCount += 1;
        else if (r.status === 'Half Day') halfDayCount += 1;
        else if (r.status === 'Absent') absentCount += 1;
        const extraAmt = Number(r.extraAmount || 0);
        grossEarned += Number(r.dailyAmount || 0) + extraAmt;
        totalExtraHours += Number(r.extraHours || 0);
        totalExtraAmount += extraAmt;
        if (!r.isPaid && Number(r.dailyAmount || 0) + extraAmt > 0) unpaidCount += 1;
      });

      const totalAdvances = wAdv.reduce((s, a) => s + Number(a.amount || 0), 0);
      const undeductedAdv = wAdv.filter((a) => !a.isDeducted).length;
      const netPayable = Math.max(0, grossEarned - totalAdvances);
      const carryForward = Math.max(0, totalAdvances - grossEarned);
      const isPaid = hasActivity && unpaidCount === 0 && undeductedAdv === 0;

      totals.activeWelders += 1;
      totals.totalPresent += presentCount;
      totals.totalHalf += halfDayCount;
      totals.totalAbsent += absentCount;
      totals.totalDaysWorked += presentCount + halfDayCount * 0.5;
      totals.grossEarned += grossEarned;
      totals.totalExtraHours += totalExtraHours;
      totals.totalExtraAmount += totalExtraAmount;
      totals.totalAdvances += totalAdvances;
      totals.netPayable += netPayable;
      totals.carryForward += carryForward;

      summaryRows.push({
        welder: w,
        presentCount,
        halfDayCount,
        absentCount,
        grossEarned,
        totalExtraHours,
        totalExtraAmount,
        totalAdvances,
        netPayable,
        carryForward,
        hasActivity,
        isPaid
      });
    }

    // Sort by activity value (most active first) for easy reading
    summaryRows.sort((a, b) => (b.grossEarned + b.totalAdvances) - (a.grossEarned + a.totalAdvances));

    // Build month-wise breakdown for multi-month / full reports
    const monthBuckets = {};
    const ensureBucket = (ym) => {
      if (!monthBuckets[ym]) {
        const [yy, mm] = ym.split('-').map(Number);
        const label = new Date(Date.UTC(yy, (mm || 1) - 1, 1)).toLocaleDateString('en-IN', {
          month: 'short',
          year: 'numeric',
          timeZone: 'UTC'
        });
        monthBuckets[ym] = {
          monthKey: ym,
          label,
          welderIds: new Set(),
          daysWorked: 0,
          otHours: 0,
          grossEarned: 0,
          totalAdvances: 0,
          advCount: 0
        };
      }
      return monthBuckets[ym];
    };

    attList.forEach((r) => {
      const ym = String(r.date || '').slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(ym)) return;
      const b = ensureBucket(ym);
      b.welderIds.add(String(r.welderId));
      if (r.status === 'Present') b.daysWorked += 1;
      else if (r.status === 'Half Day') b.daysWorked += 0.5;
      b.otHours += Number(r.extraHours || 0);
      b.grossEarned += Number(r.dailyAmount || 0) + Number(r.extraAmount || 0);
    });

    advList.forEach((a) => {
      const ym = String(a.date || '').slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(ym)) return;
      const b = ensureBucket(ym);
      b.welderIds.add(String(a.welderId));
      b.totalAdvances += Number(a.amount || 0);
      b.advCount += 1;
    });

    const monthlyBreakdown = Object.values(monthBuckets)
      .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
      .map((b) => ({
        monthKey: b.monthKey,
        label: b.label,
        welderCount: b.welderIds.size,
        daysWorked: b.daysWorked,
        otHours: b.otHours,
        grossEarned: b.grossEarned,
        totalAdvances: b.totalAdvances,
        advCount: b.advCount,
        balance: b.grossEarned - b.totalAdvances
      }));

    const attendanceDetails = attList.map((r) => ({
      ...r,
      welderName: welderMap[String(r.welderId)]?.name || 'Unknown'
    }));

    const advances = advList.map((a) => ({
      ...a,
      welderName: welderMap[String(a.welderId)]?.name || 'Unknown'
    }));

    const bigAdvances = bigAdvList.map((a) => ({
      ...a,
      welderName: welderMap[String(a.welderId)]?.name || 'Unknown'
    }));

    const filename =
      mode === 'full'
        ? `Welders Full Report ${fromDate} to ${toDate}.pdf`
        : mode === 'month' && monthLabelForFile
        ? `Welders Payout ${monthLabelForFile}.pdf`
        : `Welders Payout ${fromDate} to ${toDate}.pdf`;

    streamWelderPayoutPDF(res, {
      title,
      reportTypeLabel,
      fromDate,
      toDate,
      summaryRows,
      totals,
      monthlyBreakdown,
      attendanceDetails,
      advances,
      bigAdvances,
      filename
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to generate PDF report', error: err.message });
  }
};
