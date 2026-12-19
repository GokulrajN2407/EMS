import cron from 'node-cron';
import Employee from '../models/Employee.js';
import Department from '../models/Department.js';
import Attendance from '../models/Attendance.js';
import AttendanceRequest from '../models/AttendanceRequest.js';
import Leave from '../models/Leave.js';
import Expense from '../models/Expense.js';
import Complaint from '../models/Complaint.js';
import Invoice from '../models/Invoice.js';
import Product from '../models/Product.js';
import Lead from '../models/Lead.js';
import CoiLead from '../models/CoiLead.js';
import DailyCallingNumber from '../models/DailyCallingNumber.js';
import StoveProduct from '../models/StoveProduct.js';
import Company from '../models/Company.js';
import AssistantKnowledge from '../models/AssistantKnowledge.js';
import DailySiteSnapshot from '../models/DailySiteSnapshot.js';

const CLOSED_LEAD_STATUSES = [
  'Order Confirmed / Converted',
  'Order Confirmed',
  'Converted',
  'Delivered',
  'Not Interested',
  'Cancelled',
  'Closed',
  'Rejected'
];

let knowledgeCache = null;
let isTraining = false;

/**
 * Compute IST YYYY-MM-DD and Date boundaries for any given IST date string.
 */
export const getIstDateBounds = (overrideDateStr = null) => {
  const now = new Date();
  const dateStr =
    overrideDateStr ||
    now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const monthStr = dateStr.slice(0, 7);
  const startOfDay = new Date(`${dateStr}T00:00:00+05:30`);
  const endOfDay = new Date(`${dateStr}T23:59:59.999+05:30`);
  const [y, m] = dateStr.split('-').map(Number);
  const startOfMonth = new Date(`${y}-${String(m).padStart(2, '0')}-01T00:00:00+05:30`);
  return { now, dateStr, monthStr, startOfDay, endOfDay, startOfMonth };
};

/**
 * Extract normalized lowercase lookup tokens from names, codes, and dot-separated strings.
 */
const buildTokens = (...fields) => {
  const tokenSet = new Set();
  for (const field of fields) {
    const raw = String(field || '').trim().toLowerCase();
    if (!raw) continue;
    tokenSet.add(raw);
    const compact = raw.replace(/[\s._-]+/g, '');
    if (compact.length >= 2) tokenSet.add(compact);
    const parts = raw.split(/[\s./_-]+/).filter(Boolean);
    for (const part of parts) {
      if (part.length >= 2) tokenSet.add(part);
    }
  }
  return Array.from(tokenSet);
};

/**
 * Train / rebuild AssistantKnowledge and upsert DailySiteSnapshot strictly from live EMS MongoDB data.
 */
