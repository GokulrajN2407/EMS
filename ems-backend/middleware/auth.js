import jwt from 'jsonwebtoken';
import Admin from '../models/Admin.js';
import Employee from '../models/Employee.js';
import SystemSetting from '../models/SystemSetting.js';

export const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.query && req.query.token) {
    token = req.query.token;
  }

  if (token) {
    try {
      // Decode token
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      // Check if it's admin or employee
      let user = await Admin.findById(decoded.id).select('-password').lean();
      if (!user) {
        user = await Employee.findById(decoded.id).select('-password').lean();
      }

      if (!user) {
        return res.status(401).json({ message: 'Not authorized, user not found' });
      }

      req.user = user;
      return next();
    } catch (error) {
      console.error(error);
      return res.status(401).json({ message: 'Not authorized, token failed' });
    }
  }

  if (!token) {
    res.status(401).json({ message: 'Not authorized, no token' });
  }
};

export const adminOnly = (req, res, next) => {
  if (req.user && req.user.role === 'admin') {
    next();
  } else {
    res.status(403).json({ message: 'Not authorized as an admin' });
  }
};

export const marketingOrAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Not authorized' });
  }
  if (req.user.role === 'admin' || req.user.employeeId === 'TSMG018' || req.user.employeeId === 'TSMG002') {
    return next();
  }
  const dept = (req.user.department || '').toLowerCase();
  const desig = (req.user.designation || '').toLowerCase();
  const isMarketing =
    dept.includes('marketing') ||
    dept.includes('sales') ||
    desig.includes('marketing') ||
    desig.includes('sales');

  if (!isMarketing) {
    return res.status(403).json({
      message: 'Access denied. The Marketing Leads module is restricted to Marketing & Sales personnel.'
    });
  }
  next();
};

export const coiOrAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Not authorized' });
  }
  if (req.user.role === 'admin' || req.user.employeeId === 'TSMG018') {
    return next();
  }
  const dept = (req.user.department || '').toLowerCase();
  const desig = (req.user.designation || '').toLowerCase();
  const isCoi =
    dept.includes('coi') ||
    dept.includes('information') ||
    dept.includes('hr') ||
    dept.includes('telecalling') ||
    desig.includes('hr') ||
    desig.includes('pr') ||
    desig.includes('information');

  if (!isCoi) {
    return res.status(403).json({
      message: 'Access denied. The COI Trainer Leads module is restricted to COI (Center Of Information) team members and Admin only.'
    });
  }
  next();
};

export const salesOrAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Not authorized' });
  }
  if (req.user.role === 'admin' || req.user.employeeId === 'TSMG018') {
    return next();
  }
  const dept = (req.user.department || '').toLowerCase();
  const desig = (req.user.designation || '').toLowerCase();
  const empId = (req.user.employeeId || req.user.staffId || '').toUpperCase();
  const isAuthorized =
    dept.includes('sales') ||
    dept.includes('marketing') ||
    dept.includes('mechanical') ||
    dept.includes('account') ||
    desig.includes('sales') ||
    desig.includes('marketing') ||
    desig.includes('mechanical') ||
    desig.includes('account') ||
    empId === 'TSMG006' ||
    empId === 'TSMG010' ||
    empId === 'TSMG025';

  if (!isAuthorized) {
    return res.status(403).json({
      message: 'Access denied. Invoices & Quotations are restricted to Sales, Marketing & Mechanical personnel.'
    });
  }
  next();
};

export const warehouseOrAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Not authorized' });
  }
  if (req.user.role === 'admin' || req.user.employeeId === 'TSMG018') {
    return next();
  }
  const dept = (req.user.department || '').toLowerCase();
  const desig = (req.user.designation || '').toLowerCase();
  const empId = (req.user.employeeId || req.user.staffId || '').toUpperCase();
  const nameLower = (req.user.name || '').toLowerCase();
  const isAuthorized =
    empId === 'TSMG018' ||
    nameLower.includes('deepak') ||
    nameLower.includes('satya') ||
    dept.includes('warehouse') ||
    dept.includes('inventory') ||
    dept.includes('production') ||
    dept.includes('operation') ||
    desig.includes('warehouse') ||
    empId === 'TSMG006';

  if (!isAuthorized) {
    return res.status(403).json({
      message: 'Access denied. Inventory & Stove Manifest are restricted to Warehouse Operations and Admin.'
    });
  }
  next();
};

/**
 * Authorize either a Reception Kiosk client (via x-kiosk-key header) OR an authenticated Admin JWT.
 */
export const kioskOrAdmin = async (req, res, next) => {
  try {
    const providedKey = req.headers['x-kiosk-key'] || req.query?.kioskKey;
    if (providedKey) {
      const envKey = process.env.KIOSK_API_KEY;
      let storedKey = null;
      const setting = await SystemSetting.findOne({ key: 'esp32_kiosk_config' }).lean();
      if (setting?.value?.kioskApiKey) {
        storedKey = setting.value.kioskApiKey;
      }
      if ((envKey && providedKey === envKey) || (storedKey && providedKey === storedKey)) {
        req.isKioskClient = true;
        return next();
      }
      return res.status(401).json({ message: 'Invalid Kiosk API key.' });
    }

    // Fall back to JWT Admin authentication
    let token;
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    } else if (req.query?.token) {
      token = req.query.token;
    }

    if (!token) {
      return res.status(401).json({ message: 'Not authorized: missing Kiosk key or Admin token.' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    let user = await Admin.findById(decoded.id).select('-password').lean();
    if (!user) {
      user = await Employee.findById(decoded.id).select('-password').lean();
    }
    if (!user || user.role !== 'admin') {
      return res.status(403).json({ message: 'Not authorized as an admin or kiosk station.' });
    }
    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({ message: 'Not authorized for Kiosk operation.' });
  }
};

export const deepakOrAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Not authorized' });
  }
  const empId = (req.user.employeeId || req.user.staffId || '').toUpperCase();
  const nameLower = (req.user.name || '').toLowerCase();
  const dept = (req.user.department || '').toLowerCase();
  const desig = (req.user.designation || '').toLowerCase();
  if (
    req.user.role === 'admin' ||
    empId === 'TSMG018' ||
    nameLower.includes('deepak') ||
    empId === 'TSMG025' ||
    nameLower.includes('samaraj') ||
    dept.includes('account') ||
    desig.includes('account')
  ) {
    return next();
  }
  return res.status(403).json({
    message: 'Access denied. Welders Attendance is restricted to Deepak, Accounts (Sam) and Admin only.'
  });
};

export const accountantOrAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Not authorized' });
  }
  const empId = (req.user.employeeId || req.user.staffId || '').toUpperCase();
  const dept = (req.user.department || '').toLowerCase();
  const desig = (req.user.designation || '').toLowerCase();
  const nameLower = (req.user.name || '').toLowerCase();
  if (
    req.user.role === 'admin' ||
    empId === 'TSMG025' ||
    nameLower.includes('samaraj') ||
    dept.includes('account') ||
    desig.includes('account')
  ) {
    return next();
  }
  return res.status(403).json({
    message: 'Access denied. This section is restricted to Accounts / Accountant and Admin.'
  });
};




