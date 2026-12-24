import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import Welder from '../models/Welder.js';
import WelderAttendance from '../models/WelderAttendance.js';
import WelderAdvance from '../models/WelderAdvance.js';
import SystemSetting from '../models/SystemSetting.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const WELDERS_UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'welders');
if (!fs.existsSync(WELDERS_UPLOAD_DIR)) {
  fs.mkdirSync(WELDERS_UPLOAD_DIR, { recursive: true });
}

const WEEK_SETTING_KEY = 'welder_week_cycle';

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

// Given a weekEnd YYYY-MM-DD and cycle ('sat-fri' | 'mon-sat' | 'sun-sat'), return array of dates
const getWeekDates = (weekEndStr, cycle = 'sat-fri') => {
  const isSatFri = cycle === 'sat-fri';
  const endStr = isSatFri ? getFridayForDate(weekEndStr) : getSaturdayForDate(weekEndStr);
  const [y, m, d] = endStr.split('-').map(Number);
  const endDate = new Date(y, (m || 1) - 1, d || 1);
  const totalDays = cycle === 'mon-sat' ? 6 : 7;
  const dates = [];
  for (let i = totalDays - 1; i >= 0; i--) {
    const cur = new Date(endDate);
    cur.setDate(endDate.getDate() - i);
    const label = cur.toLocaleDateString('en-US', { weekday: 'short' });
    const isHoliday = isSatFri && cur.getDay() === 0; // Sunday is Holiday in Sat-Fri cycle
    dates.push({ date: toISODate(cur), label, isHoliday });
  }
  return {
    weekStart: dates[0].date,
    weekEnd: dates[dates.length - 1].date,
    days: dates
  };
};

const VALID_CYCLES = ['sat-fri', 'mon-sat', 'sun-sat'];

const readStoredCycle = async () => {
  const doc = await SystemSetting.findOne({ key: WEEK_SETTING_KEY }).lean();
  return VALID_CYCLES.includes(doc?.value) ? doc.value : 'sat-fri';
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
    const cycle = VALID_CYCLES.includes(raw) ? raw : 'sat-fri';
    await SystemSetting.findOneAndUpdate(
      { key: WEEK_SETTING_KEY },
      { $set: { value: cycle } },
      { upsert: true, new: true }
    );
    const label =
      cycle === 'sat-fri'
        ? 'Saturday – Friday (Sunday Holiday)'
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
    const welders = await Welder.find(filter).sort({ isActive: -1, name: 1 }).lean();
    res.json({ success: true, welders });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load welders', error: err.message });
  }
};

// POST /api/welders
export const createWelder = async (req, res) => {
  try {
    const { name, phone = '', defaultDailyWage = 0, notes = '' } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'Welder name is required.' });
    }
    const welder = await Welder.create({
      name: String(name).trim(),
      phone: String(phone || '').trim(),
      defaultDailyWage: Math.max(0, Number(defaultDailyWage) || 0),
      notes: String(notes || '').trim(),
      isActive: true,
      createdBy: req.user?._id || null,
      createdByName: req.user?.name || req.user?.employeeId || 'Admin'
    });
    res.status(201).json({ success: true, welder, message: 'Welder added successfully!' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to add welder', error: err.message });
  }
};