export const runDailySiteTraining = async ({ reason = 'cron', targetDateStr = null } = {}) => {
  if (isTraining) {
    return { skipped: true, reason: 'Training already in progress', knowledge: knowledgeCache };
  }

  isTraining = true;
  const startedAt = Date.now();
  const bounds = getIstDateBounds(targetDateStr);

  try {
    const [
      allEmployees,
      allDepartments,
      allStoves,
      allProducts,
      allCompanies,
      leadStatuses,
      coiStatuses,
      totalLeads,
      leadsCreatedToday,
      overdueLeads,
      directVisitCount,
      pendingForwardCount,
      convertedLeadsCount,
      leadStatusAgg,
      totalCoiLeads,
      coiCreatedToday,
      coiQualifiedCount,
      coiOverdueCount,
      todayAttendance,
      approvedLeavesToday,
      pendingLeaves,
      pendingExpAgg,
      pendingAttReq,
      openComplaints,
      todayInvoices,
      monthInvoiceAgg,
      allPendingInvoiceAgg,
      quotationsMonthCount,
      callingLogsCount,
      totalInvoicesCount
    ] = await Promise.all([
      Employee.find().select('_id name employeeId department designation status').lean(),
      Department.find({ isActive: true }).select('name head').lean(),
      StoveProduct.find().select('_id productId name shortName modelCode category rawCategory price').lean(),
      Product.find().select('_id name barcode modelCode price stock warehouseStock flipkartDemand amazonDemand').lean(),
      Company.find().select('name gst phone email address isDefault').lean(),
      Lead.distinct('status'),
      CoiLead.distinct('status'),
      Lead.countDocuments(),
      Lead.countDocuments({ createdAt: { $gte: bounds.startOfDay, $lte: bounds.endOfDay } }),
      Lead.countDocuments({
        nextFollowUpDate: { $lt: bounds.startOfDay },
        status: { $nin: CLOSED_LEAD_STATUSES }
      }),
      Lead.countDocuments({ status: { $regex: 'direct\\s*visit', $options: 'i' } }),
      Lead.countDocuments({ 'pendingForward.status': 'Pending' }),
      Lead.countDocuments({
        status: { $in: ['Order Confirmed / Converted', 'Order Confirmed', 'Converted', 'Delivered'] }
      }),
      Lead.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      CoiLead.countDocuments(),
      CoiLead.countDocuments({ createdAt: { $gte: bounds.startOfDay, $lte: bounds.endOfDay } }),
      CoiLead.countDocuments({ tretQualified: 'Qualified' }),
      CoiLead.countDocuments({
        nextFollowUpDate: { $lt: bounds.startOfDay },
        status: { $nin: ['Selected / Hired', 'Joined', 'Not Interested', 'Rejected', 'Closed'] }
      }),
      Attendance.find({ date: bounds.dateStr }).select('employee checkIn').lean(),
      Leave.countDocuments({
        status: 'Approved',
        startDate: { $lte: bounds.endOfDay },
        endDate: { $gte: bounds.startOfDay }
      }),
      Leave.countDocuments({ status: 'Pending' }),
      Expense.aggregate([
        { $match: { status: 'Pending' } },
        { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: '$amount' } } }
      ]),
      AttendanceRequest.countDocuments({ status: 'Pending' }),
      Complaint.countDocuments({ status: { $in: ['Open', 'Under Investigation'] } }),
      Invoice.find({
        type: 'invoice',
        invoiceDate: { $gte: bounds.startOfDay, $lte: bounds.endOfDay }
      })
        .select('grandTotal')
        .lean(),
      Invoice.aggregate([
        { $match: { type: 'invoice', invoiceDate: { $gte: bounds.startOfMonth, $lte: bounds.endOfDay } } },
        {
          $group: {
            _id: null,
            count: { $sum: 1 },
            total: { $sum: '$grandTotal' },
            paid: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$grandTotal', 0] } }
          }
        }
      ]),
      Invoice.aggregate([
        { $match: { type: 'invoice', paymentStatus: { $in: ['pending', 'partially_paid'] } } },
        { $group: { _id: null, pendingTotal: { $sum: '$grandTotal' } } }
      ]),
      Invoice.countDocuments({
        type: 'quotation',
        invoiceDate: { $gte: bounds.startOfMonth, $lte: bounds.endOfDay }
      }),
      DailyCallingNumber.countDocuments({ date: bounds.dateStr }),
      Invoice.countDocuments({ type: 'invoice' })
    ]);

    const activeEmployees = allEmployees.filter((e) => e.status === 'Active');
    const deptCounts = activeEmployees.reduce((acc, emp) => {
      const dept = emp.department || 'General';
      acc[dept] = (acc[dept] || 0) + 1;
      return acc;
    }, {});

    const lateThreshold = new Date(`${bounds.dateStr}T10:00:00+05:30`);
    const lateCount = todayAttendance.filter((r) => new Date(r.checkIn) > lateThreshold).length;
    const absentCount = Math.max(0, activeEmployees.length - todayAttendance.length);

    const statusBreakdown = {};
    for (const row of leadStatusAgg) {
      if (row._id) statusBreakdown[row._id] = row.count;
    }

    const lowStockCount = allProducts.filter((p) => (p.stock || 0) <= 5).length;
    const outOfStockCount = allProducts.filter((p) => (p.stock || 0) <= 0).length;
    const totalFlipkartDemand = allProducts.reduce((sum, p) => sum + (Number(p.flipkartDemand) || 0), 0);
    const totalAmazonDemand = allProducts.reduce((sum, p) => sum + (Number(p.amazonDemand) || 0), 0);

    const todayRevenue = todayInvoices.reduce((s, i) => s + (Number(i.grandTotal) || 0), 0);
    const monthBilling = monthInvoiceAgg[0] || { count: 0, total: 0, paid: 0 };
    const pendingDuesTotal = allPendingInvoiceAgg[0]?.pendingTotal || 0;
    const pendingExpenses = pendingExpAgg[0] || { count: 0, amount: 0 };

    await DailySiteSnapshot.findOneAndUpdate(
      { date: bounds.dateStr },
      {
        $set: {
          date: bounds.dateStr,
          attendance: {
            activeStaff: activeEmployees.length,
            present: todayAttendance.length,
            absent: absentCount,
            lateAfter10: lateCount,
            onApprovedLeave: approvedLeavesToday
          },
          leads: {
            total: totalLeads,
            createdToday: leadsCreatedToday,
            directVisits: directVisitCount,
            overdueFollowups: overdueLeads,
            pendingForwards: pendingForwardCount,
            convertedTotal: convertedLeadsCount,
            statusBreakdown
          },
          coiLeads: {
            total: totalCoiLeads,
            createdToday: coiCreatedToday,
            qualified: coiQualifiedCount,
            overdueFollowups: coiOverdueCount
          },
          billing: {
            invoicesToday: todayInvoices.length,
            revenueToday: todayRevenue,
            invoicesMonth: monthBilling.count,
            revenueMonth: monthBilling.total,
            collectedMonth: monthBilling.paid,
            pendingDuesTotal,
            quotationsMonth: quotationsMonthCount
          },
          inventory: {
            totalSkus: allProducts.length,
            lowStockCount,
            outOfStockCount,
            totalFlipkartDemand,
            totalAmazonDemand
          },
          requests: {
            pendingLeaves,
            pendingExpenses: pendingExpenses.count,
            pendingExpensesAmount: pendingExpenses.amount,
            pendingAttReg: pendingAttReq,
            openComplaints
          },
          callingNumbersLogged: callingLogsCount,
          trainedAt: new Date()
        }
      },
      { upsert: true, new: true }
    );

    const snapshotCount = await DailySiteSnapshot.countDocuments();
    const durationMs = Date.now() - startedAt;

    const existing = await AssistantKnowledge.findOne({ key: 'primary' }).select('trainingMeta.totalTrainingRuns').lean();
    const prevRuns = existing?.trainingMeta?.totalTrainingRuns || 0;

    const updatedKnowledge = await AssistantKnowledge.findOneAndUpdate(
      { key: 'primary' },
      {
        $set: {
          key: 'primary',
          employees: allEmployees.map((e) => ({
            _id: e._id,
            name: e.name,
            employeeId: e.employeeId,
            department: e.department || '',
            designation: e.designation || '',
            status: e.status || 'Active',
            tokens: buildTokens(e.name, e.employeeId)
          })),
          departments: allDepartments.map((d) => ({
            name: d.name,
            head: d.head || '',
            staffCount: deptCounts[d.name] || 0
          })),
          leadStatuses: leadStatuses.filter(Boolean),
          coiStatuses: coiStatuses.filter(Boolean),
          stoves: allStoves.map((s) => ({
            _id: s._id,
            productId: s.productId || '',
            name: s.name || '',
            shortName: s.shortName || '',
            modelCode: s.modelCode || '',
            category: s.category || '',
            rawCategory: s.rawCategory || '',
            price: Number(s.price) || 0,
            tokens: buildTokens(s.name, s.shortName, s.modelCode, s.productId)
          })),
          products: allProducts.map((p) => ({
            _id: p._id,
            name: p.name,
            barcode: p.barcode || '',
            modelCode: p.modelCode || '',
            price: Number(p.price) || 0,
            stock: Number(p.stock) || 0,
            warehouseStock: Number(p.warehouseStock) || 0,
            tokens: buildTokens(p.name, p.barcode, p.modelCode)
          })),
          companies: allCompanies.map((c) => ({
            name: c.name,
            gst: c.gst || '',
            phone: c.phone || '',
            email: c.email || '',
            address: c.address || '',
            isDefault: Boolean(c.isDefault)
          })),
          'trainingMeta.lastTrainedAt': new Date(),
          'trainingMeta.lastTrainedDateStr': bounds.dateStr,
          'trainingMeta.durationMs': durationMs,
          'trainingMeta.triggeredBy': reason,
          'trainingMeta.totalTrainingRuns': prevRuns + 1,
          'trainingMeta.counts': {
            employees: allEmployees.length,
            departments: allDepartments.length,
            stoves: allStoves.length,
            products: allProducts.length,
            leads: totalLeads,
            coiLeads: totalCoiLeads,
            invoices: totalInvoicesCount,
            snapshots: snapshotCount
          }
        }
      },
      { upsert: true, new: true }
    ).lean();

    knowledgeCache = updatedKnowledge;
    console.log(
      `[Site Trainer] Trained on EMS data (${reason}) in ${durationMs}ms | Staff:${allEmployees.length} Leads:${totalLeads} Stoves:${allStoves.length} Snapshots:${snapshotCount}`
    );

    return { skipped: false, durationMs, knowledge: updatedKnowledge };
  } catch (error) {
    console.error('[Site Trainer] Error during daily site training:', error);
    throw error;
  } finally {
    isTraining = false;
  }
};

