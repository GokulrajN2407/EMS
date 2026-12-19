import Payslip from '../models/Payslip.js';
import Employee from '../models/Employee.js';
import Attendance from '../models/Attendance.js';
import mongoose from 'mongoose';

const BILLING_SOURCE_URI = process.env.BILLING_MONGODB_URI || 'mongodb://Nithyashree:TSMGPVT%402026@ac-s5pa70q-shard-00-00.ofqflmy.mongodb.net:27017,ac-s5pa70q-shard-00-01.ofqflmy.mongodb.net:27017,ac-s5pa70q-shard-00-02.ofqflmy.mongodb.net:27017/Billingsoftware?ssl=true&replicaSet=atlas-kvot5y-shard-0&authSource=admin&appName=Cluster0';

let cachedBillingUsers = new Map();
let billingUsersCacheTime = 0;
const BILLING_USERS_CACHE_TTL_MS = 5 * 60 * 1000;

let cachedBillingPayslips = [];
let billingPayslipsCacheTime = 0;
const BILLING_PAYSLIPS_CACHE_TTL_MS = 2 * 60 * 1000;

let billingConn = null;
let billingConnPromise = null;

const getBillingDb = async () => {
  if (billingConn && billingConn.readyState === 1) return billingConn.db;
  if (!billingConnPromise) {
    billingConnPromise = mongoose
      .createConnection(BILLING_SOURCE_URI, { serverSelectionTimeoutMS: 8000, connectTimeoutMS: 8000 })
      .asPromise()
      .then((conn) => {
        billingConn = conn;
        conn.on('disconnected', () => {
          billingConn = null;
          billingConnPromise = null;
        });
        return conn.db;
      })
      .catch((err) => {
        console.warn('[Payslip Billing ReadOnly] Connection failed:', err.message);
        billingConnPromise = null;
        throw err;
      });
  }
  return billingConnPromise;
};

const getBillingUsersMap = async () => {
  const now = Date.now();
  if (cachedBillingUsers.size > 0 && now - billingUsersCacheTime < BILLING_USERS_CACHE_TTL_MS) {
    return cachedBillingUsers;
  }
  try {
    const db = await getBillingDb();
    const users = await db.collection('users')
      .find({}, { projection: { _id: 1, name: 1, staffId: 1, employeeId: 1, email: 1, role: 1, department: 1, designation: 1 } })
      .toArray();
    const map = new Map();
    for (const u of users) {
      map.set(String(u._id), u);
    }
    cachedBillingUsers = map;
    billingUsersCacheTime = now;
    return map;
  } catch (err) {
    console.warn('[Payslip Billing ReadOnly] users fetch failed:', err.message);
    return cachedBillingUsers;
  }
};

/**
 * Read-only fetch of payslips from legacy Billingsoftware.payslips (cached 2 mins, zero DB writes)
 */
const getBillingPayslips = async () => {
  const now = Date.now();
  if (cachedBillingPayslips.length > 0 && now - billingPayslipsCacheTime < BILLING_PAYSLIPS_CACHE_TTL_MS) {
    return cachedBillingPayslips;
  }
  try {
    const db = await getBillingDb();
    const docs = await db.collection('payslips')
      .find({})
      .sort({ month: -1, createdAt: -1 })
      .toArray();
    cachedBillingPayslips = docs;
    billingPayslipsCacheTime = now;
    return docs;
  } catch (err) {
    console.warn('[Payslip Billing ReadOnly] payslips fetch failed:', err.message);
    return cachedBillingPayslips;
  }
};

const mergePayslipsUnique = (emsPayslips, billingPayslips) => {
  const seenIds = new Set(emsPayslips.map(p => String(p._id)));
  const merged = [...emsPayslips];
  for (const bp of billingPayslips) {
    if (!seenIds.has(String(bp._id))) {
      seenIds.add(String(bp._id));
      merged.push(bp);
    }
  }
  return merged.sort((a, b) => {
    const mCmp = String(b.month || '').localeCompare(String(a.month || ''));
    if (mCmp !== 0) return mCmp;
    return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
  });
};

/**
 * Read-only enrichment of payslips with Employee / legacy Billing user info (ZERO DB writes)
 */
