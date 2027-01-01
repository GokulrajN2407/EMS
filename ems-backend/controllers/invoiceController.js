import Invoice from '../models/Invoice.js';
import Company from '../models/Company.js';
import Product from '../models/Product.js';
import Employee from '../models/Employee.js';
import mongoose from 'mongoose';

// Single Source of Truth: both EMS and Billing (billing.thesmgroups.com) now read/write id_scan.invoices directly.
// Optional read-only users lookup for resolving legacy Billing ObjectIds (zero hardcoded credentials).
const BILLING_USERS_URI = process.env.BILLING_MONGODB_URI || '';

let cachedBillingUsers = new Map();
let billingUsersCacheTime = 0;
const BILLING_USERS_CACHE_TTL_MS = 5 * 60 * 1000;

let billingConn = null;
let billingConnPromise = null;

const getBillingDb = async () => {
  if (!BILLING_USERS_URI) return null;
  if (billingConn && billingConn.readyState === 1) return billingConn.db;
  if (!billingConnPromise) {
    billingConnPromise = mongoose
      .createConnection(BILLING_USERS_URI, { serverSelectionTimeoutMS: 6000, connectTimeoutMS: 6000 })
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
        console.warn('[Invoice Billing Users ReadOnly] Connection failed:', err.message);
        billingConnPromise = null;
        return null;
      });
  }
  return billingConnPromise;
};

/**
 * Optional read-only lookup of Billingsoftware.users (cached 5 mins, zero DB writes)
 */
const getBillingUsersMap = async () => {
  if (!BILLING_USERS_URI) return cachedBillingUsers;
  const now = Date.now();
  if (cachedBillingUsers.size > 0 && now - billingUsersCacheTime < BILLING_USERS_CACHE_TTL_MS) {
    return cachedBillingUsers;
  }
  try {
    const db = await getBillingDb();
    if (!db) return cachedBillingUsers;
    const users = await db.collection('users')
      .find({}, { projection: { _id: 1, name: 1, staffId: 1, employeeId: 1, email: 1, phone: 1, role: 1 } })
      .toArray();
    const map = new Map();
    for (const u of users) {
      map.set(String(u._id), u);
    }
    cachedBillingUsers = map;
    billingUsersCacheTime = now;
    return map;
  } catch (err) {
    console.warn('[Invoice Billing Users ReadOnly] users fetch failed:', err.message);
    return cachedBillingUsers;
  }
};

const normalizeNameTokens = (name) => {
  if (!name || typeof name !== 'string') return [];
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(t => t.length > 1);
};

/**
 * Extract numeric sequence from INV/QT numbers so newest sequence stays strictly on top.
 * Active sequence (< 1000) sorts above legacy 4-digit test entries (>= 1000).
 */
const extractDocSeq = (invoiceNumber = '') => {
  const raw = String(invoiceNumber || '').trim().toUpperCase();
  const m = raw.match(/^(?:INV|QT)-?\s*(\d+)$/);
  if (!m) return -1;
  const n = parseInt(m[1], 10);
  if (isNaN(n) || n >= 1000) return -1;
  return n;
};

/**
 * Generate next unique sequential number for Invoice (INV147...) or Quotation (QT71...).
 * Scans the shared id_scan.invoices collection (shared between EMS & Billing) and excludes
 * legacy test numbers (>= 1000) and rogue INV107 — identical to billing-backend.
 */
const generateSequenceNumber = async (type = 'invoice') => {
  const isQuotation = String(type || 'invoice').toLowerCase() === 'quotation';
  const prefix = isQuotation ? 'QT' : 'INV';
  const baseMin = isQuotation ? 44 : 68;

  const allDocs = await Invoice.find({
    type: isQuotation ? 'quotation' : { $ne: 'quotation' }
  })
    .select('invoiceNumber')
    .lean();

  let maxNum = baseMin;
  for (const doc of allDocs) {
    if (!doc.invoiceNumber) continue;
    const raw = String(doc.invoiceNumber).trim().toUpperCase();
    const match = isQuotation ? raw.match(/^QT-?\s*(\d+)$/) : raw.match(/^INV-?\s*(\d+)$/);
    if (!match) continue;
    const num = parseInt(match[1], 10);
    if (isNaN(num) || num >= 1000) continue;
    if (!isQuotation && (num < 66 || num === 107)) continue;
    if (isQuotation && num < 44) continue;
    if (num > maxNum) maxNum = num;
  }

  let nextSeq = maxNum + 1;
  let candidate = `${prefix}${nextSeq}`;
  while (await Invoice.exists({ invoiceNumber: new RegExp(`^${candidate}$`, 'i') })) {
    nextSeq += 1;
    candidate = `${prefix}${nextSeq}`;
  }

  return candidate;
};