/**
 * Return cached or DB AssistantKnowledge; automatically trains if missing or from an older IST day.
 */
export const getTrainedKnowledge = async () => {
  const { dateStr } = getIstDateBounds();

  if (knowledgeCache?.trainingMeta?.lastTrainedDateStr === dateStr) {
    return knowledgeCache;
  }

  const dbDoc = await AssistantKnowledge.findOne({ key: 'primary' }).lean();
  if (dbDoc && dbDoc.trainingMeta?.lastTrainedDateStr === dateStr) {
    knowledgeCache = dbDoc;
    return knowledgeCache;
  }

  const res = await runDailySiteTraining({ reason: dbDoc ? 'daily_rollover' : 'on_demand' });
  return res.knowledge || dbDoc;
};

/**
 * Record unmatched query phrasing (capped to recent 40 unique terms) so daily review identifies gaps.
 */
export const recordUnmatchedQuery = async (rawQuery) => {
  try {
    const clean = String(rawQuery || '').trim().slice(0, 120);
    if (clean.length < 3) return;
    const lower = clean.toLowerCase();

    const doc = await AssistantKnowledge.findOne({ key: 'primary' }).select('unmatchedQueries');
    if (!doc) return;

    const existing = doc.unmatchedQueries.find((q) => q.text.toLowerCase() === lower);
    if (existing) {
      existing.count += 1;
      existing.lastAskedAt = new Date();
    } else {
      doc.unmatchedQueries.unshift({ text: clean, count: 1, lastAskedAt: new Date() });
      if (doc.unmatchedQueries.length > 40) {
        doc.unmatchedQueries = doc.unmatchedQueries.slice(0, 40);
      }
    }
    await doc.save();
    if (knowledgeCache) {
      knowledgeCache.unmatchedQueries = doc.unmatchedQueries;
    }
  } catch {
    // Non-critical telemetry
  }
};