const enrichPayslipsWithEmployees = async (payslips) => {
  if (!Array.isArray(payslips) || payslips.length === 0) return payslips;

  const [employees, billingUsersMap] = await Promise.all([
    Employee.find({}, '_id name employeeId staffId oldStaffId email department designation role status').lean().catch(() => []),
    getBillingUsersMap()
  ]);

  const empById = new Map();
  const empByStaffCode = new Map();
  const empByEmail = new Map();
  const empByName = new Map();

  for (const emp of employees) {
    empById.set(String(emp._id), emp);
    if (emp.employeeId) empByStaffCode.set(String(emp.employeeId).trim().toUpperCase(), emp);
    if (emp.staffId) empByStaffCode.set(String(emp.staffId).trim().toUpperCase(), emp);
    if (emp.oldStaffId) empByStaffCode.set(String(emp.oldStaffId).trim().toUpperCase(), emp);
    if (emp.email) empByEmail.set(String(emp.email).trim().toLowerCase(), emp);
    if (emp.name) empByName.set(emp.name.trim().toLowerCase(), emp);
  }

  const legacyUserById = new Map(billingUsersMap);
  try {
    const localUsers = await mongoose.connection.db.collection('users')
      .find({}, { projection: { _id: 1, name: 1, staffId: 1, employeeId: 1, email: 1, role: 1, department: 1, designation: 1 } })
      .toArray();
    for (const u of localUsers) {
      legacyUserById.set(String(u._id), u);
    }
  } catch {
    // ignore
  }

  return payslips.map((p) => {
    const rawUserId = typeof p.userId === 'object' ? (p.userId?._id || p.userId?.id) : p.userId;
    const userIdStr = rawUserId ? String(rawUserId) : '';
    const staffCode = (p.staffId || p.employeeId || '').trim().toUpperCase();

    let matchedEmp = userIdStr ? empById.get(userIdStr) : null;
    if (!matchedEmp && staffCode) matchedEmp = empByStaffCode.get(staffCode);

    let legacyUser = null;
    if (!matchedEmp && userIdStr && legacyUserById.has(userIdStr)) {
      legacyUser = legacyUserById.get(userIdStr);
      const lCode = (legacyUser.staffId || legacyUser.employeeId || '').trim().toUpperCase();
      if (lCode) matchedEmp = empByStaffCode.get(lCode);
      if (!matchedEmp && legacyUser.email) matchedEmp = empByEmail.get(String(legacyUser.email).trim().toLowerCase());
      if (!matchedEmp && legacyUser.name) matchedEmp = empByName.get(legacyUser.name.trim().toLowerCase());
    }

    if (!matchedEmp && p.employeeName) {
      matchedEmp = empByName.get(p.employeeName.trim().toLowerCase());
    }

    if (matchedEmp) {
      const code = matchedEmp.employeeId || matchedEmp.staffId || p.staffId || p.employeeId || '';
      return {
        ...p,
        employeeName: p.employeeName || matchedEmp.name,
        staffId: p.staffId || code,
        employeeId: p.employeeId || code,
        department: p.department || matchedEmp.department || '',
        designation: p.designation || matchedEmp.designation || matchedEmp.role || '',
        userId: {
          _id: matchedEmp._id,
          name: matchedEmp.name,
          staffId: code,
          role: matchedEmp.designation || matchedEmp.role || '',
          status: matchedEmp.status || 'Active'
        }
      };
    }

    const fallbackName = p.employeeName || legacyUser?.name || (typeof p.userId === 'object' ? p.userId?.name : '') || '';
    const fallbackStaffId = p.staffId || p.employeeId || legacyUser?.staffId || legacyUser?.employeeId || (typeof p.userId === 'object' ? p.userId?.staffId : '') || '';
    const fallbackRole = p.designation || legacyUser?.designation || legacyUser?.role || (typeof p.userId === 'object' ? p.userId?.role : '') || '';

    if (fallbackName) {
      return {
        ...p,
        employeeName: fallbackName,
        staffId: fallbackStaffId,
        userId: {
          _id: rawUserId || null,
          name: fallbackName,
          staffId: fallbackStaffId,
          role: fallbackRole
        }
      };
    }

    return p;
  });
};

/**
 * @desc Get all payslips (Admin view)
 * @route GET /api/payslips
 */