// PUT /api/welders/:id
export const updateWelder = async (req, res) => {
  try {
    const welder = await Welder.findById(req.params.id);
    if (!welder) return res.status(404).json({ message: 'Welder not found.' });

    const { name, phone, defaultDailyWage, notes, isActive } = req.body || {};
    if (name !== undefined && String(name).trim()) welder.name = String(name).trim();
    if (phone !== undefined) welder.phone = String(phone || '').trim();
    if (defaultDailyWage !== undefined) welder.defaultDailyWage = Math.max(0, Number(defaultDailyWage) || 0);
    if (notes !== undefined) welder.notes = String(notes || '').trim();
    if (isActive !== undefined) welder.isActive = Boolean(isActive);

    await welder.save();
    res.json({ success: true, welder, message: 'Welder updated successfully!' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update welder', error: err.message });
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
    for (const a of dayAdvances) {
      const k = String(a.welderId);
      advanceMap[k] = (advanceMap[k] || 0) + Number(a.amount || 0);
    }

    const rows = welders.map((w) => ({
      welder: w,
      attendance: recordMap[String(w._id)] || null,
      dayAdvance: advanceMap[String(w._id)] || 0
    }));

    res.json({ success: true, date, rows, dayAdvances });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load daily attendance', error: err.message });
  }
};

// POST /api/welders/attendance (multipart/form-data with optional/required photo)
export const saveDailyAttendance = async (req, res) => {
  try {
    const { welderId, date, status, dailyAmount, notes = '' } = req.body || {};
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

    // Enforce MANDATORY at least 1 photo for Present & Half Day
    if ((cleanStatus === 'Present' || cleanStatus === 'Half Day') && !finalPhotoUrl && !finalPhotoUrl2) {
      if (file1?.path && fs.existsSync(file1.path)) fs.unlinkSync(file1.path);
      if (file2?.path && fs.existsSync(file2.path)) fs.unlinkSync(file2.path);
      return res.status(400).json({
        message: 'Photo proof is mandatory when marking a welder Present or Half Day.'
      });
    }

    const amount = cleanStatus === 'Absent' ? 0 : Math.max(0, Number(dailyAmount) || 0);
    const actorName = req.user?.name || req.user?.employeeId || 'Admin';

    const doc = await WelderAttendance.findOneAndUpdate(
      { welderId, date: cleanDate },
      {
        $set: {
          status: cleanStatus,
          dailyAmount: amount,
          photoUrl: finalPhotoUrl,
          photoUrl2: finalPhotoUrl2,
          notes: String(notes || '').trim(),
          markedBy: req.user?._id || null,
          markedByName: actorName
        }
      },
      { upsert: true, new: true }
    );

    res.json({ success: true, attendance: doc, message: 'Attendance saved successfully!' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to save attendance', error: err.message });
  }
};

// GET /api/welders/advances?weekEnd=YYYY-MM-DD&cycle=sat-fri|mon-sat|sun-sat&welderId=...
export const getAdvances = async (req, res) => {
  try {
    const cycle = VALID_CYCLES.includes(req.query.cycle)
      ? req.query.cycle
      : await readStoredCycle();

    const filter = {};
    if (req.query.welderId && mongoose.Types.ObjectId.isValid(req.query.welderId)) {
      filter.welderId = req.query.welderId;
    }
    if (req.query.weekEnd) {
      const { weekStart, weekEnd } = getWeekDates(req.query.weekEnd, cycle);
      filter.date = { $gte: weekStart, $lte: weekEnd };
    }

    const advances = await WelderAdvance.find(filter)
      .populate('welderId', 'name phone')
      .sort({ date: -1, createdAt: -1 })
      .lean();

    res.json({ success: true, advances });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load advances', error: err.message });
  }
};

// POST /api/welders/advances
export const createAdvance = async (req, res) => {
  try {
    const { welderId, date, amount, paymentMode = 'Cash', notes = '' } = req.body || {};
    if (!welderId || !mongoose.Types.ObjectId.isValid(welderId)) {
      return res.status(400).json({ message: 'Please select a valid welder.' });
    }
    const amt = Number(amount);
    if (!amt || amt <= 0) {
      return res.status(400).json({ message: 'Advance amount must be greater than 0.' });
    }
    const mode = ['Cash', 'UPI', 'Bank'].includes(paymentMode) ? paymentMode : 'Cash';
    const cleanDate = String(date || getTodayIST()).trim();

    const adv = await WelderAdvance.create({
      welderId,
      date: cleanDate,
      amount: amt,
      paymentMode: mode,
      notes: String(notes || '').trim(),
      isDeducted: Boolean(req.body.isDeducted),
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

    const [welders, attendanceList, advancesList] = await Promise.all([
      Welder.find().sort({ isActive: -1, name: 1 }).lean(),
      WelderAttendance.find({ date: { $gte: weekStart, $lte: weekEnd } }).lean(),
      WelderAdvance.find({ date: { $gte: weekStart, $lte: weekEnd } }).sort({ date: -1 }).lean()
    ]);

    const attByWelder = {};
    for (const r of attendanceList) {
      const k = String(r.welderId);
      if (!attByWelder[k]) attByWelder[k] = {};
      attByWelder[k][r.date] = r;
    }

    const advByWelder = {};
    for (const a of advancesList) {
      const k = String(a.welderId);
      if (!advByWelder[k]) advByWelder[k] = [];
      advByWelder[k].push(a);
    }

    const summary = [];
    const totals = {
      activeWelders: 0,
      totalDaysWorked: 0,
      grossEarned: 0,
      totalAdvances: 0,
      netPayable: 0,
      carryForward: 0
    };

    for (const w of welders) {
      const wKey = String(w._id);
      const wAtt = attByWelder[wKey] || {};
      const wAdv = advByWelder[wKey] || [];
      const hasActivity = Object.keys(wAtt).length > 0 || wAdv.length > 0;
      if (!w.isActive && !hasActivity) continue;

      let presentCount = 0;
      let halfDayCount = 0;
      let absentCount = 0;
      let grossEarned = 0;
      let unpaidAttCount = 0;

      const dayBreakdown = days.map((d) => {
        const rec = wAtt[d.date] || null;
        if (rec) {
          if (rec.status === 'Present') presentCount += 1;
          else if (rec.status === 'Half Day') halfDayCount += 1;
          else if (rec.status === 'Absent') absentCount += 1;
          grossEarned += Number(rec.dailyAmount || 0);
          if (!rec.isPaid && Number(rec.dailyAmount || 0) > 0) unpaidAttCount += 1;
        }
        return {
          date: d.date,
          label: d.label,
          isHoliday: Boolean(d.isHoliday),
          status: rec?.status || null,
          amount: Number(rec?.dailyAmount || 0),
          photoUrl: rec?.photoUrl || '',
          photoUrl2: rec?.photoUrl2 || '',
          notes: rec?.notes || '',
          isPaid: Boolean(rec?.isPaid)
        };
      });

      const totalAdvances = wAdv.reduce((s, a) => s + Number(a.amount || 0), 0);
      const undeductedAdvCount = wAdv.filter((a) => !a.isDeducted).length;
      const netPayable = Math.max(0, grossEarned - totalAdvances);
      const carryForward = Math.max(0, totalAdvances - grossEarned);
      const isPaid = hasActivity && unpaidAttCount === 0 && undeductedAdvCount === 0;

      totals.activeWelders += 1;
      totals.totalDaysWorked += presentCount + halfDayCount * 0.5;
      totals.grossEarned += grossEarned;
      totals.totalAdvances += totalAdvances;
      totals.netPayable += netPayable;
      totals.carryForward += carryForward;

      summary.push({
        welder: w,
        days: dayBreakdown,
        presentCount,
        halfDayCount,
        absentCount,
        grossEarned,
        totalAdvances,
        advances: wAdv,
        netPayable,
        carryForward,
        hasActivity,
        isPaid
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
    const { weekEnd, welderId, cycle, paymentMode = 'Cash' } = req.body || {};
    const useCycle = VALID_CYCLES.includes(cycle) ? cycle : await readStoredCycle();
    const { weekStart, weekEnd: resolvedEnd } = getWeekDates(weekEnd || getTodayIST(), useCycle);
    const mode = ['Cash', 'UPI', 'Bank'].includes(paymentMode) ? paymentMode : 'Cash';

    const attFilter = { date: { $gte: weekStart, $lte: resolvedEnd } };
    const advFilter = { date: { $gte: weekStart, $lte: resolvedEnd } };
    if (welderId && mongoose.Types.ObjectId.isValid(welderId)) {
      attFilter.welderId = welderId;
      advFilter.welderId = welderId;
    }

    await Promise.all([
      WelderAttendance.updateMany(attFilter, {
        $set: {
          isPaid: true,
          paidAt: new Date(),
          paymentMode: mode,
          settledWeekEnd: resolvedEnd
        }
      }),
      WelderAdvance.updateMany(advFilter, {
        $set: {
          isDeducted: true,
          settledWeekEnd: resolvedEnd
        }
      })
    ]);

    res.json({ success: true, message: `Marked as Paid (${mode}) for week ending ${resolvedEnd}.` });
  } catch (err) {
    res.status(500).json({ message: 'Failed to mark week as paid', error: err.message });
  }
};
