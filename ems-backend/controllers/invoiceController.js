import Invoice from '../models/Invoice.js';
import Company from '../models/Company.js';
import Product from '../models/Product.js';
import Employee from '../models/Employee.js';
import mongoose from 'mongoose';

const BILLING_SOURCE_URI = process.env.BILLING_MONGODB_URI || 'mongodb://Nithyashree:TSMGPVT%402026@ac-s5pa70q-shard-00-00.ofqflmy.mongodb.net:27017,ac-s5pa70q-shard-00-01.ofqflmy.mongodb.net:27017,ac-s5pa70q-shard-00-02.ofqflmy.mongodb.net:27017/Billingsoftware?ssl=true&replicaSet=atlas-kvot5y-shard-0&authSource=admin&appName=Cluster0';

let cachedBillingUsers = new Map();
let billingUsersCacheTime = 0;
const BILLING_USERS_CACHE_TTL_MS = 5 * 60 * 1000;

let cachedBillingInvoices = [];
let billingInvoicesCacheTime = 0;
const BILLING_INVOICES_CACHE_TTL_MS = 2 * 60 * 1000;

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
        console.warn('[Invoice Billing ReadOnly] Connection failed:', err.message);
        billingConnPromise = null;
        throw err;
      });
  }
  return billingConnPromise;
};

/**
 * Read-only fetch of invoices from legacy Billingsoftware.invoices (cached 2 mins, zero DB writes)
 */
const getBillingInvoices = async () => {
  const now = Date.now();
  if (cachedBillingInvoices.length > 0 && now - billingInvoicesCacheTime < BILLING_INVOICES_CACHE_TTL_MS) {
    return cachedBillingInvoices;
  }
  try {
    const db = await getBillingDb();
    const docs = await db.collection('invoices')
      .find({})
      .sort({ invoiceDate: -1, createdAt: -1 })
      .toArray();
    cachedBillingInvoices = docs;
    billingInvoicesCacheTime = now;
    return docs;
  } catch (err) {
    console.warn('[Invoice Billing ReadOnly] invoices fetch failed:', err.message);
    return cachedBillingInvoices;
  }
};

/**
 * Read-only lookup of legacy Billingsoftware.users (cached 5 mins, zero DB writes)
 */