/**
 * @desc Get all invoices or quotations with search & filters
 * @route GET /api/invoices
 */
export const getInvoices = async (req, res) => {
  try {
    const { 
      type, 
      search, 
      paymentStatus, 
      companyId, 
      startDate, 
      endDate, 
      page = 1, 
      limit 
    } = req.query;

    const query = {};

    if (type) {
      query.type = type.toLowerCase();
    }

    if (paymentStatus && paymentStatus !== 'all') {
      query.paymentStatus = paymentStatus.toLowerCase();
    }

    if (companyId && mongoose.Types.ObjectId.isValid(companyId)) {
      query.companyId = companyId;
    }

    if (startDate || endDate) {
      query.invoiceDate = {};
      if (startDate) query.invoiceDate.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.invoiceDate.$lte = end;
      }
    }

    if (search && search.trim()) {
      const s = search.trim();
      const regex = new RegExp(s, 'i');
      query.$or = [
        { invoiceNumber: regex },
        { customerName: regex },
        { customerPhone: regex },
        { customerEmail: regex },
        { 'items.name': regex }
      ];
    }

    const isPaginated = req.query.paginated === 'true';
    const pageNum = parseInt(page, 10) || 1;
    const limitNum = isPaginated ? (parseInt(limit, 10) || 50) : (limit ? parseInt(limit, 10) : 5000);
    const skip = isPaginated ? (pageNum - 1) * limitNum : 0;

    const [emsInvoices, employees, billingUsersMap, companies] = await Promise.all([
      Invoice.find(query)
        .populate('companyId', 'name logo address gst phone email bankDetails themeColor')
        .sort({ invoiceDate: -1, createdAt: -1 })
        .lean(),
      Employee.find({}, '_id name employeeId staffId oldStaffId email phone').lean().catch(() => []),
      getBillingUsersMap(),
      Company.find({}, 'name logo address gst phone email bankDetails themeColor').lean().catch(() => [])
    ]);

    const companyByName = new Map(companies.map(c => [String(c.name || '').trim().toLowerCase(), c]));
    const allMerged = emsInvoices
      .map((inv) => {
        if (!inv.companyId && inv.company?.name) {
          const matched = companyByName.get(String(inv.company.name).trim().toLowerCase());
          if (matched) inv.companyId = matched;
        }
        return inv;
      })
      .sort((a, b) => {
        const seqA = extractDocSeq(a.invoiceNumber);
        const seqB = extractDocSeq(b.invoiceNumber);
        if (seqA !== seqB) return seqB - seqA;
        const da = new Date(a.invoiceDate || a.createdAt || 0).getTime();
        const db = new Date(b.invoiceDate || b.createdAt || 0).getTime();
        return db - da;
      });

    // Build fast lookup maps for Employees (by _id, employeeId/staffId, email, and name)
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

    const findEmployeeByName = (candidate) => {
      if (!candidate || typeof candidate !== 'string') return null;
      const lower = candidate.trim().toLowerCase();
      if (!lower || lower === 'admin' || lower === 'staff member' || lower === 'system') return null;
      if (empByName.has(lower)) return empByName.get(lower);

      const candTokens = normalizeNameTokens(candidate);
      if (candTokens.length === 0) return null;
      for (const emp of employees) {
        if (!emp.name) continue;
        const empLower = emp.name.trim().toLowerCase();
        if (empLower.includes(lower) || lower.includes(empLower)) return emp;
        const empTokens = normalizeNameTokens(emp.name);
        if (candTokens.every(t => empTokens.includes(t)) || empTokens.every(t => candTokens.includes(t))) {
          return emp;
        }
      }
      return null;
    };

    // Read-only lookup on local 'users' collection + Billingsoftware.users
    const legacyUserById = new Map(billingUsersMap);
    try {
      const legacyUsers = await mongoose.connection.db.collection('users')
        .find({}, { projection: { _id: 1, name: 1, staffId: 1, employeeId: 1, email: 1, phone: 1, role: 1 } })
        .toArray();
      for (const u of legacyUsers) {
        legacyUserById.set(String(u._id), u);
      }
    } catch {
      // ignore if users collection doesn't exist
    }

    // Attach company snapshot & resolved employee creator info in-memory (ZERO DB writes)
    const enriched = allMerged.map(inv => {
      if (!inv.company && inv.companyId && typeof inv.companyId === 'object') {
        inv.company = inv.companyId;
      }

      const rawCreatorId = typeof inv.createdBy === 'object'
        ? (inv.createdBy?._id || inv.createdBy?.id)
        : inv.createdBy;
      const creatorIdStr = rawCreatorId ? String(rawCreatorId) : '';

      let matchedEmp = creatorIdStr ? empById.get(creatorIdStr) : null;

      // Fallback 0: match by creatorStaffId stored on Billing/EMS cross-created docs
      if (!matchedEmp && inv.creatorStaffId) {
        matchedEmp = empByStaffCode.get(String(inv.creatorStaffId).trim().toUpperCase());
      }

      // Fallback 1: check if creatorIdStr belongs to Billingsoftware.users or local 'users'
      if (!matchedEmp && creatorIdStr && legacyUserById.has(creatorIdStr)) {
        const legacyUser = legacyUserById.get(creatorIdStr);
        const code = legacyUser.staffId || legacyUser.employeeId;
        if (code) {
          matchedEmp = empByStaffCode.get(String(code).trim().toUpperCase());
        }
        if (!matchedEmp && legacyUser.email) {
          matchedEmp = empByEmail.get(String(legacyUser.email).trim().toLowerCase());
        }
        if (!matchedEmp && legacyUser.name) {
          matchedEmp = findEmployeeByName(legacyUser.name);
        }
        if (!matchedEmp && legacyUser.name && (!inv.creatorName || inv.creatorName === 'Admin')) {
          inv.creatorName = legacyUser.name;
        }
      }

      // Fallback 2: match by creatorName / employeeName / staffName / createdBy.name
      if (!matchedEmp) {
        const candidateName =
          (typeof inv.createdBy === 'object' ? inv.createdBy?.name : '') ||
          (inv.creatorName && inv.creatorName !== 'Admin' ? inv.creatorName : '') ||
          inv.employeeName || inv.staffName || inv.createdByName || '';
        if (candidateName) {
          matchedEmp = findEmployeeByName(candidateName);
        }
      }

      if (matchedEmp) {
        inv.resolvedEmployeeId = String(matchedEmp._id);
        inv.creatorName = matchedEmp.name;
        if (!inv.createdBy || typeof inv.createdBy !== 'object') {
          inv.createdBy = { _id: matchedEmp._id, name: matchedEmp.name, staffId: matchedEmp.employeeId || matchedEmp.staffId };
        } else if (!inv.createdBy.name) {
          inv.createdBy.name = matchedEmp.name;
        }
      }

      return inv;
    });

    // Admin, superadmin, administrator, Deepak (TSMG018), and Accountant/Samaraj (TSMG025) see ALL invoices & quotations.
    // Other employees see ONLY invoices/quotations created by them.
    const reqRoleLower = String(req.user?.role || '').trim().toLowerCase();
    const reqStaffCode = String(req.user?.employeeId || req.user?.staffId || '').trim().toUpperCase();
    const reqNameLower = String(req.user?.name || '').trim().toLowerCase();
    const reqDeptLower = String(req.user?.department || '').trim().toLowerCase();
    const reqDesigLower = String(req.user?.designation || '').trim().toLowerCase();
    const canViewAllDocs =
      reqRoleLower === 'admin' ||
      reqRoleLower === 'superadmin' ||
      reqRoleLower === 'administrator' ||
      reqStaffCode === 'TSMG018' ||
      reqNameLower.includes('deepak') ||
      reqStaffCode === 'TSMG025' ||
      reqNameLower.includes('samaraj') ||
      reqDeptLower.includes('account') ||
      reqDesigLower.includes('account');

    let visibleDocs = enriched;
    if (!canViewAllDocs) {
      const reqUserId = String(req.user?._id || req.user?.id || '');
      const reqStaffId = reqStaffCode;
      const reqUserName = reqNameLower;

      visibleDocs = enriched.filter((inv) => {
        const resolvedId = inv.resolvedEmployeeId ? String(inv.resolvedEmployeeId) : '';
        const rawCreatorId = typeof inv.createdBy === 'object' ? (inv.createdBy?._id || inv.createdBy?.id || '') : (inv.createdBy || '');
        const creatorStaffId = String((typeof inv.createdBy === 'object' ? inv.createdBy?.staffId : '') || '').trim().toUpperCase();
        const creatorName = String((typeof inv.createdBy === 'object' ? inv.createdBy?.name : '') || inv.creatorName || '').trim().toLowerCase();

        if (reqUserId && (resolvedId === reqUserId || String(rawCreatorId) === reqUserId)) return true;
        if (reqStaffId && creatorStaffId && creatorStaffId === reqStaffId) return true;
        if (reqUserName && creatorName && creatorName !== 'admin' && creatorName !== 'staff member') {
          if (creatorName === reqUserName) return true;
        }
        return false;
      });
    }

    const total = visibleDocs.length;
    const finalDocs = visibleDocs.slice(skip, skip + limitNum);

    if (req.query.paginated === 'true') {
      return res.json({
        success: true,
        data: finalDocs,
        pagination: {
          total,
          page: pageNum,
          pages: Math.ceil(total / limitNum),
          limit: limitNum
        }
      });
    }

    res.json(finalDocs);
  } catch (error) {
    console.error('getInvoices error:', error);
    res.status(500).json({ message: 'Error retrieving invoices', error: error.message });
  }
};