/**
 * Schedule automated daily site-data training jobs in IST.
 */
export const startAssistantTrainerCron = () => {
  const timezone = process.env.TIMEZONE || 'Asia/Kolkata';

  const schedules = [
    { expr: '5 0 * * *', reason: 'cron_midnight_rollover', label: '12:05 AM IST' },
    { expr: '0 9 * * *', reason: 'cron_morning_sync', label: '09:00 AM IST' },
    { expr: '0 14 * * *', reason: 'cron_midday_refresh', label: '02:00 PM IST' },
    { expr: '5 20 * * *', reason: 'cron_eod_snapshot', label: '08:05 PM IST' }
  ];

  for (const job of schedules) {
    if (!cron.validate(job.expr)) continue;
    cron.schedule(
      job.expr,
      async () => {
        try {
          await runDailySiteTraining({ reason: job.reason });
        } catch (err) {
          console.error(`[Site Trainer Cron ${job.label}] Failed:`, err.message);
        }
      },
      { scheduled: true, timezone }
    );
  }

  console.log(
    `[Site Trainer Cron] Scheduled daily EMS auto-training (00:05, 09:00, 14:00, 20:05 IST).`
  );

  // Startup catch-up training (6 seconds after MongoDB connects)
  setTimeout(async () => {
    try {
      await runDailySiteTraining({ reason: 'startup_sync' });
    } catch (err) {
      console.error('[Site Trainer Startup] Failed:', err.message);
    }
  }, 6000);
};