const getBillingUsersMap = async () => {
  const now = Date.now();
  if (cachedBillingUsers.size > 0 && now - billingUsersCacheTime < BILLING_USERS_CACHE_TTL_MS) {
    return cachedBillingUsers;
  }
  try {
    const db = await getBillingDb();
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
    console.warn('[Invoice Billing ReadOnly] users fetch failed:', err.message);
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
 * Generate next sequence number for Invoice or Quotation
 */
const generateSequenceNumber = async (type = 'invoice') => {
  const currentYear = new Date().getFullYear();
  const prefix = type === 'quotation' ? `QUO-${currentYear}-` : `INV-${currentYear}-`;
  
  // Find highest existing invoice number with prefix
  const latestDoc = await Invoice.findOne({
    invoiceNumber: { $regex: new RegExp(`^${prefix}`, 'i') }
  }).sort({ createdAt: -1, invoiceNumber: -1 }).lean();

  let nextSeq = 1001;
  if (latestDoc && latestDoc.invoiceNumber) {
    const parts = latestDoc.invoiceNumber.split('-');
    const lastNum = parseInt(parts[parts.length - 1], 10);
    if (!isNaN(lastNum)) {
      nextSeq = lastNum + 1;
    }
  } else {
    // If no year-based prefix found, check legacy format like INV1001
    const legacyPrefix = type === 'quotation' ? 'QUO' : 'INV';
    const legacyDoc = await Invoice.findOne({
      invoiceNumber: { $regex: new RegExp(`^${legacyPrefix}\\d+`, 'i') }
    }).sort({ invoiceNumber: -1 }).lean();

    if (legacyDoc && legacyDoc.invoiceNumber) {
      const match = legacyDoc.invoiceNumber.match(/\d+/);
      if (match) {
        nextSeq = parseInt(match[0], 10) + 1;
      }
    }
  }

  return `${prefix}${String(nextSeq).padStart(4, '0')}`;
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

    const [emsInvoices, rawBillingInvoices, employees, billingUsersMap, companies] = await Promise.all([
      Invoice.find(query)
        .populate('companyId', 'name logo address gst phone email bankDetails themeColor')
        .sort({ invoiceDate: -1, createdAt: -1 })
        .lean(),
      getBillingInvoices(),
      Employee.find({}, '_id name employeeId staffId oldStaffId email phone').lean().catch(() => []),
      getBillingUsersMap(),
      Company.find({}, 'name logo address gst phone email bankDetails themeColor').lean().catch(() => [])
    ]);

    const companyById = new Map(companies.map(c => [String(c._id), c]));

    // Filter Billingsoftware.invoices in-memory using the same query filters and merge by _id (preferring EMS)
    const seenIds = new Set(emsInvoices.map(inv => String(inv._id)));
    const matchingBilling = [];
    for (const bInv of rawBillingInvoices) {
      if (seenIds.has(String(bInv._id))) continue;
      if (type && String(bInv.type || 'invoice').toLowerCase() !== type.toLowerCase()) continue;
      if (paymentStatus && paymentStatus !== 'all' && String(bInv.paymentStatus || '').toLowerCase() !== paymentStatus.toLowerCase()) continue;
      if (companyId && mongoose.Types.ObjectId.isValid(companyId) && String(bInv.companyId || '') !== String(companyId)) continue;
      if (startDate || endDate) {
        const d = new Date(bInv.invoiceDate || bInv.createdAt);
        if (isNaN(d.getTime())) continue;
        if (startDate && d < new Date(startDate)) continue;
        if (endDate) {
          const end = new Date(endDate);
          end.setHours(23, 59, 59, 999);
          if (d > end) continue;
        }
      }
      if (search && search.trim()) {
        const s = search.trim().toLowerCase();
        const hit =
          String(bInv.invoiceNumber || '').toLowerCase().includes(s) ||
          String(bInv.customerName || '').toLowerCase().includes(s) ||
          String(bInv.customerPhone || '').toLowerCase().includes(s) ||
          String(bInv.customerEmail || '').toLowerCase().includes(s);
        if (!hit) continue;
      }
      const populatedComp = bInv.companyId ? (companyById.get(String(bInv.companyId)) || bInv.companyId) : bInv.companyId;
      matchingBilling.push({ ...bInv, companyId: populatedComp });
    }

    const allMerged = [...emsInvoices, ...matchingBilling].sort((a, b) => {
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
      items = [],
      hsnCode = '7321',
      taxRate = 0,
      discount = 0,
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

    // Auto-generate invoice/quotation number if not provided
    const finalNumber = customNumber && customNumber.trim()
      ? customNumber.trim()
      : await generateSequenceNumber(type);

    // Calculate totals
    let subtotal = 0;
    const sanitizedItems = items.map(item => {
      const price = parseFloat(item.price) || 0;
      const qty = parseFloat(item.qty) || 1;
      const total = item.total ? parseFloat(item.total) : (price * qty);
      subtotal += total;
      return {
        productId: item.productId && mongoose.Types.ObjectId.isValid(item.productId) ? item.productId : undefined,
        name: item.name || 'Product',
        price,
        qty,
        total,
        hsn: item.hsn || hsnCode,
        unit: item.unit || 'pcs'
      };
    });

    const parsedDiscount = parseFloat(discount) || 0;
    const taxableValue = Math.max(0, subtotal - parsedDiscount);
    const parsedTaxRate = parseFloat(taxRate) || 0;
    const tax = Math.round((taxableValue * (parsedTaxRate / 100)) * 100) / 100;
    const cgst = parsedTaxRate > 0 ? Math.round((tax / 2) * 100) / 100 : 0;
    const sgst = parsedTaxRate > 0 ? Math.round((tax / 2) * 100) / 100 : 0;
    const grandTotal = Math.round((taxableValue + tax) * 100) / 100;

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

    const newInvoice = new Invoice({
      invoiceNumber: finalNumber,
      customerName: customerName.trim(),
      customerPhone: customerPhone ? customerPhone.trim() : '',
      customerEmail: customerEmail ? customerEmail.trim() : '',
      customerAddress: customerAddress ? customerAddress.trim() : '',
      customerGst: customerGst ? customerGst.trim() : '',
      items: sanitizedItems,
      subtotal,
      taxableValue,
      hsnCode,
      taxRate: parsedTaxRate,
      tax,
      cgst,
      sgst,
      igst: 0,
      discount: parsedDiscount,
      grandTotal,
      paymentStatus,
      type: type.toLowerCase() === 'quotation' ? 'quotation' : 'invoice',
      companyId: validCompanyId,
      company: companyData,
      createdBy: req.user?._id || req.user?.id,
      creatorName: req.user?.name || 'Admin',
      invoiceDate: invoiceDate ? new Date(invoiceDate) : new Date(),
      validUntil: validUntil ? new Date(validUntil) : undefined,
      notes: notes || '',
      terms: terms || '',
      qtyLabel: qtyLabel || 'Qty'
    });

    await newInvoice.save();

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
      items,
      hsnCode,
      taxRate,
      discount,
      paymentStatus,
      companyId,
      invoiceDate,
      validUntil,
      notes,
      terms,
      qtyLabel
    } = req.body;

    // Handle converting Quotation to Invoice
    if (convertQuotationToInvoice || (existing.type === 'quotation' && type === 'invoice')) {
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

    // Re-calculate totals if items or rates updated
    if (items && Array.isArray(items)) {
      let subtotal = 0;
      existing.items = items.map(item => {
        const price = parseFloat(item.price) || 0;
        const qty = parseFloat(item.qty) || 1;
        const total = item.total ? parseFloat(item.total) : (price * qty);
        subtotal += total;
        return {
          productId: item.productId && mongoose.Types.ObjectId.isValid(item.productId) ? item.productId : undefined,
          name: item.name || 'Product',
          price,
          qty,
          total,
          hsn: item.hsn || existing.hsnCode,
          unit: item.unit || 'pcs'
        };
      });
      existing.subtotal = subtotal;
    }

    if (hsnCode !== undefined) existing.hsnCode = hsnCode;
    if (taxRate !== undefined) existing.taxRate = parseFloat(taxRate) || 0;
    if (discount !== undefined) existing.discount = parseFloat(discount) || 0;

    const taxableValue = Math.max(0, existing.subtotal - existing.discount);
    existing.taxableValue = taxableValue;
    existing.tax = Math.round((taxableValue * (existing.taxRate / 100)) * 100) / 100;
    existing.cgst = existing.taxRate > 0 ? Math.round((existing.tax / 2) * 100) / 100 : 0;
    existing.sgst = existing.taxRate > 0 ? Math.round((existing.tax / 2) * 100) / 100 : 0;
    existing.grandTotal = Math.round((taxableValue + existing.tax) * 100) / 100;

    await existing.save();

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