/**
 * @desc Get single invoice or quotation by ID
 * @route GET /api/invoices/:id
 */
export const getInvoiceById = async (req, res) => {
  try {
    const { id } = req.params;
    let invoice;

    if (mongoose.Types.ObjectId.isValid(id)) {
      invoice = await Invoice.findById(id).populate('companyId').lean();
    } else {
      invoice = await Invoice.findOne({ invoiceNumber: id }).populate('companyId').lean();
    }

    if (!invoice) {
      return res.status(404).json({ message: 'Invoice / Quotation not found' });
    }

    // Fallback default company if not set
    if (!invoice.company && !invoice.companyId) {
      const defaultComp = await Company.findOne({ isDefault: true }).lean() || await Company.findOne({}).lean();
      if (defaultComp) invoice.company = defaultComp;
    }

    res.json({ success: true, data: invoice });
  } catch (error) {
    console.error('getInvoiceById error:', error);
    res.status(500).json({ message: 'Error retrieving invoice details', error: error.message });
  }
};

/**
 * Compute GST-Inclusive totals (entered price already includes GST).
 * Example: ₹20,000 @ 18% GST -> taxableValue = ₹16,949.15, tax = ₹3,050.85, grandTotal = ₹20,000.00.
 */
const computeGstInclusiveTotals = (sanitizedItems, parsedDiscount = 0, fallbackTaxRate = 0, placeOfSupply = '') => {
  const subtotal = Math.round(sanitizedItems.reduce((sum, it) => sum + (Number(it.total) || 0), 0) * 100) / 100;
  const grandTotal = Math.round(Math.max(0, subtotal - (Number(parsedDiscount) || 0)) * 100) / 100;
  const ratio = subtotal > 0 ? (grandTotal / subtotal) : 0;

  let taxableSum = 0;
  for (const it of sanitizedItems) {
    const rate = it.gstPercent !== undefined && it.gstPercent !== null && it.gstPercent !== ''
      ? (parseFloat(it.gstPercent) || 0)
      : (parseFloat(fallbackTaxRate) || 0);
    const lineNetInclusive = (Number(it.total) || 0) * ratio;
    const lineTaxable = rate > 0 ? (lineNetInclusive / (1 + rate / 100)) : lineNetInclusive;
    taxableSum += lineTaxable;
  }

  const taxableValue = Math.round(taxableSum * 100) / 100;
  const tax = Math.round((grandTotal - taxableValue) * 100) / 100;
  const pos = String(placeOfSupply || '').trim().toLowerCase();
  const isInterState = Boolean(pos && pos !== 'tamil nadu');

  const cgst = (!isInterState && tax > 0) ? Math.round((tax / 2) * 100) / 100 : 0;
  const sgst = (!isInterState && tax > 0) ? Math.round((tax - cgst) * 100) / 100 : 0;
  const igst = (isInterState && tax > 0) ? tax : 0;

  return { subtotal, taxableValue, tax, cgst, sgst, igst, grandTotal };
};