export const getPayslips = async (req, res) => {
  try {
    const { month, staffId, status, page = 1, limit = 50 } = req.query;

    const pageNum = parseInt(page, 10) || 1;
    const limitNum = parseInt(limit, 10) || 50;
    const skip = (pageNum - 1) * limitNum;

    const [rawEmsPayslips, rawBillingPayslips] = await Promise.all([
      Payslip.find({}).sort({ month: -1, createdAt: -1 }).lean(),
      getBillingPayslips()
    ]);

    const mergedRaw = mergePayslipsUnique(rawEmsPayslips, rawBillingPayslips);
    let payslips = await enrichPayslipsWithEmployees(mergedRaw);

    if (month && month !== 'all') {
      payslips = payslips.filter(p => p.month === month);
    }
    if (staffId && staffId !== 'all') {
      const targetCode = String(staffId).trim().toUpperCase();
      payslips = payslips.filter(p =>
        String(p.staffId || '').trim().toUpperCase() === targetCode ||
        String(p.employeeId || '').trim().toUpperCase() === targetCode ||
        String(p.userId?._id || '') === String(staffId)
      );
    }
    if (status && status !== 'all') {
      payslips = payslips.filter(p => p.status === status);
    }

    const total = payslips.length;
    const pagedPayslips = payslips.slice(skip, skip + limitNum);

    if (req.query.paginated === 'true') {
      return res.json({
        success: true,
        data: pagedPayslips,
        pagination: {
          total,
          page: pageNum,
          pages: Math.ceil(total / limitNum),
          limit: limitNum
        }
      });
    }

    res.json(pagedPayslips);
  } catch (error) {
    console.error('getPayslips error:', error);
    res.status(500).json({ message: 'Error retrieving payslips', error: error.message });
  }
};

/**
 * @desc Get personal payslips for logged-in employee (and /history for admin)
 * @route GET /api/payslips/my-payslips | GET /api/payslips/history
 */
export const getMyPayslips = async (req, res) => {
  try {
    const isAdmin = req.user?.role === 'admin';
    const isHistoryRoute = req.path === '/history';

    const [rawEmsPayslips, rawBillingPayslips] = await Promise.all([
      Payslip.find({}).sort({ month: -1, createdAt: -1 }).lean(),
      getBillingPayslips()
    ]);

    const mergedRaw = mergePayslipsUnique(rawEmsPayslips, rawBillingPayslips);
    let payslips = await enrichPayslipsWithEmployees(mergedRaw);

    if (!isAdmin || req.query.personal === 'true') {
      const staffId = String(req.user?.employeeId || req.user?.staffId || '').trim().toUpperCase();
      const userId = String(req.user?._id || req.user?.id || '');
      const userName = String(req.user?.name || '').trim().toLowerCase();

      payslips = payslips.filter((p) => {
        const pUserId = String(typeof p.userId === 'object' ? (p.userId?._id || '') : (p.userId || ''));
        const pStaffId = String(p.staffId || p.userId?.staffId || '').trim().toUpperCase();
        const pEmpId = String(p.employeeId || '').trim().toUpperCase();
        const pName = String(p.employeeName || p.userId?.name || '').trim().toLowerCase();

        return (
          (userId && pUserId === userId) ||
          (staffId && (pStaffId === staffId || pEmpId === staffId)) ||
          (userName && pName === userName)
        );
      });
    }

    if (isHistoryRoute) {
      return res.json(payslips);
    }

    res.json({
      success: true,
      data: payslips
    });
  } catch (error) {
    console.error('getMyPayslips error:', error);
    res.status(500).json({ message: 'Error retrieving your payslips', error: error.message });
  }
};

/**
 * @desc Get single payslip by ID
 * @route GET /api/payslips/:id
 */