/**
 * @desc Create new Invoice or Quotation
 * @route POST /api/invoices
 */
export const createInvoice = async (req, res) => {
  try {
    const {
      type = 'invoice',
      invoiceNumber: customNumber,
      customerName,
      customerPhone,
      customerEmail,
      customerAddress,
      customerGst,
      customerIdNumber,
      placeOfSupply,
      items = [],
      hsnCode = '7321',
      taxRate = 0,
      discount = 0,
      advanceAmount = 0,
      codAmount,
      companyId,
      invoiceDate,
      validUntil,
      paymentStatus = 'pending',
      notes,
      terms,
      qtyLabel = 'Qty'
    } = req.body;

    if (!customerName || !customerName.trim()) {
      return res.status(400).json({ message: 'Customer name is required' });
    }

    if (!items || items.length === 0) {
      return res.status(400).json({ message: 'At least one item is required' });
    }

    // Auto-generate invoice/quotation number if not provided (also auto-bump on collision)
    const isAutoNumber = !(customNumber && customNumber.trim());
    let finalNumber = isAutoNumber
      ? await generateSequenceNumber(type)
      : customNumber.trim();
    if (!isAutoNumber && await Invoice.exists({ invoiceNumber: new RegExp(`^${finalNumber.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') })) {
      return res.status(400).json({ message: `An invoice/quotation with number "${finalNumber}" already exists` });
    }

    // Sanitize items (entered price/total is GST-inclusive)
    const parsedTaxRate = parseFloat(taxRate) || 0;
    const sanitizedItems = items.map(item => {
      const price = parseFloat(item.price ?? item.rate) || 0;
      const qty = parseFloat(item.qty) || 1;
      const total = item.total ? parseFloat(item.total) : (price * qty);
      const itemGst = (item.gstPercent !== undefined && item.gstPercent !== null && item.gstPercent !== '')
        ? (parseFloat(item.gstPercent) || 0)
        : parsedTaxRate;
      return {
        productId: item.productId && mongoose.Types.ObjectId.isValid(item.productId) ? item.productId : undefined,
        name: item.name || item.productName || 'Product',
        price,
        qty,
        total,
        hsn: item.hsn || item.hsnCode || hsnCode,
        gstPercent: itemGst,
        unit: item.unit || 'pcs'
      };
    });

    const parsedDiscount = parseFloat(discount) || 0;
    const { subtotal, taxableValue, tax, cgst, sgst, igst, grandTotal } =
      computeGstInclusiveTotals(sanitizedItems, parsedDiscount, parsedTaxRate, placeOfSupply);
    const parsedAdvance = Math.min(grandTotal, Math.max(0, parseFloat(advanceAmount) || 0));
    const parsedCod = codAmount !== undefined ? Math.max(0, parseFloat(codAmount) || 0) : Math.max(0, grandTotal - parsedAdvance);

    // Retrieve company snapshot
    let companyData = null;
    let validCompanyId = null;
    if (companyId && mongoose.Types.ObjectId.isValid(companyId)) {
      validCompanyId = companyId;
      companyData = await Company.findById(companyId).lean();
    } else {
      const defaultCompany = await Company.findOne({ isDefault: true }).lean() || await Company.findOne({}).lean();
      if (defaultCompany) {
        validCompanyId = defaultCompany._id;
        companyData = defaultCompany;
      }
    }

    const creatorStaffId = String(req.user?.employeeId || req.user?.staffId || '').trim().toUpperCase();
    let newInvoice = null;
    const maxAttempts = isAutoNumber ? 6 : 1;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const numberToUse = attempt === 0 ? finalNumber : await generateSequenceNumber(type);
      newInvoice = new Invoice({
        invoiceNumber: numberToUse,
        customerName: customerName.trim(),
        customerPhone: customerPhone ? customerPhone.trim() : '',
        customerEmail: customerEmail ? customerEmail.trim() : '',
        customerAddress: customerAddress ? customerAddress.trim() : '',
        customerGst: customerGst ? customerGst.trim() : '',
        customerIdNumber: customerIdNumber ? String(customerIdNumber).trim() : '',
        placeOfSupply: placeOfSupply ? String(placeOfSupply).trim() : '',
        items: sanitizedItems,
        subtotal,
        taxableValue,
        hsnCode,
        taxRate: parsedTaxRate,
        tax,
        cgst,
        sgst,
        igst,
        discount: parsedDiscount,
        grandTotal,
        advanceAmount: parsedAdvance,
        codAmount: parsedCod,
        paymentStatus,
        type: type.toLowerCase() === 'quotation' ? 'quotation' : 'invoice',
        companyId: validCompanyId,
        company: companyData,
        createdBy: req.user?._id || req.user?.id,
        creatorName: req.user?.name || 'Admin',
        creatorStaffId,
        invoiceDate: invoiceDate ? new Date(invoiceDate) : new Date(),
        validUntil: validUntil ? new Date(validUntil) : undefined,
        notes: notes || '',
        terms: terms || '',
        qtyLabel: qtyLabel || 'Qty'
      });

      try {
        await newInvoice.save();
        break;
      } catch (saveErr) {
        if (saveErr.code === 11000 && isAutoNumber && attempt < maxAttempts - 1) {
          continue;
        }
        throw saveErr;
      }
    }

    res.status(201).json({
      success: true,
      message: `${type === 'quotation' ? 'Quotation' : 'Invoice'} created successfully`,
      data: newInvoice
    });
  } catch (error) {
    console.error('createInvoice error:', error);
    if (error.code === 11000) {
      return res.status(400).json({ message: 'An invoice/quotation with this number already exists' });
    }
    res.status(500).json({ message: 'Error creating invoice', error: error.message });
  }
};

/**
 * @desc Update Invoice or Convert Quotation to Invoice
 * @route PUT /api/invoices/:id
 */
export const updateInvoice = async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await Invoice.findById(id);

    if (!existing) {
      return res.status(404).json({ message: 'Invoice not found' });
    }

    const {
      type,
      convertQuotationToInvoice,
      customerName,
      customerPhone,
      customerEmail,
      customerAddress,
      customerGst,
      customerIdNumber,
      placeOfSupply,
      items,
      hsnCode,
      taxRate,
      discount,
      advanceAmount,
      codAmount,
      paymentStatus,
      companyId,
      invoiceDate,
      validUntil,
      notes,
      terms,
      qtyLabel
    } = req.body;

    const isConverting = Boolean(convertQuotationToInvoice || (existing.type === 'quotation' && type === 'invoice'));
    if (isConverting) {
      existing.type = 'invoice';
      existing.invoiceNumber = await generateSequenceNumber('invoice');
      existing.paymentStatus = 'pending';
    } else if (type) {
      existing.type = type;
    }

    if (customerName) existing.customerName = customerName.trim();
    if (customerPhone !== undefined) existing.customerPhone = customerPhone.trim();
    if (customerEmail !== undefined) existing.customerEmail = customerEmail.trim();
    if (customerAddress !== undefined) existing.customerAddress = customerAddress.trim();
    if (customerGst !== undefined) existing.customerGst = customerGst.trim();
    if (customerIdNumber !== undefined) existing.customerIdNumber = String(customerIdNumber).trim();
    if (placeOfSupply !== undefined) existing.placeOfSupply = String(placeOfSupply).trim();
    if (paymentStatus) existing.paymentStatus = paymentStatus;
    if (notes !== undefined) existing.notes = notes;
    if (terms !== undefined) existing.terms = terms;
    if (qtyLabel) existing.qtyLabel = qtyLabel;
    if (invoiceDate) existing.invoiceDate = new Date(invoiceDate);
    if (validUntil) existing.validUntil = new Date(validUntil);

    // If company changed
    if (companyId && mongoose.Types.ObjectId.isValid(companyId)) {
      existing.companyId = companyId;
      existing.company = await Company.findById(companyId).lean();
    }

    if (hsnCode !== undefined) existing.hsnCode = hsnCode;
    if (taxRate !== undefined) existing.taxRate = parseFloat(taxRate) || 0;
    if (discount !== undefined) existing.discount = parseFloat(discount) || 0;

    // Re-calculate GST-inclusive totals (entered price already includes GST)
    if (items && Array.isArray(items)) {
      existing.items = items.map(item => {
        const price = parseFloat(item.price ?? item.rate) || 0;
        const qty = parseFloat(item.qty) || 1;
        const total = item.total ? parseFloat(item.total) : (price * qty);
        const itemGst = (item.gstPercent !== undefined && item.gstPercent !== null && item.gstPercent !== '')
          ? (parseFloat(item.gstPercent) || 0)
          : (parseFloat(existing.taxRate) || 0);
        return {
          productId: item.productId && mongoose.Types.ObjectId.isValid(item.productId) ? item.productId : undefined,
          name: item.name || item.productName || 'Product',
          price,
          qty,
          total,
          hsn: item.hsn || item.hsnCode || existing.hsnCode,
          gstPercent: itemGst,
          unit: item.unit || 'pcs'
        };
      });
    }

    const totals = computeGstInclusiveTotals(
      existing.items,
      existing.discount,
      existing.taxRate,
      existing.placeOfSupply
    );
    existing.subtotal = totals.subtotal;
    existing.taxableValue = totals.taxableValue;
    existing.tax = totals.tax;
    existing.cgst = totals.cgst;
    existing.sgst = totals.sgst;
    existing.igst = totals.igst;
    existing.grandTotal = totals.grandTotal;
    if (advanceAmount !== undefined) {
      existing.advanceAmount = Math.min(totals.grandTotal, Math.max(0, parseFloat(advanceAmount) || 0));
    }
    if (codAmount !== undefined) {
      existing.codAmount = Math.max(0, parseFloat(codAmount) || 0);
    } else if (advanceAmount !== undefined) {
      existing.codAmount = Math.max(0, totals.grandTotal - existing.advanceAmount);
    }

    const saveAttempts = isConverting ? 6 : 1;
    for (let attempt = 0; attempt < saveAttempts; attempt++) {
      try {
        await existing.save();
        break;
      } catch (saveErr) {
        if (saveErr.code === 11000 && isConverting && attempt < saveAttempts - 1) {
          existing.invoiceNumber = await generateSequenceNumber('invoice');
          continue;
        }
        throw saveErr;
      }
    }

    res.json({
      success: true,
      message: 'Invoice updated successfully',
      data: existing
    });
  } catch (error) {
    console.error('updateInvoice error:', error);
    res.status(500).json({ message: 'Error updating invoice', error: error.message });
  }
};

/**
 * @desc Delete Invoice or Quotation
 * @route DELETE /api/invoices/:id
 */
export const deleteInvoice = async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await Invoice.findByIdAndDelete(id);

    if (!deleted) {
      return res.status(404).json({ message: 'Invoice not found' });
    }

    res.json({
      success: true,
      message: `${deleted.type === 'quotation' ? 'Quotation' : 'Invoice'} deleted successfully`
    });
  } catch (error) {
    console.error('deleteInvoice error:', error);
    res.status(500).json({ message: 'Error deleting invoice', error: error.message });
  }
};

/**
 * @desc Get next sequence number preview
 * @route GET /api/invoices/next-number
 */
export const getNextInvoiceNumber = async (req, res) => {
  try {
    const { type = 'invoice' } = req.query;
    const nextNumber = await generateSequenceNumber(type);
    res.json({ success: true, nextNumber });
  } catch (error) {
    res.status(500).json({ message: 'Error calculating next number', error: error.message });
  }
};

// Helper: verify user is admin/sales-lead or creator of invoice
const canActOnInvoice = (invoice, user) => {
  if (!user) return false;
  const role = String(user.role || '').trim().toLowerCase();
  if (role === 'admin' || role === 'superadmin' || role === 'administrator') return true;
  const reqId = String(user._id || user.id || '');
  const rawCid = typeof invoice.createdBy === 'object' && invoice.createdBy !== null
    ? String(invoice.createdBy._id || invoice.createdBy.id || '')
    : String(invoice.createdBy || '');
  if (reqId && rawCid && reqId === rawCid) return true;
  const reqStaff = String(user.employeeId || user.staffId || '').trim().toUpperCase();
  const docStaff = String(invoice.creatorStaffId || '').trim().toUpperCase();
  if (reqStaff && docStaff && reqStaff === docStaff) return true;
  const reqName = String(user.name || '').trim().toLowerCase();
  const docName = String(invoice.creatorName || '').trim().toLowerCase();
  if (reqName && docName && docName !== 'admin' && reqName === docName) return true;
  return false;
};

/**
 * @desc Mark invoice as Paid
 * @route PATCH /api/invoices/:id/paid
 */
export const markInvoiceAsPaid = async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found' });
    }
    const role = String(req.user?.role || '').trim().toLowerCase();
    const isAdmin = role === 'admin' || role === 'superadmin' || role === 'administrator';
    // Allow Admin always, or creator once approval proof photo is uploaded (MyInvoices flow)
    if (!isAdmin && !(canActOnInvoice(invoice, req.user) && Boolean(invoice.approvalPhoto))) {
      return res.status(403).json({ message: 'Only administrators can manually mark invoices as paid' });
    }

    invoice.paymentStatus = 'paid';
    await invoice.save();
    return res.json({ success: true, message: 'Invoice marked as PAID successfully', invoice, data: invoice });
  } catch (error) {
    console.error('markInvoiceAsPaid error:', error);
    return res.status(500).json({ message: 'Failed to mark invoice as paid', error: error.message });
  }
};

/**
 * @desc Cancel invoice
 * @route PATCH /api/invoices/:id/cancel
 */
export const cancelInvoice = async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found' });
    }
    if (!canActOnInvoice(invoice, req.user)) {
      return res.status(403).json({ message: 'Not authorized to cancel this invoice' });
    }

    invoice.paymentStatus = 'cancelled';
    await invoice.save();
    return res.json({ success: true, message: 'Invoice cancelled successfully', invoice, data: invoice });
  } catch (error) {
    console.error('cancelInvoice error:', error);
    return res.status(500).json({ message: 'Failed to cancel invoice', error: error.message });
  }
};

/**
 * @desc Approve quotation (Admin only)
 * @route PATCH /api/invoices/:id/approve-quotation
 */
export const approveQuotation = async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice || invoice.type !== 'quotation') {
      return res.status(404).json({ message: 'Quotation not found' });
    }
    invoice.paymentStatus = 'approved';
    await invoice.save();
    return res.json({ success: true, message: 'Quotation approved successfully', invoice, data: invoice });
  } catch (error) {
    console.error('approveQuotation error:', error);
    return res.status(500).json({ message: 'Failed to approve quotation', error: error.message });
  }
};

/**
 * @desc Reject quotation (Admin only)
 * @route PATCH /api/invoices/:id/reject-quotation
 */
export const rejectQuotation = async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice || invoice.type !== 'quotation') {
      return res.status(404).json({ message: 'Quotation not found' });
    }
    invoice.paymentStatus = 'rejected';
    await invoice.save();
    return res.json({ success: true, message: 'Quotation rejected successfully', invoice, data: invoice });
  } catch (error) {
    console.error('rejectQuotation error:', error);
    return res.status(500).json({ message: 'Failed to reject quotation', error: error.message });
  }
};

/**
 * @desc Save approval proof photo path on invoice
 * @route PATCH /api/invoices/:id/approval-photo
 */
export const updateApprovalPhoto = async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found' });
    }
    if (!canActOnInvoice(invoice, req.user)) {
      return res.status(403).json({ message: 'Not authorized to update approval photo' });
    }

    invoice.approvalPhoto = req.body.approvalPhoto || '';
    await invoice.save();
    return res.json({ success: true, message: 'Approval photo updated successfully', invoice, data: invoice });
  } catch (error) {
    console.error('updateApprovalPhoto error:', error);
    return res.status(500).json({ message: 'Failed to update approval photo', error: error.message });
  }
};

/**
 * @desc Upload approval photo file
 * @route POST /api/invoices/upload-approval-photo
 */
export const uploadApprovalPhoto = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No photo file uploaded' });
    }
    const photoPath = `/uploads/invoices/${req.file.filename}`;
    return res.status(201).json({ success: true, photoPath, url: photoPath });
  } catch (error) {
    console.error('uploadApprovalPhoto error:', error);
    return res.status(500).json({ message: 'Failed to upload approval photo', error: error.message });
  }
};

/**
 * @desc Update invoice requirement / fulfillment status
 * @route PATCH /api/invoices/:id/requirement-status
 */
export const updateRequirementStatus = async (req, res) => {
  try {
    const { requirementStatus } = req.body;
    const allowed = ['', 'Requirement', 'ProofUploaded', 'ReadyForPickup', 'InTransit', 'Delivered'];
    if (requirementStatus !== undefined && !allowed.includes(requirementStatus)) {
      return res.status(400).json({ message: 'Invalid requirementStatus value.' });
    }
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found' });
    }
    invoice.requirementStatus = requirementStatus || 'Requirement';
    await invoice.save();
    return res.json({ success: true, message: 'Requirement status updated successfully', invoice, data: invoice });
  } catch (error) {
    console.error('updateRequirementStatus error:', error);
    return res.status(500).json({ message: 'Failed to update requirement status', error: error.message });
  }
};