export const getPayslipById = async (req, res) => {
  try {
    const { id } = req.params;
    let rawPayslip = await Payslip.findById(id).lean();
    if (!rawPayslip) {
      const billingPayslips = await getBillingPayslips();
      rawPayslip = billingPayslips.find(bp => String(bp._id) === String(id)) || null;
    }
    if (!rawPayslip) {
      return res.status(404).json({ message: 'Payslip not found' });
    }
    const [payslip] = await enrichPayslipsWithEmployees([rawPayslip]);

    if (req.user.role !== 'admin') {
      const userStaffId = String(req.user?.employeeId || req.user?.staffId || '').trim().toUpperCase();
      const pStaff = String(payslip.staffId || '').trim().toUpperCase();
      const pEmp = String(payslip.employeeId || '').trim().toUpperCase();
      const pUserId = String(typeof payslip.userId === 'object' ? (payslip.userId?._id || '') : (payslip.userId || ''));
      if (pStaff !== userStaffId && pEmp !== userStaffId && pUserId !== String(req.user._id)) {
        return res.status(403).json({ message: 'Access denied to this payslip' });
      }
    }

    res.json({ success: true, data: payslip });
  } catch (error) {
    res.status(500).json({ message: 'Error retrieving payslip', error: error.message });
  }
};

/**
 * @desc Generate or update a payslip
 * @route POST /api/payslips/generate
 */
export const generatePayslip = async (req, res) => {
  try {
    const {
      employeeId,
      userId,
      staffId,
      month,
      basicSalary = 0,
      hra = 0,
      allowances = 0,
      incentive = 0,
      deductions = 0,
      pf = 0,
      esi = 0,
      tds = 0,
      lopDays = 0,
      lopDeduction = 0,
      netSalary,
      paymentMode = 'Bank Transfer',
      status = 'paid',
      notes = ''
    } = req.body;

    if (!month) {
      return res.status(400).json({ message: 'Month is required' });
    }

    let emp = null;
    const targetId = employeeId || staffId || userId;
    if (targetId && mongoose.Types.ObjectId.isValid(targetId)) {
      emp = await Employee.findById(targetId).lean();
    }
    if (!emp && targetId) {
      emp = await Employee.findOne({ $or: [{ employeeId: targetId }, { staffId: targetId }] }).lean();
    }

    const resolvedStaffId = emp?.employeeId || emp?.staffId || staffId || employeeId || '';
    const resolvedName = emp?.name || req.body.employeeName || 'Staff Member';
    const computedNet = netSalary !== undefined
      ? Number(netSalary)
      : Math.max(0, (Number(basicSalary) + Number(hra) + Number(allowances) + Number(incentive)) - (Number(deductions) + Number(pf) + Number(esi) + Number(tds) + Number(lopDeduction)));

    const payload = {
      userId: emp?._id || userId || null,
      staffId: resolvedStaffId,
      employeeId: resolvedStaffId,
      employeeName: resolvedName,
      department: emp?.department || req.body.department || '',
      designation: emp?.designation || emp?.role || req.body.designation || '',
      month,
      monthYear: month,
      basicSalary: Number(basicSalary) || 0,
      hra: Number(hra) || 0,
      allowances: Number(allowances) || 0,
      incentive: Number(incentive) || 0,
      deductions: Number(deductions) || 0,
      pf: Number(pf) || 0,
      esi: Number(esi) || 0,
      tds: Number(tds) || 0,
      lopDays: Number(lopDays) || 0,
      lopDeduction: Number(lopDeduction) || 0,
      netSalary: computedNet,
      paymentMode,
      status,
      generatedBy: req.user?._id || req.user?.id,
      generatedAt: new Date(),
      notes
    };

    const existing = await Payslip.findOne({
      month,
      $or: [
        ...(emp?._id ? [{ userId: emp._id }] : []),
        ...(resolvedStaffId ? [{ staffId: resolvedStaffId }, { employeeId: resolvedStaffId }] : [])
      ]
    });

    let payslip;
    if (existing) {
      payslip = await Payslip.findByIdAndUpdate(existing._id, { $set: payload }, { new: true });
    } else {
      payslip = await Payslip.create(payload);
    }

    res.status(201).json({
      success: true,
      message: `Payslip generated for ${resolvedName} (${month})`,
      data: payslip
    });
  } catch (error) {
    console.error('generatePayslip error:', error);
    res.status(500).json({ message: 'Error generating payslip', error: error.message });
  }
};

/**
 * @desc Delete a payslip
 * @route DELETE /api/payslips/:id
 */
export const deletePayslip = async (req, res) => {
  try {
    const deleted = await Payslip.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ message: 'Payslip not found' });
    }
    res.json({ success: true, message: 'Payslip deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting payslip', error: error.message });
  }
};
