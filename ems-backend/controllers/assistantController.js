import Employee from '../models/Employee.js';
import Attendance from '../models/Attendance.js';
import AttendanceRequest from '../models/AttendanceRequest.js';
import Leave from '../models/Leave.js';
import Expense from '../models/Expense.js';
import Complaint from '../models/Complaint.js';
import NpcDocument from '../models/NpcDocument.js';
import Payslip from '../models/Payslip.js';
import Invoice from '../models/Invoice.js';
import Product from '../models/Product.js';
import Lead from '../models/Lead.js';
import CoiLead from '../models/CoiLead.js';
import DailyCallingNumber from '../models/DailyCallingNumber.js';
import StoveProduct from '../models/StoveProduct.js';
import Task from '../models/Task.js';
import Holiday from '../models/Holiday.js';
import ActivityLog from '../models/ActivityLog.js';
import DailySiteSnapshot from '../models/DailySiteSnapshot.js';
import { calculateShippingRate, lookupLocationOrPincode, STOVE_CATALOGUE } from '../services/shiprocketService.js';
import { classifyQueryWithGemini, answerGeneralWithGemini } from '../services/geminiHelper.js';
import {
  getIstDateBounds,
  getTrainedKnowledge,
  runDailySiteTraining,
  recordUnmatchedQuery
} from '../services/assistantTrainerCron.js';

const LEAD_MANAGER_EMP_IDS = ['TSMG018'];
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

const QUERY_STOP_WORDS = new Set([
  'the', 'for', 'and', 'with', 'from', 'who', 'what', 'when', 'where', 'which', 'how',
  'many', 'much', 'show', 'give', 'tell', 'find', 'get', 'list', 'all', 'today', 'inniku',
  'yesterday', 'nethu', 'this', 'last', 'week', 'month', 'year', 'day', 'days', 'lead',
  'leads', 'leadz', 'task', 'tasks', 'call', 'calls', 'calling', 'absent', 'present',
  'late', 'check', 'checkin', 'checkout', 'status', 'pending', 'approval', 'approvals',
  'approve', 'leave', 'leaves', 'expense', 'expenses', 'claim', 'invoice', 'invoices',
  'quote', 'quotation', 'quotations', 'bill', 'billing', 'revenue', 'due', 'dues', 'paid',
  'unpaid', 'payment', 'stock', 'stocks', 'inventory', 'flipkart', 'amazon', 'warehouse',
  'stove', 'stoves', 'tawa', 'dosa', 'price', 'prices', 'rate', 'rates', 'shipping',
  'courier', 'shiprocket', 'pincode', 'holiday', 'holidays', 'chutti', 'salary', 'payslip',
  'payslips', 'payroll', 'summary', 'digest', 'report', 'overview', 'pulse', 'train',
  'trained', 'training', 'retrain', 'sync', 'cron', 'snapshot', 'snapshots', 'data',
  'company', 'office', 'gst', 'bank', 'ifsc', 'address', 'policy', 'rules', 'help',
  'test', 'coi', 'trainer', 'trainers', 'tret', 'direct', 'visit', 'visits', 'forward',
  'forwards', 'request', 'requests', 'number', 'numbers', 'employee', 'staff', 'details',
  'info', 'about', 'lookup', 'search', 'npc', 'complaint', 'complaints', 'ticket', 'compare',
  'trend', 'history', 'yesterday', 'tomorrow', 'yesterday', 'evlo', 'yaaru', 'yaar',
  'enna', 'entha', 'panna', 'iruku', 'kudu', 'sollu', 'kaatu', 'update', 'please', 'pls',
  'assist', 'assistant', 'hello', 'vanakkam', 'hai', 'hey', 'ethana', 'yaru',
  'epdi', 'unga', 'enoda', 'ennoda', 'namma', 'kitta', 'athigam', 'kammi', 'list',
  'count', 'total', 'details', 'team', 'department', 'staffs', 'employees', 'members',
  'birthday', 'birthdays', 'dob', 'joined', 'join', 'blood', 'group', 'activity', 'logs',
  'cheapest', 'lowest', 'highest', 'costliest', 'urgent', 'priority', 'wise', 'thanks',
  'thank', 'nandri', 'super', 'good', 'great', 'cool', 'nice', 'okay', 'seri', 'under'
]);

const formatINR = (val = 0) => `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;

const formatPhone91 = (phone) => {
  if (!phone) return '—';
  const raw = String(phone).trim();
  const digits = raw.replace(/\D/g, '');
  if (!digits) return raw;
  const ten = digits.length >= 10 ? digits.slice(-10) : digits;
  return `+91 ${ten}`;
};

const formatIstTime = (dt) => {
  if (!dt) return '—';
  return new Date(dt).toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
};

const formatShortDate = (dt) => {
  if (!dt) return '—';
  return new Date(dt).toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
};

const shiftIstDateStr = (dateStr, deltaDays) => {
  const base = new Date(`${dateStr}T12:00:00+05:30`);
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return base.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
};

const checkRoles = (user) => {
  const isAdmin = user?.role === 'admin';
  const empId = String(user?.employeeId || '').toUpperCase();
  const dept = String(user?.department || '').toLowerCase();
  const isLeadManager = isAdmin || LEAD_MANAGER_EMP_IDS.includes(empId);
  const isMarketing = isAdmin || isLeadManager || dept.includes('marketing') || dept.includes('sales');
  return { isAdmin, isLeadManager, isMarketing, empId };
};

const escapeRegex = (str) => String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Bounded edit distance (Damerau-Levenshtein style) for fuzzy typo tolerance without external deps.
 */
const editDistance = (a = '', b = '') => {
  if (a === b) return 0;
  const al = a.length;
  const bl = b.length;
  if (Math.abs(al - bl) > 2) return 3;
  const prev = Array.from({ length: bl + 1 }, (_, j) => j);
  const curr = new Array(bl + 1).fill(0);
  for (let i = 1; i <= al; i++) {
    curr[0] = i;
    for (let j = 1; j <= bl; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= bl; j++) prev[j] = curr[j];
  }
  return prev[bl];
};

/**
 * Check if any word in query fuzzy-matches a single target keyword (handles typos like "attandance", "invoce").
 */
const fuzzyHasToken = (queryWords, target) => {
  if (!target || target.includes(' ') || target.length < 4) return false;
  const maxErr = target.length >= 7 ? 2 : 1;
  return queryWords.some((w) => w.length >= 4 && editDistance(w, target) <= maxErr);
};

/**
 * Extract date range/day intent from natural phrasing (today, yesterday, last 7 days, last month, explicit date).
 */
const extractDateContext = (msg, today) => {
  // Explicit ISO YYYY-MM-DD
  const isoMatch = msg.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (isoMatch) {
    const bounds = getIstDateBounds(isoMatch[1]);
    return { mode: 'day', label: isoMatch[1], isToday: isoMatch[1] === today.dateStr, ...bounds };
  }

  // Explicit DD-MM-YYYY or DD/MM/YYYY
  const dmyMatch = msg.match(/\b(\d{1,2})[-/](\d{1,2})[-/](20\d{2})\b/);
  if (dmyMatch) {
    const [, dd, mm, yyyy] = dmyMatch;
    const dateStr = `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
    const bounds = getIstDateBounds(dateStr);
    return { mode: 'day', label: dateStr, isToday: dateStr === today.dateStr, ...bounds };
  }

  // Natural month+day (e.g. "dec 1", "dec1", "1 dec", "december 1st", "10 nov 2026")
  const MONTHS = {
    jan: '01', january: '01', feb: '02', february: '02', mar: '03', march: '03',
    apr: '04', april: '04', may: '05', jun: '06', june: '06',
    jul: '07', july: '07', aug: '08', august: '08', sep: '09', sept: '09', september: '09',
    oct: '10', october: '10', nov: '11', november: '11', dec: '12', december: '12'
  };
  const mdyMatch = msg.match(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s*[-/]?\s*(\d{1,2})(?:st|nd|rd|th)?(?:\s*,?\s*(20\d{2}))?\b/i);
  const dmyWordMatch = !mdyMatch && msg.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s*[-/]?\s*(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s*,?\s*(20\d{2}))?\b/i);
  if (mdyMatch || dmyWordMatch) {
    const mName = (mdyMatch ? mdyMatch[1] : dmyWordMatch[2]).toLowerCase();
    const dayNum = Number(mdyMatch ? mdyMatch[2] : dmyWordMatch[1]);
    const yr = (mdyMatch ? mdyMatch[3] : dmyWordMatch[3]) || today.dateStr.slice(0, 4);
    const mm = MONTHS[mName];
    if (mm && dayNum >= 1 && dayNum <= 31) {
      const dateStr = `${yr}-${mm}-${String(dayNum).padStart(2, '0')}`;
      const bounds = getIstDateBounds(dateStr);
      return { mode: 'day', label: dateStr, isToday: dateStr === today.dateStr, ...bounds };
    }
  }

  if (/\b(yesterday|nethu|munnaadi)\b/i.test(msg)) {
    const dateStr = shiftIstDateStr(today.dateStr, -1);
    const bounds = getIstDateBounds(dateStr);
    return { mode: 'day', label: `Yesterday (${dateStr})`, isToday: false, ...bounds };
  }

  if (/\b(last month|previous month|pona masam|prev month)\b/i.test(msg)) {
    const [y, m] = today.dateStr.split('-').map(Number);
    const prevYear = m === 1 ? y - 1 : y;
    const prevMonth = m === 1 ? 12 : m - 1;
    const prevMonthStr = `${prevYear}-${String(prevMonth).padStart(2, '0')}`;
    const startOfPeriod = new Date(`${prevMonthStr}-01T00:00:00+05:30`);
    const lastDayDate = new Date(Date.UTC(prevYear, prevMonth, 0));
    const endDateStr = `${prevMonthStr}-${String(lastDayDate.getUTCDate()).padStart(2, '0')}`;
    const endOfPeriod = new Date(`${endDateStr}T23:59:59.999+05:30`);
    return {
      mode: 'last_month',
      label: `Last Month (${prevMonthStr})`,
      monthStr: prevMonthStr,
      startOfMonth: startOfPeriod,
      startOfDay: startOfPeriod,
      endOfDay: endOfPeriod,
      dateStr: today.dateStr,
      isToday: false
    };
  }

  if (/\b(last 7 days|last week|7 days|weekly|trend|week)\b/i.test(msg)) {
    const startStr = shiftIstDateStr(today.dateStr, -6);
    const startBounds = getIstDateBounds(startStr);
    return {
      mode: 'week',
      label: `Last 7 Days (${startStr} to ${today.dateStr})`,
      startStr,
      startOfPeriod: startBounds.startOfDay,
      endOfPeriod: today.endOfDay,
      isToday: false,
      ...today
    };
  }

  if (/\b(this month|intha masam|monthly)\b/i.test(msg)) {
    return {
      mode: 'month',
      label: `This Month (${today.monthStr})`,
      isToday: false,
      ...today
    };
  }

  return {
    mode: 'day',
    label: `Today (${today.dateStr})`,
    isToday: true,
    ...today
  };
};

/**
 * Resolve any employee referenced in the query using the daily trained AssistantKnowledge employee dictionary.
 */
const extractEmployeeEntity = (rawMsg, knowledge) => {
  const employees = knowledge?.employees || [];
  if (employees.length === 0) return null;

  const lower = rawMsg.toLowerCase();

  // Pass 1: Direct employeeId match (e.g., TSMG018, TSMGI004)
  const idMatch = lower.match(/\btsmg[a-z]*\d+\b/i);
  if (idMatch) {
    const foundById = employees.find((e) => e.employeeId.toLowerCase() === idMatch[0].toLowerCase());
    if (foundById) return foundById;
  }

  // Pass 2: Full name match (excluding generic words)
  for (const emp of employees) {
    const cleanName = emp.name.toLowerCase().trim();
    if (cleanName.length >= 3 && !QUERY_STOP_WORDS.has(cleanName) && lower.includes(cleanName)) {
      return emp;
    }
  }

  // Pass 3: Word token matching against trained tokens (supports partial first/last names like "banu", "deepak", "ganga")
  const rawWords = lower
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !QUERY_STOP_WORDS.has(w));

  let bestEmp = null;
  let bestScore = 0;

  for (const emp of employees) {
    const tokens = emp.tokens || [];
    let score = 0;
    for (const word of rawWords) {
      for (const tok of tokens) {
        if (tok === word) {
          score += tok.length + 5;
        } else if (tok.length >= 4 && word.length >= 4 && (tok.startsWith(word) || word.startsWith(tok))) {
          score += Math.min(tok.length, word.length);
        } else if (tok.length >= 4 && word.length >= 4 && editDistance(word, tok) <= 1) {
          score += tok.length;
        }
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestEmp = emp;
    }
  }

  // Also allow explicit "staff test" / "employee test" for TSMG100 Test account
  if (!bestEmp && /\b(staff|employee)\s+test\b/i.test(lower)) {
    bestEmp = employees.find((e) => e.name.toLowerCase() === 'test') || null;
  }

  return bestScore >= 6 ? bestEmp : null;
};

/**
 * Resolve department mentioned in message from dynamically trained AssistantKnowledge.departments.
 */
const extractDepartmentEntity = (rawMsg, knowledge) => {
  const depts = knowledge?.departments || [];
  const lower = rawMsg.toLowerCase();
  for (const d of depts) {
    const nameLow = d.name.toLowerCase();
    if (lower.includes(nameLow)) return d;
    const words = nameLow.split(/\s+/).filter((w) => w.length >= 5);
    if (words.some((w) => lower.includes(w))) {
      return d;
    }
  }
  return null;
};

/**
 * Resolve specific stove/tawa model dynamically using trained stoves index (ignores generic category words unless narrowing to dosa/tawa).
 */
const STOVE_GENERIC_WORDS = new Set(['stove', 'stoves', 'rocket', 'model', 'models', 'price', 'prices', 'list', 'catalogue', 'catalog', 'rate', 'rates', 'live', 'show', 'all']);

const extractStoveEntity = (rawMsg, knowledge) => {
  const stoves = knowledge?.stoves || [];
  const compactMsg = rawMsg.toLowerCase().replace(/[\s]+/g, '');
  const modelToken = rawMsg.match(/\b(m\s?10|m\s?[1-9]|dosa|tawa|2\s*['x/]\s*2|2\s*['x/]\s*3|2\s*['x/]\s*4|2\.5)\b/i);
  const needle = modelToken ? modelToken[0].toLowerCase().replace(/\s+/g, '') : '';

  if (needle) {
    const matched = stoves.filter((s) =>
      `${s.modelCode} ${s.shortName} ${s.name} ${s.productId} ${s.category} ${s.rawCategory}`.toLowerCase().replace(/\s+/g, '').includes(needle)
    );
    if (matched.length > 0) return matched;
  }

  return stoves.filter((s) =>
    (s.tokens || []).some(
      (t) =>
        t.length >= 4 &&
        !STOVE_GENERIC_WORDS.has(t) &&
        compactMsg.includes(t.replace(/\s+/g, ''))
    )
  );
};

/**
 * Weighted intent detection across all EMS modules with Thanglish phrases + fuzzy typo fallback.
 */
const detectBestIntent = (rawMsg, msg, { dateCtx, employeeEntity }) => {
  if (/^(hi+|hello+|hey+|hai+|vanakkam|namaste|good\s*(morning|afternoon|evening)|gm|ge)[!.,?\s]*$/i.test(rawMsg)) {
    return 'greeting';
  }
  if (/^(thanks?|thank\s*you|nandri|ok(ay)?(\s*da)?|super+|nice|good|great|cool|seri|done)[!.,?\s]*$/i.test(rawMsg)) {
    return 'conversational_ack';
  }
  if (
    /^(who\s+are\s+you|what\s+(is|s)\s+your\s+name|unoda\s+name\s+enna|un\s+name\s+enna|un\s+peru\s+enna|nee\s+ya?ru|unna\s+ya?ru|how\s+are\s+you|epdi\s+iruka|are\s+you\s+trained)[?!.,\s]*$/i.test(rawMsg) ||
    /(what\s+(are\s+the\s+things\s+)?(you\s+(can|will)\s+do|can\s+you\s+do)|enna\s+(laam\s+)?panna\s+mudiyum|unna\s+vachi\s+enna\s+panna)/i.test(rawMsg)
  ) {
    return 'meta_identity';
  }

  if (
    /\b(write\d*|draft|compose|generate|explain|difference\s+between|compare|translate|whatsapp\s+message)\b/i.test(rawMsg) &&
    !/\b(price\s+list|courier\s+rate|shipping\s+rate)\b/i.test(rawMsg)
  ) {
    return 'general_ai';
  }

  if (/\b(inv|invoice|qtn|qt)[-\s]?\d+\b/i.test(rawMsg)) {
    return 'billing';
  }

  // City names shipped or 6-digit pincode + delivery/courier keywords
  const cityHints = /(chennai|madurai|coimbatore|salem|trichy|tirupur|erode|hosur|vellore|tirunelveli|tuticorin|thoothukudi|thanjavur|karur|namakkal|nagercoil|bengaluru|bangalore|mumbai|delhi|hyderabad|pune|kolkata)/i;
  if (
    (/\b(\d{6})\b/.test(rawMsg) && /(ship|courier|delivery|rate|charge|pincode|rocket|m\s?\d)/i.test(msg)) ||
    /(shiprocket|courier|shipping|delivery charge|delivery rate|pincode|freight|parcel)/i.test(msg) ||
    (cityHints.test(msg) && /(rate|charge|delivery|ship|courier|send)/i.test(msg))
  ) {
    return 'shipping';
  }

  // Explicit code lookups (INV-..., QT-..., CMP-...)
  if (/\b(inv|qt)-/i.test(msg)) return 'billing';
  if (/\bcmp-/i.test(msg)) return 'requests';

  // Approved leave TODAY vs Pending leave approvals disambiguation
  if (/(who is on leave|on leave today|approved leave|leave today|inniku leave|yaaru leave|yaar leave)/i.test(msg) && !/(pending|approval|apply|request)/i.test(msg)) {
    return 'attendance';
  }

  const queryWords = msg
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  const rules = [
    {
      intent: 'training_retrain',
      phrases: [
        { k: 'retrain', w: 12 },
        { k: 'train now', w: 12 },
        { k: 'update training', w: 12 },
        { k: 'rebuild knowledge', w: 12 },
        { k: 'sync site data', w: 12 },
        { k: 'refresh index', w: 11 }
      ]
    },
    {
      intent: 'training_status',
      phrases: [
        { k: 'training status', w: 12 },
        { k: 'last trained', w: 12 },
        { k: 'site training', w: 11 },
        { k: 'knowledge base', w: 11 },
        { k: 'what did you learn', w: 11 },
        { k: 'cron status', w: 11 },
        { k: 'cron schedule', w: 12 },
        { k: 'daily sync', w: 10 },
        { k: 'snapshots', w: 9 },
        { k: 'unmatched', w: 9 }
      ]
    },
    {
      intent: 'activity_logs',
      phrases: [
        { k: 'activity log', w: 12 },
        { k: 'activity logs', w: 12 },
        { k: 'audit log', w: 12 },
        { k: 'recent activity', w: 12 },
        { k: 'what happened today', w: 12 },
        { k: 'recent changes', w: 11 }
      ]
    },
    {
      intent: 'employees_directory',
      phrases: [
        { k: 'how many staff', w: 12 },
        { k: 'how many employee', w: 12 },
        { k: 'total employee', w: 12 },
        { k: 'total staff', w: 12 },
        { k: 'active staff', w: 10 },
        { k: 'inactive staff', w: 12 },
        { k: 'employees list', w: 12 },
        { k: 'staff list', w: 12 },
        { k: 'team list', w: 12 },
        { k: 'team members', w: 11 },
        { k: 'marketing team', w: 12 },
        { k: 'software team', w: 12 },
        { k: 'team', w: 8 },
        { k: 'birthday', w: 12 },
        { k: 'blood group', w: 12 },
        { k: 'joined', w: 10 },
        { k: 'new joiner', w: 12 },
        { k: 'recent joiner', w: 14 },
        { k: 'joiners', w: 12 },
        { k: 'employees', w: 8 },
        { k: 'staffs', w: 8 }
      ]
    },
    {
      intent: 'forward_requests',
      phrases: [
        { k: 'forward', w: 10 },
        { k: 'call forward', w: 12 },
        { k: 'pending forward', w: 13 },
        { k: 'transfer request', w: 11 }
      ]
    },
    {
      intent: 'direct_visit',
      phrases: [
        { k: 'direct visit', w: 13 },
        { k: 'walk in', w: 10 },
        { k: 'visit lead', w: 11 }
      ]
    },
    {
      intent: 'coi_leads',
      phrases: [
        { k: 'coi', w: 12 },
        { k: 'trainer', w: 10 },
        { k: 'tret', w: 12 },
        { k: 'chemy reach', w: 11 },
        { k: 'hiring', w: 9 },
        { k: 'candidate', w: 8 }
      ]
    },
    {
      intent: 'calling_numbers',
      phrases: [
        { k: 'calling number', w: 12 },
        { k: 'calling numbers', w: 12 },
        { k: 'daily number', w: 12 },
        { k: 'sim', w: 9 },
        { k: 'calling', w: 7 },
        { k: 'entha number', w: 11 }
      ]
    },
    {
      intent: 'leads',
      phrases: [
        { k: 'employee wise lead', w: 13 },
        { k: 'team lead report', w: 13 },
        { k: 'lead breakdown', w: 12 },
        { k: 'most overdue', w: 12 },
        { k: 'overdue lead', w: 11 },
        { k: 'overdue follow', w: 11 },
        { k: 'urgent lead', w: 12 },
        { k: 'high priority lead', w: 12 },
        { k: 'lead', w: 8 },
        { k: 'leads', w: 8 },
        { k: 'follow up', w: 9 },
        { k: 'followup', w: 9 },
        { k: 'overdue', w: 8 },
        { k: 'enquiry', w: 8 },
        { k: 'pipeline', w: 9 },
        { k: 'interested', w: 7 },
        { k: 'order confirmed', w: 9 },
        { k: 'converted', w: 8 },
        { k: 'athigama', w: 7 }
      ]
    },
    {
      intent: 'inventory',
      phrases: [
        { k: 'low stock', w: 11 },
        { k: 'out of stock', w: 11 },
        { k: 'zero stock', w: 11 },
        { k: 'flipkart', w: 11 },
        { k: 'amazon', w: 10 },
        { k: 'warehouse', w: 9 },
        { k: 'inventory', w: 9 },
        { k: 'stock', w: 8 },
        { k: 'sku', w: 8 },
        { k: 'demand', w: 8 },
        { k: 'product', w: 6 }
      ]
    },
    {
      intent: 'stoves',
      phrases: [
        { k: 'stove price', w: 12 },
        { k: 'price list', w: 11 },
        { k: 'cheapest stove', w: 12 },
        { k: 'lowest price', w: 12 },
        { k: 'highest price', w: 12 },
        { k: 'costliest stove', w: 12 },
        { k: 'catalogue', w: 11 },
        { k: 'catalog', w: 11 },
        { k: 'dosa tawa', w: 11 },
        { k: 'stove', w: 9 },
        { k: 'tawa', w: 9 },
        { k: 'dosa', w: 8 },
        { k: 'rocket stove', w: 11 },
        { k: 'rate', w: 5 },
        { k: 'price', w: 5 }
      ]
    },
    {
      intent: 'billing',
      phrases: [
        { k: 'invoice', w: 10 },
        { k: 'quotation', w: 10 },
        { k: 'quote', w: 9 },
        { k: 'billing', w: 9 },
        { k: 'revenue', w: 9 },
        { k: 'pending due', w: 11 },
        { k: 'dues', w: 10 },
        { k: 'unpaid', w: 9 },
        { k: 'collection', w: 8 },
        { k: 'payment', w: 7 },
        { k: 'bill', w: 6 }
      ]
    },
    {
      intent: 'payslips',
      phrases: [
        { k: 'payslip', w: 12 },
        { k: 'salary', w: 11 },
        { k: 'payroll', w: 11 },
        { k: 'net pay', w: 10 },
        { k: 'lop', w: 8 }
      ]
    },
    {
      intent: 'requests',
      phrases: [
        { k: 'pending approval', w: 12 },
        { k: 'approvals', w: 10 },
        { k: 'approval', w: 9 },
        { k: 'leave request', w: 11 },
        { k: 'expense', w: 9 },
        { k: 'claim', w: 8 },
        { k: 'complaint', w: 9 },
        { k: 'regulariz', w: 10 },
        { k: 'npc', w: 9 },
        { k: 'ticket', w: 8 },
        { k: 'leave', w: 6 }
      ]
    },
    {
      intent: 'attendance',
      phrases: [
        { k: 'who is absent', w: 12 },
        { k: 'not checked in', w: 12 },
        { k: 'late comers', w: 12 },
        { k: 'who came late', w: 12 },
        { k: 'who is present', w: 12 },
        { k: 'attendance', w: 10 },
        { k: 'absent', w: 9 },
        { k: 'present', w: 9 },
        { k: 'check in', w: 9 },
        { k: 'checkin', w: 9 },
        { k: 'check out', w: 9 },
        { k: 'checkout', w: 9 },
        { k: 'late', w: 9 },
        { k: 'punch', w: 8 },
        { k: 'yaar varala', w: 11 },
        { k: 'yaaru varala', w: 11 },
        { k: 'varala', w: 9 },
        { k: 'kiosk', w: 8 }
      ]
    },
    {
      intent: 'tasks',
      phrases: [
        { k: 'leaderboard', w: 11 },
        { k: 'points', w: 9 },
        { k: 'task', w: 9 },
        { k: 'tasks', w: 9 },
        { k: 'rank', w: 8 },
        { k: 'score', w: 8 },
        { k: 'top performer', w: 11 }
      ]
    },
    {
      intent: 'holidays',
      phrases: [
        { k: 'holiday', w: 11 },
        { k: 'holidays', w: 11 },
        { k: 'festival', w: 10 },
        { k: 'chutti', w: 11 }
      ]
    },
    {
      intent: 'company_policy',
      phrases: [
        { k: 'gst', w: 11 },
        { k: 'ifsc', w: 11 },
        { k: 'bank detail', w: 11 },
        { k: 'company detail', w: 11 },
        { k: 'office address', w: 11 },
        { k: 'paid leave policy', w: 12 },
        { k: 'leave policy', w: 11 },
        { k: 'auto checkout', w: 10 },
        { k: 'policy', w: 9 },
        { k: 'departments', w: 9 },
        { k: 'what can you do', w: 11 },
        { k: 'help', w: 8 },
        { k: 'enna panna mudiyum', w: 12 }
      ]
    },
    {
      intent: 'digest',
      phrases: [
        { k: 'company summary', w: 11 },
        { k: 'today summary', w: 11 },
        { k: 'yesterday summary', w: 12 },
        { k: '7 days trend', w: 12 },
        { k: 'whatsapp summary', w: 12 },
        { k: 'everything about today', w: 11 },
        { k: 'compare', w: 9 },
        { k: 'digest', w: 10 },
        { k: 'pulse', w: 10 },
        { k: 'overview', w: 9 },
        { k: 'summary', w: 8 },
        { k: 'trend', w: 8 },
        { k: 'inniku status', w: 10 },
        { k: 'report', w: 4 }
      ]
    }
  ];

  // Pass 1: Exact substring scoring
  let bestIntent = null;
  let highestScore = 0;

  for (const rule of rules) {
    let score = 0;
    for (const p of rule.phrases) {
      if (msg.includes(p.k)) {
        score += p.w;
      }
    }
    if (score > highestScore) {
      highestScore = score;
      bestIntent = rule.intent;
    }
  }

  // Pass 2: Fuzzy typo-tolerant matching if no strong exact match hit
  if (!bestIntent) {
    for (const rule of rules) {
      let fuzzyScore = 0;
      for (const p of rule.phrases) {
        if (fuzzyHasToken(queryWords, p.k)) {
          fuzzyScore += Math.max(p.w - 2, 4);
        }
      }
      if (fuzzyScore > highestScore) {
        highestScore = fuzzyScore;
        bestIntent = rule.intent;
      }
    }
  }

  // Handle stove model keywords like "M8", "M7", "M10" even without saying "price"
  if (!bestIntent && /\b(m\s?10|m\s?[1-9])\b/i.test(msg)) {
    return 'stoves';
  }

  // If user asked "yesterday" / "last 7 days" without topic words, show Digest/Snapshot trend!
  if (!bestIntent && !employeeEntity && dateCtx.mode !== 'day') {
    return 'digest';
  }
  if (!bestIntent && !employeeEntity && /\b(yesterday|nethu)\b/i.test(msg)) {
    return 'digest';
  }

  return bestIntent;
};

/**
 * Build Admin / MD Digest (Today live OR Yesterday/Historical Snapshot OR 7-day trend).
 */
async function handleAdminDigest(today, dateCtx) {
  // Weekly / 7-day trend from daily trained snapshots
  if (dateCtx.mode === 'week') {
    const snapshots = await DailySiteSnapshot.find({
      date: { $gte: dateCtx.startStr, $lte: today.dateStr }
    })
      .sort({ date: -1 })
      .lean();

    if (snapshots.length === 0) {
      return handleAdminDigest(today, { ...today, isToday: true, mode: 'day' });
    }

    const avgPresent = Math.round(
      snapshots.reduce((s, d) => s + (d.attendance?.present || 0), 0) / snapshots.length
    );
    const totalNewLeads = snapshots.reduce((s, d) => s + (d.leads?.createdToday || 0), 0);
    const totalRev = snapshots.reduce((s, d) => s + (d.billing?.revenueToday || 0), 0);

    return {
      reply: `Trained 7-Day Site History (${snapshots.length} daily snapshot(s) from ${dateCtx.startStr} to ${today.dateStr}):`,
      cards: [
        {
          type: 'metrics',
          title: '7-Day Trained Trend',
          items: [
            { label: 'Avg Present / Day', value: String(avgPresent), tone: 'green' },
            { label: 'New Leads (Period)', value: String(totalNewLeads), tone: 'blue' },
            { label: 'Direct Visits (Latest)', value: String(snapshots[0]?.leads?.directVisits || 0), tone: 'amber' },
            { label: 'Billed Revenue', value: formatINR(totalRev), tone: 'slate' }
          ]
        },
        {
          type: 'list',
          title: 'Daily Trained Snapshots',
          items: snapshots.map((d) => ({
            title: d.date,
            meta: `Att: ${d.attendance?.present || 0}/${d.attendance?.activeStaff || 0} • New Leads: ${d.leads?.createdToday || 0} • Overdue: ${d.leads?.overdueFollowups || 0}`,
            badge: formatINR(d.billing?.revenueToday || 0)
          }))
        }
      ],
      actions: [{ label: 'Attendance', path: '/admin/attendance' }, { label: 'Leads', path: '/admin/leads' }],
      suggestions: ['Today company summary', 'Direct visit leads', 'Who is absent today?']
    };
  }

  // Historical single-day snapshot (e.g. yesterday)
  if (!dateCtx.isToday && dateCtx.mode === 'day') {
    const snap = await DailySiteSnapshot.findOne({ date: dateCtx.dateStr }).lean();
    if (snap) {
      return {
        reply: `Loaded trained daily snapshot for **${dateCtx.dateStr}** (trained ${formatIstTime(snap.trainedAt)}):`,
        cards: [
          {
            type: 'metrics',
            title: `Site Snapshot — ${dateCtx.dateStr}`,
            items: [
              {
                label: 'Present Staff',
                value: `${snap.attendance?.present || 0}/${snap.attendance?.activeStaff || 0}`,
                tone: 'green'
              },
              { label: 'New Leads', value: String(snap.leads?.createdToday || 0), tone: 'blue' },
              { label: 'Direct Visits', value: String(snap.leads?.directVisits || 0), tone: 'amber' },
              { label: 'Day Billing', value: formatINR(snap.billing?.revenueToday || 0), tone: 'slate' }
            ]
          }
        ],
        actions: [{ label: 'Attendance', path: '/admin/attendance' }, { label: 'Leads', path: '/admin/leads' }],
        suggestions: ['Today company summary', 'Last 7 days trend', 'Yesterday attendance']
      };
    }
  }

  // Live Today Digest (fixed Lead schema fields!)
  const [
    activeEmployees,
    todayAttendance,
    pendingLeaves,
    pendingExpenses,
    pendingAttReq,
    openComplaints,
    todayLeadsCreated,
    overdueFollowups,
    directVisits,
    pendingForwards,
    todayInvoices,
    monthInvoices,
    todayCallingNums,
    lowStockCount
  ] = await Promise.all([
    Employee.find({ status: 'Active' }).select('name employeeId department').lean(),
    Attendance.find({ date: today.dateStr }).lean(),
    Leave.countDocuments({ status: 'Pending' }),
    Expense.aggregate([
      { $match: { status: 'Pending' } },
      { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: '$amount' } } }
    ]),
    AttendanceRequest.countDocuments({ status: 'Pending' }),
    Complaint.countDocuments({ status: { $in: ['Open', 'Under Investigation'] } }),
    Lead.countDocuments({ createdAt: { $gte: today.startOfDay, $lte: today.endOfDay } }),
    Lead.countDocuments({
      nextFollowUpDate: { $lt: today.startOfDay },
      status: { $nin: CLOSED_LEAD_STATUSES }
    }),
    Lead.countDocuments({ status: { $regex: 'direct\\s*visit', $options: 'i' } }),
    Lead.countDocuments({ 'pendingForward.status': 'Pending' }),
    Invoice.find({
      type: 'invoice',
      invoiceDate: { $gte: today.startOfDay, $lte: today.endOfDay }
    })
      .select('grandTotal paymentStatus')
      .lean(),
    Invoice.aggregate([
      { $match: { type: 'invoice', invoiceDate: { $gte: today.startOfMonth } } },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          total: { $sum: '$grandTotal' },
          paid: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$grandTotal', 0] } }
        }
      }
    ]),
    DailyCallingNumber.countDocuments({ date: today.dateStr }),
    Product.countDocuments({ stock: { $lte: 5 } })
  ]);

  const checkedInCount = todayAttendance.length;
  const absentCount = Math.max(0, activeEmployees.length - checkedInCount);
  const expCount = pendingExpenses[0]?.count || 0;
  const expAmount = pendingExpenses[0]?.amount || 0;
  const todayInvTotal = todayInvoices.reduce((s, inv) => s + (inv.grandTotal || 0), 0);
  const monthStats = monthInvoices[0] || { count: 0, total: 0, paid: 0 };
  const totalPendingRequests = pendingLeaves + expCount + pendingAttReq + openComplaints;

  const whatsappSummary = [
    `*THE SM GROUPS — Daily EMS Summary (${today.dateStr})*`,
    ``,
    `*HR & Attendance:*`,
    `• Present: ${checkedInCount} / ${activeEmployees.length} Active Staff`,
    `• Not Checked In: ${absentCount}`,
    `• Pending Approvals: ${totalPendingRequests} (Leaves: ${pendingLeaves}, Expenses: ${expCount} [${formatINR(expAmount)}], Att Reg: ${pendingAttReq})`,
    ``,
    `*Sales & CRM:*`,
    `• New Leads Today: ${todayLeadsCreated} | Direct Visits: ${directVisits}`,
    `• Overdue Follow-ups: ${overdueFollowups} | Pending Forwards: ${pendingForwards}`,
    `• Staff Calling Numbers Logged Today: ${todayCallingNums}`,
    ``,
    `*Billing:*`,
    `• Today Invoices: ${todayInvoices.length} (${formatINR(todayInvTotal)})`,
    `• This Month Revenue: ${formatINR(monthStats.total)} across ${monthStats.count} invoices`
  ].join('\n');

  return {
    reply: `Here is today's live company snapshot (${today.dateStr}) across HR, Sales, and Billing:`,
    cards: [
      {
        type: 'metrics',
        title: 'Company Pulse — Today',
        items: [
          { label: 'Present Staff', value: `${checkedInCount}/${activeEmployees.length}`, tone: 'green' },
          { label: 'Pending Approvals', value: String(totalPendingRequests), tone: totalPendingRequests > 0 ? 'amber' : 'slate' },
          { label: 'Overdue Follow-ups', value: String(overdueFollowups), tone: overdueFollowups > 0 ? 'red' : 'slate' },
          { label: 'Month Revenue', value: formatINR(monthStats.total), tone: 'blue' }
        ]
      },
      {
        type: 'copyBlock',
        title: 'WhatsApp MD Summary Ready',
        copyText: whatsappSummary,
        previewLines: [
          `Attendance: ${checkedInCount} present, ${absentCount} not checked in`,
          `Approvals: ${pendingLeaves} leaves, ${expCount} expenses (${formatINR(expAmount)}), ${pendingAttReq} reg`,
          `Sales: ${todayLeadsCreated} new today, ${directVisits} Direct Visits, ${overdueFollowups} overdue, ${pendingForwards} forwards`,
          `Billing: ${todayInvoices.length} today (${formatINR(todayInvTotal)})`
        ]
      }
    ],
    actions: [
      { label: 'Attendance', path: '/admin/attendance' },
      { label: 'Requests Hub', path: '/admin/requests' },
      { label: 'Leads', path: '/admin/leads' },
      { label: 'Invoices', path: '/admin/invoices' }
    ],
    suggestions: ['Who is absent today?', 'Pending forward requests', 'Direct visit leads']
  };
}

/**
 * Build Employee Personal Today Overview (with fixed Lead.status query).
 */
async function buildEmployeeDigest(user, today, { isMarketing }) {
  const [att, pendingLeaves, pendingExpenses, activeTasks, myLeadsCount, myOverdue, callingNum] = await Promise.all([
    Attendance.findOne({ employee: user._id, date: today.dateStr }).lean(),
    Leave.countDocuments({ employee: user._id, status: 'Pending' }),
    Expense.countDocuments({ employee: user._id, status: 'Pending' }),
    Task.find({ assignedTo: user._id, status: { $in: ['Pending', 'In Progress', 'Pending Review'] } })
      .sort({ dueDate: 1 })
      .limit(4)
      .lean(),
    isMarketing ? Lead.countDocuments({ assignedTo: user._id }) : Promise.resolve(0),
    isMarketing
      ? Lead.countDocuments({
          assignedTo: user._id,
          nextFollowUpDate: { $lt: today.startOfDay },
          status: { $nin: CLOSED_LEAD_STATUSES }
        })
      : Promise.resolve(0),
    isMarketing ? DailyCallingNumber.findOne({ employee: user._id, date: today.dateStr }).lean() : Promise.resolve(null)
  ]);

  const attLabel = att
    ? `${att.status} (${formatIstTime(att.checkIn)}${att.checkOut ? ` - ${formatIstTime(att.checkOut)}` : ''})`
    : 'Not Checked In';

  const metrics = [
    { label: 'Attendance', value: att ? formatIstTime(att.checkIn) : 'Not In', tone: att ? 'green' : 'red' },
    { label: 'Active Tasks', value: String(activeTasks.length), tone: activeTasks.length > 0 ? 'blue' : 'slate' },
    { label: 'Pending Claims', value: String(pendingLeaves + pendingExpenses), tone: 'amber' }
  ];
  if (isMarketing) {
    metrics.push({ label: 'Overdue Leads', value: String(myOverdue), tone: myOverdue > 0 ? 'red' : 'green' });
  }

  const listItems = activeTasks.map((t) => ({
    title: t.title,
    meta: `${t.priority} • Due ${formatShortDate(t.dueDate)}`,
    badge: t.status
  }));

  if (isMarketing) {
    listItems.unshift({
      title: 'Daily Calling Number',
      meta: callingNum ? `Active today (${today.dateStr})` : 'Not set yet for today',
      badge: callingNum ? formatPhone91(callingNum.phoneNumber) : 'Pending'
    });
  }

  return {
    reply: `Hi **${user.name}**, here is your work summary for today (${today.dateStr}). Attendance: **${attLabel}**.${isMarketing ? ` You currently have **${myLeadsCount}** assigned leads (**${myOverdue}** overdue follow-ups).` : ''}`,
    cards: [
      { type: 'metrics', title: 'My Day Overview', items: metrics },
      ...(listItems.length > 0 ? [{ type: 'list', title: 'Tasks & Daily Status', items: listItems }] : [])
    ],
    actions: [
      { label: 'My Attendance', path: '/employee/attendance' },
      { label: 'My Tasks', path: '/employee/tasks' },
      ...(isMarketing ? [{ label: 'My Leads', path: '/employee/leads' }] : []),
      { label: 'Payslips', path: '/employee/payslips' }
    ],
    suggestions: [
      'My leave & expense status',
      'Latest payslip',
      ...(isMarketing ? ['My overdue leads', 'Direct visit leads', 'Stove price list'] : ['Upcoming holidays', 'Stove price list'])
    ]
  };
}

/**
 * Attendance query supporting specific dates (today/yesterday/DD-MM-YYYY), specific employees, and departments.
 */
async function handleAttendanceQuery(user, { isAdmin }, today, { dateCtx, employeeEntity, deptEntity }) {
  const targetDateStr = dateCtx.dateStr || today.dateStr;

  // Admin querying a specific employee's attendance
  if (isAdmin && employeeEntity) {
    if (dateCtx.mode === 'month' || dateCtx.mode === 'last_month') {
      const monthPrefix = dateCtx.monthStr || today.monthStr;
      const monthAtt = await Attendance.find({
        employee: employeeEntity._id,
        date: { $regex: `^${escapeRegex(monthPrefix)}` }
      })
        .sort({ date: -1 })
        .lean();

      return {
        reply: `**${employeeEntity.name}** (${employeeEntity.employeeId}) logged **${monthAtt.length}** attendance day(s) in **${monthPrefix}**:`,
        cards: monthAtt.length > 0
          ? [
              {
                type: 'list',
                title: `${employeeEntity.name} Attendance (${monthPrefix})`,
                items: monthAtt.slice(0, 31).map((a) => ({
                  title: a.date,
                  meta: `In: ${formatIstTime(a.checkIn)} • Out: ${formatIstTime(a.checkOut)}`,
                  badge: a.workingHours || a.status
                }))
              }
            ]
          : [],
        actions: [{ label: 'Manage Attendance', path: '/admin/attendance' }],
        suggestions: ['Today company summary', 'Who is absent today?']
      };
    }

    const att = await Attendance.findOne({ employee: employeeEntity._id, date: targetDateStr }).lean();
    const rawLocal = att?.checkInPhoto?.localPath
      ? String(att.checkInPhoto.localPath).replace(/\\/g, '/')
      : '';
    const relLocal = rawLocal
      ? rawLocal.startsWith('http')
        ? rawLocal
        : rawLocal.includes('uploads/')
        ? `/${rawLocal.slice(rawLocal.indexOf('uploads/'))}`
        : `/${rawLocal.replace(/^\/+/, '')}`
      : '';
    const driveThumb = att?.checkInPhoto?.fileId
      ? `https://drive.google.com/thumbnail?id=${att.checkInPhoto.fileId}&sz=w1000`
      : att?.checkInPhoto?.driveUrl || '';
    const photoUrl = relLocal || driveThumb || (typeof att?.checkInPhoto === 'string' ? att.checkInPhoto : '');

    const cards = [
      {
        type: 'metrics',
        title: `${employeeEntity.employeeId} — ${targetDateStr}`,
        items: [
          { label: 'Status', value: att ? att.status : 'Absent / No Log', tone: att ? 'green' : 'red' },
          { label: 'Check-In', value: att ? formatIstTime(att.checkIn) : '—', tone: 'slate' },
          { label: 'Check-Out', value: att ? formatIstTime(att.checkOut) : '—', tone: 'slate' },
          { label: 'Hours', value: att?.workingHours || (att?.checkIn && !att?.checkOut ? 'In Progress' : '—'), tone: 'blue' }
        ]
      }
    ];
    if (photoUrl) {
      cards.push({
        type: 'photo',
        title: `Check-In Photo — ${targetDateStr}`,
        url: photoUrl,
        fallbackUrl: driveThumb || undefined,
        caption: `${employeeEntity.name} • ${formatIstTime(att.checkIn)}`
      });
    }

    return {
      reply: att
        ? `**${employeeEntity.name}** (${employeeEntity.employeeId}) on **${targetDateStr}**: **${att.status}** (In: **${formatIstTime(att.checkIn)}**, Out: **${formatIstTime(att.checkOut)}**, Hours: **${att.workingHours || 'In Progress'}**).`
        : `**${employeeEntity.name}** (${employeeEntity.employeeId}) has no attendance record on **${targetDateStr}**.`,
      cards,
      actions: [{ label: 'Manage Attendance', path: '/admin/attendance' }],
      suggestions: [`${employeeEntity.name} this month attendance`, 'Who is absent today?', 'Today company summary']
    };
  }

  // Non-admin querying own attendance
  if (!isAdmin) {
    const targetMonth = dateCtx.monthStr || today.monthStr;
    const [dayAtt, monthAttCount] = await Promise.all([
      Attendance.findOne({ employee: user._id, date: targetDateStr }).lean(),
      Attendance.countDocuments({
        employee: user._id,
        date: { $regex: `^${escapeRegex(targetMonth)}` }
      })
    ]);

    return {
      reply: dayAtt
        ? `On **${targetDateStr}**, you checked in at **${formatIstTime(dayAtt.checkIn)}**${dayAtt.checkOut ? ` and checked out at **${formatIstTime(dayAtt.checkOut)}** (${dayAtt.workingHours || 'recorded'})` : ' (Present)'}.`
        : `No attendance record found for you on **${targetDateStr}**.`,
      cards: [
        {
          type: 'metrics',
          title: `My Attendance (${targetDateStr})`,
          items: [
            { label: 'Status', value: dayAtt ? dayAtt.status : 'Not In', tone: dayAtt ? 'green' : 'red' },
            { label: 'Check-In', value: dayAtt ? formatIstTime(dayAtt.checkIn) : '—', tone: 'slate' },
            { label: `${targetMonth} Days`, value: String(monthAttCount), tone: 'blue' }
          ]
        }
      ],
      actions: [{ label: 'Open Attendance', path: '/employee/attendance' }],
      suggestions: ['My leave & expense status', 'Yesterday attendance', 'Today summary']
    };
  }

  // Admin querying full day attendance (optional department filter)
  const empFilter = { status: 'Active', ...(deptEntity ? { department: deptEntity.name } : {}) };
  const attBounds = getIstDateBounds(targetDateStr);

  const [activeEmployees, records, approvedLeaves] = await Promise.all([
    Employee.find(empFilter).select('name employeeId department').lean(),
    Attendance.find({
      date: targetDateStr,
      ...(deptEntity ? { department: deptEntity.name } : {})
    })
      .populate('employee', 'name employeeId department')
      .lean(),
    Leave.find({
      status: 'Approved',
      startDate: { $lte: attBounds.endOfDay },
      endDate: { $gte: attBounds.startOfDay }
    })
      .populate('employee', 'name employeeId')
      .lean()
  ]);

  const presentIds = new Set(records.map((r) => String(r.employee?._id || r.employee)));
  const leaveIds = new Set(approvedLeaves.map((l) => String(l.employee?._id || l.employee)));
  const lateThreshold = new Date(`${targetDateStr}T10:00:00+05:30`);
  const lateRecords = records.filter((r) => new Date(r.checkIn) > lateThreshold);
  const absentEmployees = activeEmployees.filter((emp) => !presentIds.has(String(emp._id)));

  let listTitle = `Not Checked In (${targetDateStr})`;
  let listItems = absentEmployees.slice(0, 12).map((emp) => ({
    title: `${emp.name} (${emp.employeeId})`,
    meta: emp.department || 'Staff',
    badge: leaveIds.has(String(emp._id)) ? 'Approved Leave' : 'Not In'
  }));

  if (/\b(late|after 10)\b/i.test(dateCtx.rawMsg || '')) {
    listTitle = `Late Comers After 10 AM (${targetDateStr})`;
    listItems = lateRecords.slice(0, 12).map((r) => ({
      title: `${r.employee?.name || r.employeeId} (${r.employee?.employeeId || r.employeeId})`,
      meta: r.department || 'Staff',
      badge: formatIstTime(r.checkIn)
    }));
  } else if (/\b(on leave|approved leave|leave today|inniku leave|yaar leave)\b/i.test(dateCtx.rawMsg || '')) {
    listTitle = `Approved Leaves (${targetDateStr})`;
    listItems = approvedLeaves.slice(0, 12).map((l) => ({
      title: `${l.employee?.name || 'Staff'} (${l.employee?.employeeId || ''})`,
      meta: `${l.leaveType} • ${l.daysCount}d`,
      badge: 'Approved'
    }));
  } else if (/\b(present|checked in list)\b/i.test(dateCtx.rawMsg || '') && !/\babsent\b/i.test(dateCtx.rawMsg || '')) {
    listTitle = `Present Staff (${targetDateStr})`;
    listItems = records.slice(0, 12).map((r) => ({
      title: `${r.employee?.name || r.employeeId} (${r.employee?.employeeId || r.employeeId})`,
      meta: r.department || 'Staff',
      badge: formatIstTime(r.checkIn)
    }));
  }

  const isSpecificFilter = /\b(late|after 10|on leave|approved leave|leave today|inniku leave|yaar leave|present|checked in list|absent|not in)\b/i.test(dateCtx.rawMsg || '');
  const checkedInItems = records.slice(0, 20).map((r) => ({
    title: `${r.employee?.name || r.employeeId} (${r.employee?.employeeId || r.employeeId})`,
    meta: r.department || 'Staff',
    badge: formatIstTime(r.checkIn)
  }));

  return {
    reply: `${deptEntity ? `**${deptEntity.name}** on ` : ''}**${targetDateStr}**: **${records.length}** of **${activeEmployees.length}** active staff checked in (**${lateRecords.length}** after 10 AM IST, **${absentEmployees.length}** absent / not in, **${approvedLeaves.length}** on approved leave).`,
    cards: [
      {
        type: 'metrics',
        title: `Attendance (${targetDateStr})`,
        items: [
          { label: 'Present', value: String(records.length), tone: 'green' },
          { label: 'Absent / Not In', value: String(absentEmployees.length), tone: absentEmployees.length > 0 ? 'red' : 'slate' },
          { label: 'After 10 AM', value: String(lateRecords.length), tone: lateRecords.length > 0 ? 'amber' : 'slate' },
          { label: 'Approved Leave', value: String(approvedLeaves.length), tone: 'blue' }
        ]
      },
      ...(!isSpecificFilter && checkedInItems.length > 0
        ? [{ type: 'list', title: `Checked In (${targetDateStr})`, items: checkedInItems }]
        : []),
      ...(listItems.length > 0 ? [{ type: 'list', title: listTitle, items: listItems }] : [])
    ],
    actions: [{ label: 'Manage Attendance', path: '/admin/attendance' }],
    suggestions: ['Late comers today', 'Who is on leave today?', 'Yesterday attendance']
  };
}

/**
 * Pending Approvals (Leaves, Expenses, Att Reg, Complaints, NPC Documents).
 */
async function handleRequestsQuery(user, { isAdmin }, { rawMsg, employeeEntity }) {
  if (!isAdmin) {
    const [leaves, expenses, attReqs, npc] = await Promise.all([
      Leave.find({ employee: user._id }).sort({ createdAt: -1 }).limit(3).lean(),
      Expense.find({ employee: user._id }).sort({ createdAt: -1 }).limit(3).lean(),
      AttendanceRequest.find({ employee: user._id }).sort({ createdAt: -1 }).limit(2).lean(),
      NpcDocument.findOne({ employee: user._id }).sort({ createdAt: -1 }).lean()
    ]);

    const items = [
      ...leaves.map((l) => ({
        title: `Leave: ${l.leaveType} (${l.daysCount}d)`,
        meta: `${formatShortDate(l.startDate)}`,
        badge: l.status
      })),
      ...expenses.map((e) => ({
        title: `Expense: ${e.title}`,
        meta: `${formatINR(e.amount)} • ${e.category}`,
        badge: e.status
      })),
      ...attReqs.map((a) => ({
        title: `Attendance Reg (${a.date})`,
        meta: a.reason,
        badge: a.status
      })),
      ...(npc
        ? [{ title: 'NPC Certificate', meta: npc.originalFilename, badge: npc.status }]
        : [])
    ];

    return {
      reply: items.length
        ? `Here are your recent Leave, Expense, Regularization & NPC records:`
        : `You have no recent leave, expense, or regularization requests.`,
      cards: items.length ? [{ type: 'list', title: 'My Recent Requests', items }] : [],
      actions: [
        { label: 'Leave Requests', path: '/employee/leaves' },
        { label: 'Expenses', path: '/employee/expenses' }
      ],
      suggestions: ['My attendance today', 'Latest payslip', 'Upcoming holidays']
    };
  }

  // Specific ticket CMP-...
  const ticketMatch = rawMsg.match(/\bcmp-[a-z0-9-]+\b/i);
  if (ticketMatch) {
    const ticket = await Complaint.findOne({ ticketId: { $regex: `^${escapeRegex(ticketMatch[0])}$`, $options: 'i' } }).lean();
    if (ticket) {
      return {
        reply: `Ticket **${ticket.ticketId}**: **${ticket.title}** (${ticket.category} • ${ticket.priority}) — Status: **${ticket.status}**.`,
        cards: [],
        actions: [{ label: 'Requests Hub', path: '/admin/requests' }],
        suggestions: ['Show pending approvals', 'Today summary']
      };
    }
  }

  const empFilter = employeeEntity ? { employee: employeeEntity._id } : {};

  const [leaves, expenses, attReqs, complaints, pendingNpc] = await Promise.all([
    Leave.find({ ...empFilter, status: 'Pending' }).populate('employee', 'name employeeId').sort({ createdAt: -1 }).limit(25).lean(),
    Expense.find({ ...empFilter, status: 'Pending' }).populate('employee', 'name employeeId').sort({ createdAt: -1 }).limit(25).lean(),
    AttendanceRequest.find({ ...empFilter, status: 'Pending' }).populate('employee', 'name employeeId').sort({ createdAt: -1 }).limit(25).lean(),
    Complaint.find({ ...empFilter, status: { $in: ['Open', 'Under Investigation'] } }).sort({ createdAt: -1 }).limit(25).lean(),
    NpcDocument.countDocuments({ ...empFilter, status: 'Pending Review' })
  ]);

  const items = [
    ...leaves.map((l) => ({
      title: `Leave: ${l.employee?.name || 'Employee'} (${l.daysCount}d)`,
      meta: `${l.leaveType} • From ${formatShortDate(l.startDate)}`,
      badge: 'Pending'
    })),
    ...expenses.map((e) => ({
      title: `Expense: ${e.employee?.name || 'Employee'} — ${formatINR(e.amount)}`,
      meta: `${e.title} (${e.category})`,
      badge: 'Pending'
    })),
    ...attReqs.map((a) => ({
      title: `Att Reg: ${a.employee?.name || a.employeeId} (${a.date})`,
      meta: a.reason,
      badge: 'Pending'
    })),
    ...complaints.map((c) => ({
      title: `Ticket ${c.ticketId}: ${c.title}`,
      meta: `${c.category} • ${c.priority}`,
      badge: c.status
    }))
  ];

  const totalPending = leaves.length + expenses.length + attReqs.length + complaints.length + pendingNpc;

  return {
    reply:
      totalPending > 0
        ? `Pending queue${employeeEntity ? ` for **${employeeEntity.name}**` : ''}: **${leaves.length}** Leave(s), **${expenses.length}** Expense(s), **${attReqs.length}** Att Reg, **${complaints.length}** Open Ticket(s), and **${pendingNpc}** NPC Doc(s).`
        : `All caught up! Zero pending approvals right now.`,
    cards: items.length > 0 ? [{ type: 'list', title: 'Pending Approvals Queue', items: items.slice(0, 8) }] : [],
    actions: [
      { label: 'Requests Hub', path: '/admin/requests' },
      { label: 'Review Leaves', path: '/admin/requests?tab=leaves' },
      { label: 'NPC Docs', path: '/admin/npc-documents' }
    ],
    suggestions: ['Pending forward requests', 'Who is absent today?', 'Today summary']
  };
}

/**
 * Pending Call Forward Requests (Marketing Leads pendingForward.status === 'Pending').
 */
async function handleForwardRequestsQuery(user, { isAdmin, isLeadManager, isMarketing }, { employeeEntity }) {
  if (!isMarketing) {
    return {
      reply: `Call forward approvals are restricted to Marketing & Management.`,
      cards: [],
      actions: [],
      suggestions: ['Today summary', 'My attendance today']
    };
  }

  const baseFilter = { 'pendingForward.status': 'Pending' };
  if (!isLeadManager) {
    baseFilter.$or = [{ assignedTo: user._id }, { 'pendingForward.targetEmployee': user._id }];
  } else if (employeeEntity) {
    baseFilter.$or = [{ assignedTo: employeeEntity._id }, { 'pendingForward.targetEmployee': employeeEntity._id }];
  }

  const forwards = await Lead.find(baseFilter)
    .populate('assignedTo', 'name employeeId')
    .sort({ 'pendingForward.requestedAt': -1 })
    .limit(12)
    .select('customerName phoneNumber assignedTo pendingForward')
    .lean();

  return {
    reply: forwards.length
      ? `Found **${forwards.length}** pending call forward request(s) awaiting approval:`
      : `No pending call forward requests right now.`,
    cards: forwards.length
      ? [
          {
            type: 'list',
            title: 'Pending Call Forward Queue',
            items: forwards.map((l) => ({
              title: `${l.customerName} (${formatPhone91(l.phoneNumber)})`,
              meta: `From ${l.pendingForward?.requestedByName || l.assignedTo?.name || 'Rep'} → ${l.pendingForward?.targetEmployeeName || 'Target'}${l.pendingForward?.language ? ` (${l.pendingForward.language})` : ''}`,
              badge: 'Pending'
            }))
          }
        ]
      : [],
    actions: [{ label: 'Open Marketing Leads', path: isAdmin ? '/admin/leads' : '/employee/leads' }],
    suggestions: ['Direct visit leads', 'Overdue follow-ups', 'Calling numbers today']
  };
}

/**
 * Direct Visit Priority Leads handler.
 */
async function handleDirectVisitQuery(user, { isAdmin, isLeadManager, isMarketing }, { employeeEntity }) {
  if (!isMarketing) {
    return {
      reply: `Direct Visit leads are visible to Sales & Marketing roles.`,
      cards: [],
      actions: [],
      suggestions: ['Today summary']
    };
  }

  const scope = isLeadManager
    ? employeeEntity
      ? { assignedTo: employeeEntity._id }
      : {}
    : { assignedTo: user._id };

  const visits = await Lead.find({
    ...scope,
    status: { $regex: 'direct\\s*visit', $options: 'i' }
  })
    .populate('assignedTo', 'name employeeId')
    .sort({ nextFollowUpDate: 1, updatedAt: -1 })
    .limit(12)
    .select('customerName phoneNumber customerLocation priority assignedTo nextFollowUpDate status')
    .lean();

  const totalCount = await Lead.countDocuments({
    ...scope,
    status: { $regex: 'direct\\s*visit', $options: 'i' }
  });

  return {
    reply: `There are **${totalCount}** **Direct Visit** lead(s)${employeeEntity ? ` for **${employeeEntity.name}**` : ''}:`,
    cards: visits.length
      ? [
          {
            type: 'list',
            title: 'Direct Visit Priority Leads',
            items: visits.map((l) => ({
              title: `${l.customerName} • ${formatPhone91(l.phoneNumber)}`,
              meta: `${l.assignedTo?.name || 'Unassigned'} • ${l.customerLocation || 'No location'} • Due ${formatShortDate(l.nextFollowUpDate)}`,
              badge: l.priority || 'Direct Visit'
            }))
          }
        ]
      : [],
    actions: [{ label: 'Open Marketing Leads', path: isAdmin ? '/admin/leads' : '/employee/leads' }],
    suggestions: ['Pending forward requests', 'Overdue follow-ups', 'Calling numbers today']
  };
}

/**
 * Marketing Leads & Overdue Follow-ups with REAL Lead.js schema fields (`status`, `assignedTo`, `customerLocation`) + Employee & Date filters.
 */
async function handleLeadsQuery(user, { isAdmin, isLeadManager, isMarketing }, today, { rawMsg, dateCtx, employeeEntity }) {
  if (!isMarketing) {
    return {
      reply: `You don't have access to Marketing Leads. Try asking about your attendance, tasks, leaves, expenses, or payslips!`,
      cards: [],
      actions: [{ label: 'My Tasks', path: '/employee/tasks' }],
      suggestions: ['My attendance today', 'My leave & expense status', 'Upcoming holidays']
    };
  }

  // Employee-wise Lead Leaderboard / Breakdown for Admin or Lead Manager
  if (isLeadManager && !employeeEntity && /(employee wise|staff wise|team lead|breakdown|most overdue|compare|athigama|by staff)/i.test(rawMsg)) {
    const agg = await Lead.aggregate([
      {
        $group: {
          _id: '$assignedTo',
          total: { $sum: 1 },
          directVisit: {
            $sum: { $cond: [{ $regexMatch: { input: { $ifNull: ['$status', ''] }, regex: /direct\s*visit/i } }, 1, 0] }
          },
          overdue: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $lt: ['$nextFollowUpDate', today.startOfDay] },
                    { $not: { $in: ['$status', CLOSED_LEAD_STATUSES] } }
                  ]
                },
                1,
                0
              ]
            }
          },
          won: {
            $sum: {
              $cond: [{ $in: ['$status', ['Order Confirmed / Converted', 'Order Confirmed', 'Converted', 'Delivered']] }, 1, 0]
            }
          }
        }
      },
      { $sort: { total: -1 } },
      { $limit: 12 }
    ]);

    const empIds = agg.map((a) => a._id).filter(Boolean);
    const emps = await Employee.find({ _id: { $in: empIds } }).select('name employeeId').lean();
    const empMap = new Map(emps.map((e) => [String(e._id), e]));

    return {
      reply: `Employee-wise Marketing Lead breakdown across **${agg.length}** assignee(s):`,
      cards: [
        {
          type: 'list',
          title: 'Team Lead Distribution',
          items: agg.map((row) => {
            const emp = empMap.get(String(row._id));
            return {
              title: emp ? `${emp.name} (${emp.employeeId})` : 'Unassigned',
              meta: `Direct Visit: ${row.directVisit} • Overdue: ${row.overdue} • Won: ${row.won}`,
              badge: `${row.total} leads`
            };
          })
        }
      ],
      actions: [{ label: 'Open Marketing Leads', path: isAdmin ? '/admin/leads' : '/employee/leads' }],
      suggestions: ['Direct visit leads', 'Pending forward requests', 'Calling numbers today']
    };
  }

  // Urgent / High priority filter
  if (/(urgent|high priority)/i.test(rawMsg)) {
    const scope = isLeadManager ? (employeeEntity ? { assignedTo: employeeEntity._id } : {}) : { assignedTo: user._id };
    const urgentLeads = await Lead.find({
      ...scope,
      priority: { $in: ['Urgent', 'High'] },
      status: { $nin: CLOSED_LEAD_STATUSES }
    })
      .populate('assignedTo', 'name')
      .sort({ nextFollowUpDate: 1 })
      .limit(10)
      .select('customerName phoneNumber assignedTo status priority customerLocation')
      .lean();

    return {
      reply: `Found **${urgentLeads.length}** active **Urgent / High Priority** lead(s):`,
      cards: urgentLeads.length
        ? [
            {
              type: 'list',
              title: 'Urgent & High Priority Leads',
              items: urgentLeads.map((l) => ({
                title: `${l.customerName} • ${formatPhone91(l.phoneNumber)}`,
                meta: `${l.assignedTo?.name || 'Unassigned'} • ${l.customerLocation || 'No location'} • ${l.status}`,
                badge: l.priority
              }))
            }
          ]
        : [],
      actions: [{ label: 'Open Marketing Leads', path: isAdmin ? '/admin/leads' : '/employee/leads' }],
      suggestions: ['Direct visit leads', 'Employee wise leads']
    };
  }

  const scopeFilter = isLeadManager
    ? employeeEntity
      ? { assignedTo: employeeEntity._id }
      : {}
    : { assignedTo: user._id };

  const dateFilter =
    dateCtx.mode === 'day' && !dateCtx.isToday
      ? { createdAt: { $gte: dateCtx.startOfDay, $lte: dateCtx.endOfDay } }
      : dateCtx.mode === 'month' || dateCtx.mode === 'last_month'
      ? { createdAt: { $gte: dateCtx.startOfMonth, $lte: dateCtx.endOfDay } }
      : {};

  const combinedScope = { ...scopeFilter, ...dateFilter };

  const [totalLeads, directVisitCount, overdueLeads, convertedLeads, pendingForwards, topOverdue, statusBreakdown] =
    await Promise.all([
      Lead.countDocuments(combinedScope),
      Lead.countDocuments({ ...combinedScope, status: { $regex: 'direct\\s*visit', $options: 'i' } }),
      Lead.countDocuments({
        ...scopeFilter,
        nextFollowUpDate: { $lt: today.startOfDay },
        status: { $nin: CLOSED_LEAD_STATUSES }
      }),
      Lead.countDocuments({
        ...combinedScope,
        status: { $in: ['Order Confirmed / Converted', 'Order Confirmed', 'Converted', 'Delivered'] }
      }),
      Lead.countDocuments({ ...scopeFilter, 'pendingForward.status': 'Pending' }),
      Lead.find({
        ...scopeFilter,
        nextFollowUpDate: { $lt: today.startOfDay },
        status: { $nin: CLOSED_LEAD_STATUSES }
      })
        .populate('assignedTo', 'name employeeId')
        .sort({ nextFollowUpDate: 1 })
        .limit(8)
        .select('customerName phoneNumber assignedTo status customerLocation priority nextFollowUpDate')
        .lean(),
      Lead.aggregate([{ $match: combinedScope }, { $group: { _id: '$status', count: { $sum: 1 } } }, { $sort: { count: -1 } }])
    ]);

  const ownerLabel = employeeEntity
    ? `${employeeEntity.name} (${employeeEntity.employeeId})`
    : isLeadManager
    ? 'Company'
    : 'Your';

  const statusText = statusBreakdown
    .slice(0, 5)
    .map((s) => `${s._id || 'Unknown'}: **${s.count}**`)
    .join(', ');

  return {
    reply: `**${ownerLabel}** leads${dateCtx.isToday ? '' : ` (${dateCtx.label})`} — Total: **${totalLeads}** | Direct Visit: **${directVisitCount}** | Overdue: **${overdueLeads}** | Confirmed/Converted: **${convertedLeads}** | Pending Forwards: **${pendingForwards}**.${statusText ? ` Breakdown: ${statusText}.` : ''}`,
    cards: [
      {
        type: 'metrics',
        title: employeeEntity ? `Leads — ${employeeEntity.name}` : 'Lead Pipeline (Live)',
        items: [
          { label: 'Total Leads', value: String(totalLeads), tone: 'blue' },
          { label: 'Direct Visit', value: String(directVisitCount), tone: directVisitCount > 0 ? 'amber' : 'slate' },
          { label: 'Overdue', value: String(overdueLeads), tone: overdueLeads > 0 ? 'red' : 'green' },
          { label: 'Confirmed / Won', value: String(convertedLeads), tone: 'green' }
        ]
      },
      ...(topOverdue.length > 0
        ? [
            {
              type: 'list',
              title: 'Priority Overdue Follow-ups',
              items: topOverdue.map((l) => ({
                title: `${l.customerName} • ${formatPhone91(l.phoneNumber)}`,
                meta: `${l.assignedTo?.name || 'Unassigned'}${l.customerLocation ? ` • ${l.customerLocation}` : ''} • Due ${formatShortDate(l.nextFollowUpDate)}`,
                badge: l.status
              }))
            }
          ]
        : [])
    ],
    actions: [{ label: 'Open Marketing Leads', path: isAdmin ? '/admin/leads' : '/employee/leads' }],
    suggestions: ['Direct visit leads', 'Pending forward requests', 'Calling numbers today']
  };
}

/**
 * COI / Trainer Leads handler.
 */
async function handleCoiLeadsQuery(user, { isAdmin, isMarketing }, today, { rawMsg }) {
  if (!isAdmin && !isMarketing) {
    return {
      reply: `COI Trainer Leads are accessible to Management & Marketing personnel.`,
      cards: [],
      actions: [],
      suggestions: ['Today summary']
    };
  }

  const [total, qualified, overdue, recent] = await Promise.all([
    CoiLead.countDocuments(),
    CoiLead.countDocuments({ tretQualified: 'Qualified' }),
    CoiLead.countDocuments({
      nextFollowUpDate: { $lt: today.startOfDay },
      status: { $nin: ['Selected / Hired', 'Joined', 'Not Interested', 'Rejected', 'Closed'] }
    }),
    CoiLead.find().sort({ createdAt: -1 }).limit(6).select('trainerName phoneNumber company status tretQualified location').lean()
  ]);

  // If query has a specific word beyond "coi/trainer", check name match
  const cleanSearch = rawMsg.replace(/\b(coi|trainer|trainers|leads|lead|tret|show|list|status|for|of)\b/gi, '').trim();
  let searchMatches = [];
  if (cleanSearch.length >= 3) {
    searchMatches = await CoiLead.find({
      $or: [
        { trainerName: { $regex: escapeRegex(cleanSearch), $options: 'i' } },
        { phoneNumber: { $regex: escapeRegex(cleanSearch) } },
        { location: { $regex: escapeRegex(cleanSearch), $options: 'i' } }
      ]
    })
      .limit(5)
      .select('trainerName phoneNumber company status tretQualified location')
      .lean();
  }

  const displayList = searchMatches.length > 0 ? searchMatches : recent;

  return {
    reply:
      searchMatches.length > 0
        ? `Found **${searchMatches.length}** matching COI trainer lead(s) for **"${cleanSearch}"**:`
        : `COI Trainer pipeline has **${total}** total candidate(s): **${qualified}** TRET Qualified and **${overdue}** overdue follow-up(s).`,
    cards: [
      {
        type: 'metrics',
        title: 'COI Trainer Leads',
        items: [
          { label: 'Total Trainers', value: String(total), tone: 'blue' },
          { label: 'TRET Qualified', value: String(qualified), tone: 'green' },
          { label: 'Overdue', value: String(overdue), tone: overdue > 0 ? 'red' : 'slate' }
        ]
      },
      ...(displayList.length > 0
        ? [
            {
              type: 'list',
              title: searchMatches.length > 0 ? 'Matching Trainers' : 'Latest COI Trainers',
              items: displayList.map((c) => ({
                title: `${c.trainerName} (${formatPhone91(c.phoneNumber)})`,
                meta: `${c.company} • ${c.tretQualified}${c.location ? ` • ${c.location}` : ''}`,
                badge: c.status
              }))
            }
          ]
        : [])
    ],
    actions: [{ label: 'Open COI Leads', path: isAdmin ? '/admin/coi-leads' : '/employee/coi-leads' }],
    suggestions: ['Today company summary', 'Direct visit leads']
  };
}

/**
 * Payslips query.
 */
async function handlePayslipQuery(user, { isAdmin }, { employeeEntity }) {
  if (!isAdmin) {
    const slips = await Payslip.find({
      $or: [{ staffId: user.employeeId }, { employeeId: user.employeeId }, { userId: user._id }]
    })
      .sort({ month: -1, createdAt: -1 })
      .limit(3)
      .lean();

    return {
      reply: slips.length
        ? `Your latest payslip is for **${slips[0].monthYear || slips[0].month}** with Net Salary **${formatINR(slips[0].netSalary)}** (${slips[0].status}).`
        : `No payslips found on your account yet.`,
      cards: slips.length
        ? [
            {
              type: 'list',
              title: 'Recent Payslips',
              items: slips.map((s) => ({
                title: s.monthYear || s.month,
                meta: `Net: ${formatINR(s.netSalary)} • LOP: ${s.lopDays || 0}d`,
                badge: String(s.status || 'paid').toUpperCase()
              }))
            }
          ]
        : [],
      actions: [{ label: 'Open My Payslips', path: '/employee/payslips' }],
      suggestions: ['My attendance today', 'My leave & expense status', 'Upcoming holidays']
    };
  }

  if (employeeEntity) {
    const empSlips = await Payslip.find({
      $or: [{ staffId: employeeEntity.employeeId }, { employeeId: employeeEntity.employeeId }, { userId: employeeEntity._id }]
    })
      .sort({ month: -1, createdAt: -1 })
      .limit(4)
      .lean();

    return {
      reply: empSlips.length
        ? `Latest payslip for **${employeeEntity.name}** (${employeeEntity.employeeId}): **${empSlips[0].monthYear || empSlips[0].month}** — **${formatINR(empSlips[0].netSalary)}**.`
        : `No payslips found for **${employeeEntity.name}** (${employeeEntity.employeeId}).`,
      cards: empSlips.length
        ? [
            {
              type: 'list',
              title: `${employeeEntity.name} Payslips`,
              items: empSlips.map((s) => ({
                title: s.monthYear || s.month,
                meta: `Net: ${formatINR(s.netSalary)} • LOP: ${s.lopDays || 0}d`,
                badge: String(s.status || 'paid').toUpperCase()
              }))
            }
          ]
        : [],
      actions: [{ label: 'Open Payslip Manager', path: '/admin/payslips' }],
      suggestions: ['Today summary', 'Show pending approvals']
    };
  }

  const latestSlips = await Payslip.find().sort({ month: -1, createdAt: -1 }).limit(30).lean();
  if (latestSlips.length === 0) {
    return {
      reply: `No payslips have been generated in the EMS database yet.`,
      cards: [],
      actions: [{ label: 'Open Payslip Manager', path: '/admin/payslips' }],
      suggestions: ['Today summary', 'Show pending approvals']
    };
  }

  const latestMonth = latestSlips[0].month;
  const monthSlips = latestSlips.filter((s) => s.month === latestMonth);
  const totalNet = monthSlips.reduce((acc, s) => acc + (Number(s.netSalary) || 0), 0);

  return {
    reply: `Latest payroll month recorded is **${latestSlips[0].monthYear || latestMonth}**: **${monthSlips.length}** payslip(s) totaling **${formatINR(totalNet)}**.`,
    cards: [
      {
        type: 'list',
        title: `Payslips (${latestSlips[0].monthYear || latestMonth})`,
        items: monthSlips.slice(0, 8).map((s) => ({
          title: `${s.employeeName || s.employeeId || 'Staff'}`,
          meta: `${s.department || 'Staff'} • ${formatINR(s.netSalary)}`,
          badge: String(s.status || 'paid').toUpperCase()
        }))
      }
    ],
    actions: [{ label: 'Open Payslip Manager', path: '/admin/payslips' }],
    suggestions: ['This month invoices & dues', 'Today summary', 'Show pending approvals']
  };
}

/**
 * Billing, Invoices & Quotations supporting today, yesterday, this month, last month, and invoice# lookup.
 */
async function handleBillingQuery(user, { isAdmin }, today, { rawMsg, dateCtx }) {
  const invCode = rawMsg.match(/\b(inv|invoice|qtn|qt)[-\s]?([a-z0-9-]+)\b/i);
  if (invCode) {
    const prefix = invCode[1].toUpperCase().startsWith('Q') ? 'QT' : 'INV';
    const numPart = invCode[2];
    const found = await Invoice.findOne({
      $or: [
        { invoiceNumber: { $regex: `^${escapeRegex(invCode[0])}$`, $options: 'i' } },
        { invoiceNumber: { $regex: `^${prefix}-?${escapeRegex(numPart)}$`, $options: 'i' } }
      ]
    }).lean();
    if (found) {
      const cards = [
        {
          type: 'metrics',
          title: `${found.invoiceNumber} — ${found.type || 'Invoice'}`,
          items: [
            { label: 'Customer', value: found.customerName || '—', tone: 'blue' },
            { label: 'Phone', value: formatPhone91(found.customerPhone) || '—', tone: 'slate' },
            { label: 'Amount', value: formatINR(found.grandTotal), tone: 'green' },
            { label: 'Status', value: found.paymentStatus || '—', tone: /paid/i.test(found.paymentStatus) ? 'green' : 'amber' }
          ]
        }
      ];
      if (Array.isArray(found.items) && found.items.length > 0) {
        cards.push({
          type: 'list',
          title: `Items (${found.items.length})`,
          items: found.items.map((it) => ({
            title: it.name || it.productName || 'Item',
            meta: `Qty: ${it.qty || 1} × ${formatINR(it.price || 0)}`,
            badge: formatINR((it.qty || 1) * (it.price || 0))
          }))
        });
      }
      return {
        reply: `**${found.invoiceNumber}** (${found.type || 'Invoice'}) — Customer: **${found.customerName}** (${formatPhone91(found.customerPhone) || 'No phone'}). Amount: **${formatINR(found.grandTotal)}**, Status: **${found.paymentStatus}**, Date: **${formatShortDate(found.invoiceDate || found.createdAt)}**.`,
        cards,
        actions: [{ label: 'Open Invoices', path: isAdmin ? '/admin/invoices' : '/employee/invoices' }],
        suggestions: ['This month invoices & dues', 'Last month invoices']
      };
    }
    return {
      reply: `No invoice or quotation found matching **${invCode[0].toUpperCase()}**.`,
      cards: [],
      actions: [{ label: 'Open Invoices', path: isAdmin ? '/admin/invoices' : '/employee/invoices' }],
      suggestions: ['This month invoices & dues', 'Last month invoices']
    };
  }

  const matchBase = isAdmin ? {} : { 'createdBy.id': String(user._id) };
  const startDate =
    dateCtx.mode === 'day' && !dateCtx.isToday ? dateCtx.startOfDay : dateCtx.startOfMonth || today.startOfMonth;
  const endDate = dateCtx.endOfDay || today.endOfDay;
  const periodTitle =
    dateCtx.mode === 'day' && !dateCtx.isToday
      ? dateCtx.dateStr
      : dateCtx.mode === 'last_month'
      ? dateCtx.monthStr
      : today.monthStr;

  const [periodStats, pendingInvoices, openQuotes] = await Promise.all([
    Invoice.aggregate([
      { $match: { ...matchBase, type: 'invoice', invoiceDate: { $gte: startDate, $lte: endDate } } },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          total: { $sum: '$grandTotal' },
          paid: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$grandTotal', 0] } },
          pending: { $sum: { $cond: [{ $in: ['$paymentStatus', ['pending', 'partially_paid']] }, '$grandTotal', 0] } }
        }
      }
    ]),
    Invoice.find({
      ...matchBase,
      type: 'invoice',
      paymentStatus: { $in: ['pending', 'partially_paid'] }
    })
      .sort({ invoiceDate: -1 })
      .limit(6)
      .select('invoiceNumber customerName grandTotal paymentStatus invoiceDate')
      .lean(),
    Invoice.countDocuments({ ...matchBase, type: 'quotation', invoiceDate: { $gte: startDate, $lte: endDate } })
  ]);

  const stats = periodStats[0] || { count: 0, total: 0, paid: 0, pending: 0 };

  return {
    reply: `${isAdmin ? 'Company' : 'Your'} billing (${periodTitle}): **${stats.count}** Invoices totaling **${formatINR(stats.total)}** (**${formatINR(stats.paid)}** paid, **${formatINR(stats.pending)}** pending) and **${openQuotes}** Quotations.`,
    cards: [
      {
        type: 'metrics',
        title: `Billing Summary (${periodTitle})`,
        items: [
          { label: 'Invoices', value: String(stats.count), tone: 'blue' },
          { label: 'Total Billed', value: formatINR(stats.total), tone: 'slate' },
          { label: 'Paid', value: formatINR(stats.paid), tone: 'green' },
          { label: 'Pending Dues', value: formatINR(stats.pending), tone: stats.pending > 0 ? 'red' : 'slate' }
        ]
      },
      ...(pendingInvoices.length > 0
        ? [
            {
              type: 'list',
              title: 'Recent Unpaid / Partial Invoices',
              items: pendingInvoices.map((inv) => ({
                title: `${inv.invoiceNumber} — ${inv.customerName}`,
                meta: `${formatINR(inv.grandTotal)} • ${formatShortDate(inv.invoiceDate)}`,
                badge: inv.paymentStatus === 'partially_paid' ? 'Partial' : 'Pending'
              }))
            }
          ]
        : [])
    ],
    actions: [
      { label: 'Open Invoices', path: isAdmin ? '/admin/invoices' : '/employee/invoices' },
      { label: 'Quotations', path: isAdmin ? '/admin/quotations' : '/employee/quotations' }
    ],
    suggestions: ['Last month invoices', 'Today summary']
  };
}

/**
 * Inventory, Low Stock & Flipkart/Amazon Multichannel Demand handler.
 */
async function handleInventoryQuery({ isAdmin }, { rawMsg }) {
  const isDemandQuery = /(flipkart|amazon|demand|multichannel|warehouse)/i.test(rawMsg);

  const [totalProducts, lowStockItems, outOfStock, demandAgg, highDemandItems] = await Promise.all([
    Product.countDocuments(),
    Product.find({ stock: { $lte: 5 } }).sort({ stock: 1 }).limit(8).select('name stock unit price warehouseStock').lean(),
    Product.countDocuments({ stock: { $lte: 0 } }),
    Product.aggregate([
      {
        $group: {
          _id: null,
          warehouse: { $sum: '$warehouseStock' },
          flipkart: { $sum: '$flipkartDemand' },
          amazon: { $sum: '$amazonDemand' },
          marketing: { $sum: '$marketingDemand' }
        }
      }
    ]),
    isDemandQuery
      ? Product.find({ $or: [{ flipkartDemand: { $gt: 0 } }, { amazonDemand: { $gt: 0 } }, { marketingDemand: { $gt: 0 } }] })
          .sort({ flipkartDemand: -1 })
          .limit(8)
          .select('name stock warehouseStock flipkartDemand amazonDemand marketingDemand')
          .lean()
      : Promise.resolve([])
  ]);

  const dStats = demandAgg[0] || { warehouse: 0, flipkart: 0, amazon: 0, marketing: 0 };

  if (isDemandQuery) {
    return {
      reply: `Multichannel Warehouse & Portal Demand across **${totalProducts}** SKUs — Warehouse Units: **${dStats.warehouse}**, Flipkart Demand: **${dStats.flipkart}**, Amazon Demand: **${dStats.amazon}**, Marketing Demand: **${dStats.marketing}**.`,
      cards: [
        {
          type: 'metrics',
          title: 'Multichannel Stock & Demand',
          items: [
            { label: 'Warehouse Units', value: String(dStats.warehouse), tone: 'blue' },
            { label: 'Flipkart Demand', value: String(dStats.flipkart), tone: 'amber' },
            { label: 'Amazon Demand', value: String(dStats.amazon), tone: 'slate' },
            { label: 'Out of Stock', value: String(outOfStock), tone: outOfStock > 0 ? 'red' : 'green' }
          ]
        },
        ...(highDemandItems.length > 0
          ? [
              {
                type: 'list',
                title: 'Top Portal Demand SKUs',
                items: highDemandItems.map((p) => ({
                  title: p.name,
                  meta: `FK: ${p.flipkartDemand || 0} • AZ: ${p.amazonDemand || 0} • Mkt: ${p.marketingDemand || 0}`,
                  badge: `WH: ${p.warehouseStock || p.stock || 0}`
                }))
              }
            ]
          : [])
      ],
      actions: isAdmin
        ? [
            { label: 'Flipkart Inventory', path: '/admin/inventory' },
            { label: 'Product Master', path: '/admin/products' }
          ]
        : [{ label: 'Stove Catalogue', path: '/employee/stoves' }],
      suggestions: ['Stove price list', 'Today summary']
    };
  }

  return {
    reply: `Inventory holds **${totalProducts}** products (${dStats.warehouse} warehouse units). Currently **${lowStockItems.length}** item(s) shown with stock <= 5 (**${outOfStock}** at zero stock).`,
    cards: [
      {
        type: 'metrics',
        title: 'Inventory Snapshot',
        items: [
          { label: 'Total SKUs', value: String(totalProducts), tone: 'blue' },
          { label: 'Out of Stock', value: String(outOfStock), tone: outOfStock > 0 ? 'red' : 'green' },
          { label: 'Low Stock (<=5)', value: String(lowStockItems.length), tone: lowStockItems.length > 0 ? 'amber' : 'green' },
          { label: 'Flipkart Demand', value: String(dStats.flipkart), tone: 'slate' }
        ]
      },
      ...(lowStockItems.length > 0
        ? [
            {
              type: 'list',
              title: 'Lowest Stock Products',
              items: lowStockItems.map((p) => ({
                title: p.name,
                meta: `${formatINR(p.price)} • Warehouse: ${p.warehouseStock || 0}`,
                badge: `${p.stock} ${p.unit || 'pcs'}`
              }))
            }
          ]
        : [])
    ],
    actions: isAdmin
      ? [
          { label: 'Product Master', path: '/admin/products' },
          { label: 'Flipkart Inventory', path: '/admin/inventory' }
        ]
      : [{ label: 'Stove Catalogue', path: '/employee/stoves' }],
    suggestions: ['Flipkart demand', 'Stove price list', 'This month invoices & dues']
  };
}

/**
 * Stove & Dosa Tawa Price List using FIXED StoveProduct schema + trained stoves.
 */
async function handleStoveQuery(rawMsg, { isAdmin }, knowledge) {
  const stoves = await StoveProduct.find().sort({ category: 1, order: 1, name: 1 }).lean();
  const trainedMatches = extractStoveEntity(rawMsg, knowledge);

  let filtered = stoves;
  if (trainedMatches.length > 0) {
    const ids = new Set(trainedMatches.map((m) => String(m._id)));
    const exactList = stoves.filter((s) => ids.has(String(s._id)));
    if (exactList.length > 0) filtered = exactList;
  }

  // Budget or cheapest/costliest filters
  if (/(cheapest|lowest price|low price|budget)/i.test(rawMsg)) {
    filtered = [...filtered].sort((a, b) => (a.price || 0) - (b.price || 0)).slice(0, 5);
  } else if (/(costliest|highest price|most expensive|expensive)/i.test(rawMsg)) {
    filtered = [...filtered].sort((a, b) => (b.price || 0) - (a.price || 0)).slice(0, 5);
  } else {
    const underMatch = rawMsg.match(/under\s*₹?\s*(\d{3,6})/i);
    if (underMatch) {
      const cap = Number(underMatch[1]);
      filtered = filtered.filter((s) => (s.price || 0) <= cap).sort((a, b) => (a.price || 0) - (b.price || 0));
    }
  }

  return {
    reply:
      filtered.length === 1
        ? `**${filtered[0].name}** (${filtered[0].modelCode || filtered[0].shortName || filtered[0].category}) — Price: **${filtered[0].formattedPrice || formatINR(filtered[0].price)}** (${filtered[0].status}).`
        : `Showing **${filtered.length}** models from the live Stove & Dosa Tawa catalogue:`,
    cards: [
      {
        type: 'list',
        title: 'Live Stove & Tawa Price List',
        items: filtered.slice(0, 15).map((s) => ({
          title: `${s.name}`,
          meta: `${s.modelCode || s.category} • ${(s.images || []).length} photos, ${(s.videos || []).length} videos`,
          badge: s.formattedPrice || formatINR(s.price)
        }))
      }
    ],
    actions: [{ label: 'Open Stove Media Catalogue', path: isAdmin ? '/admin/stoves' : '/employee/stoves' }],
    suggestions: ['Courier rate to 600001', 'Overdue follow-ups']
  };
}

/**
 * Daily Calling Numbers handler (supports today OR yesterday + missing marketing staff list!).
 */
async function handleCallingNumbersQuery(user, { isAdmin, isLeadManager, isMarketing }, today, { dateCtx, employeeEntity }) {
  const targetDate = dateCtx.dateStr || today.dateStr;

  if (!isLeadManager && !isAdmin) {
    if (!isMarketing) {
      return {
        reply: `Daily Calling Number logs are only used by the Marketing & Sales team.`,
        cards: [],
        actions: [],
        suggestions: ['My attendance today', 'Today summary']
      };
    }
    const mine = await DailyCallingNumber.findOne({ employee: user._id, date: targetDate }).lean();
    return {
      reply: mine
        ? `Your logged calling number for **${targetDate}** is **${formatPhone91(mine.phoneNumber)}**.`
        : `You haven't logged a calling number for **${targetDate}**.`,
      cards: [],
      actions: [{ label: 'Open My Leads', path: '/employee/leads' }],
      suggestions: ['My overdue leads', 'Stove price list', 'Today summary']
    };
  }

  const filter = { date: targetDate, ...(employeeEntity ? { employee: employeeEntity._id } : {}) };
  const logs = await DailyCallingNumber.find(filter).sort({ updatedAt: -1 }).lean();

  const loggedIds = new Set(logs.map((l) => String(l.employee)));
  const missingMarketing = !employeeEntity
    ? await Employee.find({
        status: 'Active',
        $or: [{ department: { $regex: 'marketing|sales', $options: 'i' } }, { employeeId: 'TSMG002' }]
      })
        .select('name employeeId')
        .lean()
        .then((staff) => staff.filter((s) => !loggedIds.has(String(s._id))))
    : [];

  return {
    reply: logs.length
      ? `**${logs.length}** marketing employee(s) logged their calling number for **${targetDate}**${missingMarketing.length ? ` (**${missingMarketing.length}** pending)` : ''}:`
      : `No marketing calling numbers logged for **${targetDate}**.`,
    cards: [
      ...(logs.length
        ? [
            {
              type: 'list',
              title: `Calling Numbers (${targetDate})`,
              items: logs.map((l) => ({
                title: `${l.employeeName || l.employeeId}`,
                meta: `${l.employeeId} • Updated ${formatIstTime(l.updatedAt)}`,
                badge: formatPhone91(l.phoneNumber)
              }))
            }
          ]
        : []),
      ...(missingMarketing.length > 0
        ? [
            {
              type: 'list',
              title: `Not Logged Yet (${targetDate})`,
              items: missingMarketing.slice(0, 8).map((s) => ({
                title: s.name,
                meta: s.employeeId,
                badge: 'Not Set'
              }))
            }
          ]
        : [])
    ],
    actions: [{ label: 'Open Marketing Leads', path: isAdmin ? '/admin/leads' : '/employee/leads' }],
    suggestions: ['Overdue follow-ups', 'Direct visit leads', 'Who is absent today?']
  };
}

/**
 * Tasks & Points Leaderboard handler (supports employee-specific task list for Admin).
 */
async function handleTasksQuery(user, { isAdmin }, { employeeEntity }) {
  if (!isAdmin || employeeEntity) {
    const targetId = isAdmin && employeeEntity ? employeeEntity._id : user._id;
    const targetName = isAdmin && employeeEntity ? employeeEntity.name : 'Your';

    const [tasks, topStaff] = await Promise.all([
      Task.find({ assignedTo: targetId }).sort({ dueDate: 1 }).limit(8).lean(),
      Employee.find({ status: 'Active' }).sort({ totalPoints: -1 }).limit(3).select('name employeeId totalPoints').lean()
    ]);

    const openCount = tasks.filter((t) => t.status !== 'Completed').length;

    return {
      reply: `**${targetName}** has **${openCount}** open task(s)${!employeeEntity ? ` and **${user.totalPoints || 0}** performance points` : ''}.`,
      cards: [
        ...(tasks.length > 0
          ? [
              {
                type: 'list',
                title: employeeEntity ? `Tasks — ${employeeEntity.name}` : 'My Tasks',
                items: tasks.map((t) => ({
                  title: t.title,
                  meta: `${t.priority} • ${t.points} pts • Due ${formatShortDate(t.dueDate)}`,
                  badge: t.status
                }))
              }
            ]
          : []),
        {
          type: 'list',
          title: 'Top Points Leaderboard',
          items: topStaff.map((e, i) => ({
            title: `#${i + 1} ${e.name}`,
            meta: e.employeeId,
            badge: `${e.totalPoints || 0} pts`
          }))
        }
      ],
      actions: [{ label: isAdmin ? 'Manage Tasks' : 'Open My Tasks', path: isAdmin ? '/admin/tasks' : '/employee/tasks' }],
      suggestions: ['Today summary', 'Who is absent today?', 'Upcoming holidays']
    };
  }

  const [pendingCount, reviewCount, topStaff] = await Promise.all([
    Task.countDocuments({ status: { $in: ['Pending', 'In Progress'] } }),
    Task.countDocuments({ status: 'Pending Review' }),
    Employee.find({ status: 'Active' }).sort({ totalPoints: -1 }).limit(5).select('name employeeId department totalPoints').lean()
  ]);

  return {
    reply: `There are **${pendingCount}** active/in-progress tasks and **${reviewCount}** tasks awaiting review. Top performers:`,
    cards: [
      {
        type: 'list',
        title: 'Top Performers (Points)',
        items: topStaff.map((e, i) => ({
          title: `#${i + 1} ${e.name} (${e.employeeId})`,
          meta: e.department,
          badge: `${e.totalPoints || 0} pts`
        }))
      }
    ],
    actions: [
      { label: 'Manage Tasks', path: '/admin/tasks' },
      { label: 'Leaderboard', path: '/admin/performance' }
    ],
    suggestions: ['Today summary', 'Who is absent today?', 'Show pending approvals']
  };
}

/**
 * Holidays query.
 */
async function handleHolidaysQuery(today, { isAdmin }) {
  const upcoming = await Holiday.find({ date: { $gte: today.dateStr } }).sort({ date: 1 }).limit(6).lean();
  return {
    reply: upcoming.length
      ? `Next upcoming holiday is **${upcoming[0].name}** on **${upcoming[0].date}** (${upcoming[0].type}).`
      : `No upcoming holidays are currently listed after ${today.dateStr}.`,
    cards: upcoming.length
      ? [
          {
            type: 'list',
            title: 'Upcoming Company Holidays',
            items: upcoming.map((h) => ({
              title: h.name,
              meta: `${h.type}${h.description ? ` • ${h.description}` : ''}`,
              badge: h.date
            }))
          }
        ]
      : [],
    actions: isAdmin ? [{ label: 'Attendance & Holidays', path: '/admin/attendance' }] : [{ label: 'Leave Requests', path: '/employee/leaves' }],
    suggestions: ['Today summary', 'My attendance today']
  };
}

/**
 * Shiprocket Courier Rate check.
 */
async function handleShippingQuery(rawMsg, { isAdmin }) {
  const pincodeMatch = rawMsg.match(/\b(\d{6})\b/);
  let deliveryPincode = pincodeMatch ? pincodeMatch[1] : null;
  let resolvedCity = '';

  if (!deliveryPincode) {
    const cityToken = rawMsg
      .replace(/\b(shipping|courier|delivery|rate|rates|charge|charges|shiprocket|to|for|send|parcel|freight|evlo|m\s?\d+)\b/gi, ' ')
      .trim()
      .split(/\s+/)[0];

    if (cityToken && cityToken.length >= 3) {
      const locs = await lookupLocationOrPincode(cityToken);
      if (locs?.length > 0) {
        deliveryPincode = locs[0].pincode;
        resolvedCity = `${locs[0].district || locs[0].name} (${deliveryPincode})`;
      }
    }
  }

  const modelMatch = rawMsg.match(/\b(m\s?10|m\s?[1-9])\b/i);

  if (!deliveryPincode && !modelMatch) {
    return {
      reply: `Which **stove model** (e.g. **M4, M7, M8, M10**) and **6-digit pincode / city** should I check the courier rate for?`,
      cards: [],
      actions: [{ label: 'Open Courier Calculator', path: isAdmin ? '/admin/calculator' : '/employee/calculator' }],
      suggestions: ['M7 courier rate to 600001', 'M8 courier rate to 600001', 'M10 courier rate to Madurai']
    };
  }

  if (!deliveryPincode) {
    const codeAsk = modelMatch[0].toUpperCase().replace(/\s+/g, '');
    return {
      reply: `Got it (**${codeAsk}**)! Which **6-digit pincode** or **city name** should I calculate the courier rate to?`,
      cards: [],
      actions: [{ label: 'Open Courier Calculator', path: isAdmin ? '/admin/calculator' : '/employee/calculator' }],
      suggestions: [`${codeAsk} courier rate to 600001`, `${codeAsk} courier rate to 641001`, `${codeAsk} courier to Madurai`]
    };
  }

  if (!modelMatch) {
    const destLabel = resolvedCity || deliveryPincode;
    return {
      reply: `Which **stove model** do you want to ship to **${destLabel}**? Pick a model below or type e.g. *"M8 courier rate to ${deliveryPincode}"*:`,
      cards: [],
      actions: [{ label: 'Open Courier Calculator', path: isAdmin ? '/admin/calculator' : '/employee/calculator' }],
      suggestions: [
        `M4 courier rate to ${deliveryPincode}`,
        `M7 courier rate to ${deliveryPincode}`,
        `M8 courier rate to ${deliveryPincode}`,
        `M10 courier rate to ${deliveryPincode}`
      ]
    };
  }

  const codeNorm = modelMatch[0].toUpperCase().replace(/\s+/g, '');
  const matchedStove =
    STOVE_CATALOGUE.find((s) => s.code.replace(/\s+/g, '').includes(codeNorm)) ||
    STOVE_CATALOGUE.find((s) => s.code === 'TSMG RS M7') ||
    STOVE_CATALOGUE[0];

  try {
    const rateRes = await calculateShippingRate({
      deliveryPincode,
      weight: matchedStove.weightKg || 10,
      length: matchedStove.dimensionsCm?.length || 30.5,
      breadth: matchedStove.dimensionsCm?.breadth || 15.2,
      height: matchedStove.dimensionsCm?.height || 40.6,
      declaredValue: matchedStove.declaredValue || 5000
    });

    if (!rateRes.success || !rateRes.topRecommended?.length) {
      return {
        reply: rateRes.message || `No couriers returned for pincode **${deliveryPincode}**.`,
        cards: [],
        actions: [{ label: 'Open Courier Calculator', path: isAdmin ? '/admin/calculator' : '/employee/calculator' }],
        suggestions: ['Stove price list', 'Today summary']
      };
    }

    return {
      reply: `Estimated Shiprocket courier options for **${matchedStove.code}** (${rateRes.chargeableWeight}kg chargeable) to pincode **${deliveryPincode}**:`,
      cards: [
        {
          type: 'list',
          title: `Top Couriers -> ${deliveryPincode}`,
          items: rateRes.topRecommended.map((c) => ({
            title: `${c.name}${c.tag ? ` (${c.tag})` : ''}`,
            meta: `ETD: ${c.etd} • Rating: ${c.rating || '—'}`,
            badge: c.formattedRate
          }))
        }
      ],
      actions: [{ label: 'Open Full Calculator', path: isAdmin ? '/admin/calculator' : '/employee/calculator' }],
      suggestions: ['Stove price list', 'Today summary']
    };
  } catch (err) {
    return {
      reply: `Could not reach Shiprocket right now (${err.message}). You can open the full Shipping Calculator directly below.`,
      cards: [],
      actions: [{ label: 'Open Courier Calculator', path: isAdmin ? '/admin/calculator' : '/employee/calculator' }],
      suggestions: ['Stove price list', 'Today summary']
    };
  }
}

/**
 * Dynamic Company Details, Departments, EMS Policy & Help Guide from trained Knowledge.
 */
async function handleCompanyAndPolicyQuery({ isAdmin }, knowledge, { rawMsg }) {
  const companies = knowledge?.companies || [];
  const depts = knowledge?.departments || [];
  const defaultCo = companies.find((c) => c.isDefault) || companies[0];

  if (/(gst|ifsc|bank|address|company detail|office)/i.test(rawMsg) && defaultCo) {
    return {
      reply: `**${defaultCo.name}**${defaultCo.gst ? ` • GST: **${defaultCo.gst}**` : ''}${defaultCo.phone ? ` • Phone: **${defaultCo.phone}**` : ''}${defaultCo.address ? ` • ${defaultCo.address}` : ''}.`,
      cards: companies.length
        ? [
            {
              type: 'list',
              title: 'Trained Company Directory',
              items: companies.map((c) => ({
                title: c.name,
                meta: `${c.gst ? `GST: ${c.gst}` : 'No GST'} • ${c.email || c.phone || 'EMS Registered'}`,
                badge: c.isDefault ? 'Default' : 'Entity'
              }))
            }
          ]
        : [],
      actions: isAdmin ? [{ label: 'Companies', path: '/admin/companies' }] : [],
      suggestions: ['Departments list', 'Today company summary']
    };
  }

  if (/(department|team)/i.test(rawMsg) && depts.length > 0) {
    return {
      reply: `There are **${depts.length}** active departments trained in EMS:`,
      cards: [
        {
          type: 'list',
          title: 'Active Departments',
          items: depts.map((d) => ({
            title: d.name,
            meta: d.head ? `Head: ${d.head}` : 'Active EMS Department',
            badge: `${d.staffCount} staff`
          }))
        }
      ],
      actions: isAdmin ? [{ label: 'Employees', path: '/admin/employees' }] : [],
      suggestions: ['Who is absent today?', 'Today company summary']
    };
  }

  return {
    reply: `I run completely on your live EMS site data & daily self-training (zero external keys): **Attendance (Today/Yesterday/Staff), Pending Approvals, Direct Visits, Call Forwards, COI Leads, Invoices & Dues, Flipkart/Warehouse Stock, Stove Prices, Shiprocket Rates, Holidays & Daily Snapshots**.`,
    cards: [
      {
        type: 'list',
        title: 'EMS Operational Rules & Features',
        items: [
          { title: 'Attendance & Auto-Checkout', meta: 'Check-in selfie/GPS required; auto check-out runs daily at 8:00 PM IST', badge: 'Daily' },
          { title: 'Leave & LOP Allocation', meta: 'Paid leave quota managed in Requests Hub; extra days auto-calculate LOP', badge: 'HR Rule' },
          { title: 'Marketing Compliance', meta: 'Daily Calling Number required; Call forwards require Deepak/Admin approval', badge: 'CRM' },
          { title: 'Self-Training Cron', meta: 'Re-indexes site data automatically at 12:05 AM, 9:00 AM, 2:00 PM & 8:05 PM IST', badge: 'Auto Sync' }
        ]
      }
    ],
    actions: [],
    suggestions: isAdmin
      ? ['Today company summary', 'Last 7 days trend', 'Overdue follow-ups']
      : ['Today summary', 'My attendance today', 'Stove price list']
  };
}

/**
 * Inspect Self-Training Status / Cron History or Trigger Manual Retrain.
 */
async function handleTrainingQuery({ isAdmin }, knowledge, triggerRetrain = false) {
  let meta = knowledge?.trainingMeta || {};

  if (triggerRetrain) {
    if (!isAdmin) {
      return {
        reply: `Only Admin can trigger manual site knowledge retraining. Daily automated training already runs at 12:05 AM, 9:00 AM, 2:00 PM, and 8:05 PM IST.`,
        cards: [],
        actions: [],
        suggestions: ['Today summary', 'Who is absent today?']
      };
    }
    const res = await runDailySiteTraining({ reason: 'manual_chat' });
    meta = res.knowledge?.trainingMeta || meta;
  }

  const counts = meta.counts || {};
  const unmatched = knowledge?.unmatchedQueries || [];

  return {
    reply: `${triggerRetrain ? 'Site knowledge retrained now cleanly' : 'Daily EMS Self-Training status'} — Last synced **${meta.lastTrainedDateStr || '—'}** at **${formatIstTime(meta.lastTrainedAt)}** (${meta.durationMs || 0}ms via \`${meta.triggeredBy || 'cron'}\`, run #${meta.totalTrainingRuns || 1}).`,
    cards: [
      {
        type: 'metrics',
        title: 'Site-Trained Knowledge Index',
        items: [
          { label: 'Indexed Staff', value: String(counts.employees || 0), tone: 'blue' },
          { label: 'Leads Trained', value: String(counts.leads || 0), tone: 'green' },
          { label: 'Products & Stoves', value: String((counts.products || 0) + (counts.stoves || 0)), tone: 'amber' },
          { label: 'Daily Snapshots', value: String(counts.snapshots || 0), tone: 'slate' }
        ]
      },
      {
        type: 'list',
        title: unmatched.length > 0 ? 'Unmatched Queries Learned (Top Recent)' : 'Scheduled Daily Training Windows (IST)',
        items:
          unmatched.length > 0
            ? unmatched.slice(0, 6).map((q) => ({
                title: `"${q.text}"`,
                meta: `Last asked ${formatShortDate(q.lastAskedAt)}`,
                badge: `${q.count}x`
              }))
            : [
                { title: '12:05 AM IST', meta: 'Midnight rollover & new day index', badge: 'Auto' },
                { title: '09:00 AM IST', meta: 'Pre-shift follow-up & catalog sync', badge: 'Auto' },
                { title: '02:00 PM IST', meta: 'Mid-day leads, stock & staff refresh', badge: 'Auto' },
                { title: '08:05 PM IST', meta: 'Post auto-checkout EOD snapshot lock', badge: 'Auto' }
              ]
      }
    ],
    actions: isAdmin ? [{ label: 'Dashboard', path: '/admin' }, { label: 'Activity Logs', path: '/admin/logs' }] : [],
    suggestions: ['Retrain now', 'Last 7 days trend', 'Today company summary']
  };
}

/**
 * Employees Directory, Team Rosters, Birthdays, Blood Groups & Recent Joiners.
 */
async function handleEmployeesDirectoryQuery({ isAdmin }, today, { rawMsg, deptEntity }) {
  if (!isAdmin) {
    return {
      reply: `Full employee directory & HR rosters are restricted to Admin access.`,
      cards: [],
      actions: [],
      suggestions: ['Today summary', 'My attendance today']
    };
  }

  if (/birthday/i.test(rawMsg)) {
    const [, curMonth, curDay] = today.dateStr.split('-').map(Number);
    const staff = await Employee.find({ status: 'Active', dateOfBirth: { $ne: null } })
      .select('name employeeId department dateOfBirth')
      .lean();
    const thisMonth = staff.filter((e) => {
      const dob = new Date(e.dateOfBirth);
      return dob.getUTCMonth() + 1 === curMonth;
    });
    const todayBday = thisMonth.filter((e) => new Date(e.dateOfBirth).getUTCDate() === curDay);

    return {
      reply:
        todayBday.length > 0
          ? `Birthday today (${today.dateStr}): **${todayBday.map((e) => e.name).join(', ')}**! (**${thisMonth.length}** birthday(s) this month)`
          : `There are **${thisMonth.length}** employee birthday(s) this month:`,
      cards: thisMonth.length
        ? [
            {
              type: 'list',
              title: 'Birthdays This Month',
              items: thisMonth.slice(0, 10).map((e) => ({
                title: `${e.name} (${e.employeeId})`,
                meta: e.department,
                badge: formatShortDate(e.dateOfBirth)
              }))
            }
          ]
        : [],
      actions: [{ label: 'Employees', path: '/admin/employees' }],
      suggestions: ['Total employees', 'Today company summary']
    };
  }

  const bloodMatch = rawMsg.match(/\b(A|B|AB|O)[+-]\b/i);
  if (bloodMatch || /blood group/i.test(rawMsg)) {
    const filter = { status: 'Active', ...(bloodMatch ? { bloodGroup: bloodMatch[0].toUpperCase() } : {}) };
    const matches = await Employee.find(filter).select('name employeeId department bloodGroup phone').limit(15).lean();
    return {
      reply: `Found **${matches.length}** active staff${bloodMatch ? ` with blood group **${bloodMatch[0].toUpperCase()}**` : ''}:`,
      cards: matches.length
        ? [
            {
              type: 'list',
              title: 'Staff Blood Group Directory',
              items: matches.map((e) => ({
                title: `${e.name} (${e.employeeId})`,
                meta: `${e.department} • ${e.phone}`,
                badge: e.bloodGroup || '—'
              }))
            }
          ]
        : [],
      actions: [{ label: 'Employees', path: '/admin/employees' }],
      suggestions: ['Total employees', 'Today company summary']
    };
  }

  if (/(joined|joiner)/i.test(rawMsg)) {
    const recent = await Employee.find({ status: 'Active' })
      .sort({ joiningDate: -1 })
      .limit(8)
      .select('name employeeId department designation joiningDate')
      .lean();
    return {
      reply: `Most recently joined active employees:`,
      cards: [
        {
          type: 'list',
          title: 'Recent Joiners',
          items: recent.map((e) => ({
            title: `${e.name} (${e.employeeId})`,
            meta: `${e.designation} • ${e.department}`,
            badge: formatShortDate(e.joiningDate)
          }))
        }
      ],
      actions: [{ label: 'Employees', path: '/admin/employees' }],
      suggestions: ['Total employees', 'Who is absent today?']
    };
  }

  const showInactive = /inactive/i.test(rawMsg);
  const filter = {
    status: showInactive ? 'Inactive' : 'Active',
    ...(deptEntity ? { department: deptEntity.name } : {})
  };
  const [list, totalActive, totalInactive] = await Promise.all([
    Employee.find(filter).sort({ employeeId: 1 }).limit(15).select('name employeeId department designation status').lean(),
    Employee.countDocuments({ status: 'Active' }),
    Employee.countDocuments({ status: 'Inactive' })
  ]);

  return {
    reply: `${deptEntity ? `**${deptEntity.name}** has **${list.length}**` : `EMS has **${totalActive}** Active and **${totalInactive}** Inactive`} staff:`,
    cards: [
      {
        type: 'list',
        title: showInactive ? 'Inactive Staff' : deptEntity ? `${deptEntity.name} Team` : 'Active Employees',
        items: list.map((e) => ({
          title: `${e.name} (${e.employeeId})`,
          meta: `${e.designation} • ${e.department}`,
          badge: e.status
        }))
      }
    ],
    actions: [{ label: 'Manage Employees', path: '/admin/employees' }],
    suggestions: ['Birthdays this month', 'Recent joiners', 'Who is absent today?']
  };
}

/**
 * Recent Activity / Audit Logs handler (Admin).
 */
async function handleActivityLogsQuery({ isAdmin }) {
  if (!isAdmin) {
    return {
      reply: `Audit & Activity Logs are restricted to Admin.`,
      cards: [],
      actions: [],
      suggestions: ['Today summary']
    };
  }
  const logs = await ActivityLog.find().sort({ createdAt: -1 }).limit(10).lean();
  return {
    reply: logs.length ? `Latest **${logs.length}** EMS activity log(s):` : `No activity logs recorded yet.`,
    cards: logs.length
      ? [
          {
            type: 'list',
            title: 'Recent Activity Logs',
            items: logs.map((l) => ({
              title: l.action,
              meta: `${l.performedBy} • ${l.description}`,
              badge: formatIstTime(l.createdAt)
            }))
          }
        ]
      : [],
    actions: [{ label: 'Open Activity Logs', path: '/admin/logs' }],
    suggestions: ['Today company summary', 'Show pending approvals']
  };
}

/**
 * Unified Fallback Lookup (Phone Leads + COI Leads + Customer/Product/Invoice/Employee 360°).
 */
async function handleLookupQuery(rawMsg, user, roles, today, knowledge, employeeEntity) {
  const digits = rawMsg.replace(/\D/g, '');
  if (digits.length >= 6) {
    const tail = digits.slice(-8);
    const leadFilter = roles.isLeadManager ? {} : { assignedTo: user._id };

    const [mktMatches, coiMatches] = await Promise.all([
      Lead.find({ ...leadFilter, phoneNumber: { $regex: tail } })
        .populate('assignedTo', 'name employeeId')
        .limit(5)
        .select('customerName phoneNumber customerLocation status assignedTo stoveModel')
        .lean(),
      roles.isMarketing
        ? CoiLead.find({ phoneNumber: { $regex: tail } })
            .limit(4)
            .select('trainerName phoneNumber company status location')
            .lean()
        : Promise.resolve([])
    ]);

    const combined = [
      ...mktMatches.map((l) => ({
        title: `${l.customerName} • ${formatPhone91(l.phoneNumber)}`,
        meta: `${l.assignedTo?.name || 'Unassigned'} • ${l.customerLocation || 'No location'}${l.stoveModel ? ` • ${l.stoveModel}` : ''}`,
        badge: l.status
      })),
      ...coiMatches.map((c) => ({
        title: `COI: ${c.trainerName} • ${formatPhone91(c.phoneNumber)}`,
        meta: `${c.company}${c.location ? ` • ${c.location}` : ''}`,
        badge: c.status
      }))
    ];

    if (combined.length > 0) {
      return {
        reply: `Found **${combined.length}** matching record(s) for phone **${digits}**:`,
        cards: [{ type: 'list', title: 'Phone Lookup Results', items: combined }],
        actions: [{ label: 'Open Leads', path: roles.isAdmin ? '/admin/leads' : '/employee/leads' }],
        suggestions: ['Overdue follow-ups', 'Calling numbers today']
      };
    }
  }

  // Employee 360° Staff Pulse (Admin, Lead Manager, or self-lookup; polite privacy note for other staff)
  if (employeeEntity) {
    const isSelf = String(employeeEntity._id) === String(user?._id);
    if (!roles.isAdmin && !roles.isLeadManager && !isSelf) {
      return {
        reply: `Detailed staff profiles (**${employeeEntity.name}**) are restricted to Admin / Lead Manager access. You can check your own attendance, tasks, leads, or payslips anytime!`,
        cards: [],
        actions: [],
        suggestions: ['My attendance today', 'Today summary']
      };
    }
    const emp = await Employee.findById(employeeEntity._id)
      .select('name employeeId phone department designation status totalPoints joiningDate')
      .lean();

    if (emp) {
      const [att, calling, openTasks, leadCount, overdueCount] = await Promise.all([
        Attendance.findOne({ employee: emp._id, date: today.dateStr }).lean(),
        DailyCallingNumber.findOne({ employee: emp._id, date: today.dateStr }).lean(),
        Task.countDocuments({ assignedTo: emp._id, status: { $in: ['Pending', 'In Progress', 'Pending Review'] } }),
        Lead.countDocuments({ assignedTo: emp._id }),
        Lead.countDocuments({
          assignedTo: emp._id,
          nextFollowUpDate: { $lt: today.startOfDay },
          status: { $nin: CLOSED_LEAD_STATUSES }
        })
      ]);

      const isEmpMarketing =
        /marketing|telecall|sales/i.test(`${emp.department || ''} ${emp.designation || ''}`) ||
        Boolean(calling) ||
        leadCount > 0;

      const pulseItems = [
        { label: 'Today Att', value: att ? formatIstTime(att.checkIn) : 'Not In', tone: att ? 'green' : 'red' }
      ];
      if (isEmpMarketing) {
        pulseItems.push(
          { label: 'Calling No.', value: calling ? formatPhone91(calling.phoneNumber) : 'Not Set', tone: calling ? 'blue' : 'slate' },
          { label: 'Assigned Leads', value: String(leadCount), tone: 'slate' }
        );
      } else {
        pulseItems.push(
          { label: 'Department', value: emp.department || 'Staff', tone: 'blue' },
          { label: 'Status', value: emp.status || 'Active', tone: emp.status === 'Active' ? 'green' : 'slate' }
        );
      }

      return {
        reply: `**${emp.name}** (${emp.employeeId}) — ${emp.designation}, ${emp.department} (${emp.status}). Phone: **${formatPhone91(emp.phone)}**${isEmpMarketing ? `. Overdue Leads: **${overdueCount}**` : ''}.`,
        cards: [
          {
            type: 'metrics',
            title: `360° Staff Pulse — ${emp.employeeId}`,
            items: pulseItems
          }
        ],
        actions: roles.isAdmin
          ? [
              { label: 'Employees', path: '/admin/employees' },
              { label: 'Attendance', path: '/admin/attendance' }
            ]
          : [{ label: 'Marketing Leads', path: '/employee/leads' }],
        suggestions: isEmpMarketing
          ? [`${emp.name} leads`, `${emp.name} attendance`, 'Today summary']
          : [`${emp.name} attendance`, 'Today summary']
      };
    }
  }

  // Check if user searched for a product, lead (name/location/model), or invoice (strip filler words first)
  const cleanText = rawMsg
    .replace(/[^a-z0-9\s]/gi, ' ')
    .split(/\s+/)
    .filter((w) => w && !['show', 'get', 'tell', 'me', 'find', 'check', 'give', 'list', 'search', 'about', 'for', 'the', 'of', 'please', 'pls'].includes(w.toLowerCase()))
    .join(' ')
    .trim();
  if (cleanText.length >= 3 && !QUERY_STOP_WORDS.has(cleanText.toLowerCase())) {
    const regex = escapeRegex(cleanText);
    const [matchedProducts, matchedLeads, matchedInvoices] = await Promise.all([
      Product.find({ $or: [{ name: { $regex: regex, $options: 'i' } }, { modelCode: { $regex: regex, $options: 'i' } }] })
        .limit(5)
        .select('name stock unit price warehouseStock')
        .lean(),
      roles.isMarketing
        ? Lead.find({
            ...(roles.isLeadManager ? {} : { assignedTo: user._id }),
            $or: [
              { customerName: { $regex: regex, $options: 'i' } },
              { customerLocation: { $regex: regex, $options: 'i' } },
              { stoveModel: { $regex: regex, $options: 'i' } }
            ]
          })
            .populate('assignedTo', 'name')
            .limit(5)
            .select('customerName phoneNumber status assignedTo customerLocation')
            .lean()
        : Promise.resolve([]),
      roles.isAdmin
        ? Invoice.find({
            $or: [
              { customerName: { $regex: regex, $options: 'i' } },
              { invoiceNumber: { $regex: regex, $options: 'i' } }
            ]
          })
            .limit(4)
            .select('invoiceNumber customerName grandTotal paymentStatus')
            .lean()
        : Promise.resolve([])
    ]);

    if (matchedProducts.length > 0 || matchedLeads.length > 0 || matchedInvoices.length > 0) {
      const items = [
        ...matchedProducts.map((p) => ({
          title: `Product: ${p.name}`,
          meta: `${formatINR(p.price)} • Warehouse: ${p.warehouseStock || 0}`,
          badge: `${p.stock} ${p.unit || 'pcs'}`
        })),
        ...matchedLeads.map((l) => ({
          title: `Lead: ${l.customerName} (${formatPhone91(l.phoneNumber)})`,
          meta: `${l.assignedTo?.name || 'Unassigned'} • ${l.customerLocation || 'No location'}`,
          badge: l.status
        })),
        ...matchedInvoices.map((inv) => ({
          title: `${inv.invoiceNumber} — ${inv.customerName}`,
          meta: formatINR(inv.grandTotal),
          badge: inv.paymentStatus
        }))
      ];

      return {
        reply: `Found **${items.length}** EMS match(es) for **"${cleanText}"**:`,
        cards: [{ type: 'list', title: 'Site Search Results', items }],
        actions: [],
        suggestions: ['Today company summary', 'Stove price list']
      };
    }
  }

  return null;
}

/**
 * GET /api/assistant/bootstrap
 */
export const getAssistantBootstrap = async (req, res) => {
  try {
    const roles = checkRoles(req.user);
    const today = getIstDateBounds();
    const knowledge = await getTrainedKnowledge().catch(() => null);

    const quickPrompts = roles.isAdmin
      ? [
          'Today company summary',
          'Who is absent today?',
          'Show pending approvals',
          'Calling numbers today',
          'Direct visit leads',
          'Pending forward requests',
          'This month invoices & dues',
          'Stove price list',
          'Stove price list'
        ]
      : [
          'Today summary',
          'My attendance today',
          'My leave & expense status',
          ...(roles.isMarketing ? ['My overdue leads', 'Direct visit leads', 'Stove price list'] : ['My attendance today', 'Latest payslip']),
          'Latest payslip',
          'Upcoming holidays'
        ];

    const [attCount, pendingReqCount] = roles.isAdmin
      ? await Promise.all([
          Attendance.countDocuments({ date: today.dateStr }),
          Promise.all([
            Leave.countDocuments({ status: 'Pending' }),
            Expense.countDocuments({ status: 'Pending' }),
            AttendanceRequest.countDocuments({ status: 'Pending' })
          ]).then(([a, b, c]) => a + b + c)
        ])
      : [0, 0];

    res.json({
      assistantName: 'Friday',
      userName: req.user?.name || 'User',
      roleLabel: roles.isAdmin ? 'Admin / Management' : roles.isLeadManager ? 'Lead Manager' : req.user?.department || 'Employee',
      quickPrompts: [...new Set(quickPrompts)],
      pulse: roles.isAdmin ? { presentToday: attCount, pendingApprovals: pendingReqCount } : null,
      lastTrainedAt: knowledge?.trainingMeta?.lastTrainedAt || null
    });
  } catch (error) {
    console.error('Assistant bootstrap error:', error);
    res.status(500).json({ message: 'Failed to load assistant', error: error.message });
  }
};

/**
 * POST /api/assistant/train (Admin manual retrain trigger)
 */
export const triggerManualTraining = async (req, res) => {
  try {
    if (req.user?.role !== 'admin') {
      return res.status(403).json({ message: 'Only Admin can trigger site knowledge retraining.' });
    }
    const outcome = await runDailySiteTraining({ reason: 'manual_api' });
    res.json({
      success: true,
      durationMs: outcome.durationMs,
      trainingMeta: outcome.knowledge?.trainingMeta || null
    });
  } catch (error) {
    console.error('Manual site training error:', error);
    res.status(500).json({ message: 'Site training failed', error: error.message });
  }
};

/**
 * POST /api/assistant/query
 */
export const queryAssistant = async (req, res) => {
  try {
    const rawMsg = String(req.body?.message || '').trim();
    if (!rawMsg) {
      return res.status(400).json({ message: 'Message is required' });
    }

    const msg = rawMsg.toLowerCase();
    const roles = checkRoles(req.user);
    const today = getIstDateBounds();
    const knowledge = await getTrainedKnowledge();

    const dateCtx = { ...extractDateContext(msg, today), rawMsg };
    const employeeEntity = extractEmployeeEntity(rawMsg, knowledge);
    const deptEntity = extractDepartmentEntity(rawMsg, knowledge);

    const intent = detectBestIntent(rawMsg, msg, { dateCtx, employeeEntity });
    let result = null;

    switch (intent) {
      case 'greeting':
        result = {
          reply: `Hi **${req.user?.name || 'there'}**! Ask me anything about live EMS Attendance, Approvals, Direct Visit Leads, Call Forwards, Invoices, Flipkart/Warehouse Stock, Stove Prices, COI Leads, or Daily Snapshots.`,
          cards: [],
          actions: [],
          suggestions: roles.isAdmin
            ? ['Today company summary', 'Who is absent today?', 'Pending forward requests', 'Direct visit leads']
            : ['Today summary', 'My attendance today', 'Latest payslip', 'Stove price list']
        };
        break;
      case 'conversational_ack':
        result = {
          reply: `Glad to help! Let me know if you want to check anything else in EMS.`,
          cards: [],
          actions: [],
          suggestions: roles.isAdmin
            ? ['Today company summary', 'Employee wise leads', 'Direct visit leads']
            : ['Today summary', 'My attendance today', 'Stove price list']
        };
        break;
      case 'meta_identity':
        result = {
          reply: `I'm **Friday**, your EMS Desk Assistant — built directly on your live EMS workspace data and daily site updates (Attendance, Leads, Billing, Inventory, Stoves, COI & Shiprocket).`,
          cards: [],
          actions: [],
          suggestions: roles.isAdmin
            ? ['Today company summary', 'Direct visit leads', 'What can you do?']
            : ['Today summary', 'My attendance today', 'Stove price list']
        };
        break;
      case 'employees_directory':
        result = await handleEmployeesDirectoryQuery(roles, today, { rawMsg, deptEntity });
        break;
      case 'activity_logs':
        result = await handleActivityLogsQuery(roles);
        break;
      case 'training_retrain':
        result = await handleTrainingQuery(roles, knowledge, true);
        break;
      case 'training_status':
        result = await handleTrainingQuery(roles, knowledge, false);
        break;
      case 'digest':
        result = roles.isAdmin
          ? await handleAdminDigest(today, dateCtx)
          : await buildEmployeeDigest(req.user, today, roles);
        break;
      case 'attendance':
        result = await handleAttendanceQuery(req.user, roles, today, { dateCtx, employeeEntity, deptEntity });
        break;
      case 'calling_numbers':
        result = await handleCallingNumbersQuery(req.user, roles, today, { dateCtx, employeeEntity });
        break;
      case 'requests':
        result = await handleRequestsQuery(req.user, roles, { rawMsg, employeeEntity });
        break;
      case 'forward_requests':
        result = await handleForwardRequestsQuery(req.user, roles, { employeeEntity });
        break;
      case 'direct_visit':
        result = await handleDirectVisitQuery(req.user, roles, { employeeEntity });
        break;
      case 'coi_leads':
        result = await handleCoiLeadsQuery(req.user, roles, today, { rawMsg });
        break;
      case 'leads':
        result = await handleLeadsQuery(req.user, roles, today, { rawMsg, dateCtx, employeeEntity });
        break;
      case 'payslips':
        result = await handlePayslipQuery(req.user, roles, { employeeEntity });
        break;
      case 'billing':
        result = await handleBillingQuery(req.user, roles, today, { rawMsg, dateCtx });
        break;
      case 'inventory':
        result = await handleInventoryQuery(roles, { rawMsg });
        break;
      case 'shipping':
        result = await handleShippingQuery(rawMsg, roles);
        break;
      case 'stoves':
        result = await handleStoveQuery(rawMsg, roles, knowledge);
        break;
      case 'tasks':
        result = await handleTasksQuery(req.user, roles, { employeeEntity });
        break;
      case 'holidays':
        result = await handleHolidaysQuery(today, roles);
        break;
      case 'company_policy':
        result = await handleCompanyAndPolicyQuery(roles, knowledge, { rawMsg });
        break;
      case 'general_ai':
        result = null;
        break;
      default:
        result = await handleLookupQuery(rawMsg, req.user, roles, today, knowledge, employeeEntity);
        break;
    }

    if (!result) {
      const staffNames = (knowledge?.employees || []).map((e) => e.name).filter(Boolean);
      const aiParsed = intent === 'general_ai' ? { intent: 'general' } : await classifyQueryWithGemini(rawMsg, staffNames);
      if (aiParsed?.employeeName && !employeeEntity) {
        const matchedEmp = extractEmployeeEntity(aiParsed.employeeName, knowledge);
        if (matchedEmp) {
          result = await handleLookupQuery(aiParsed.employeeName, req.user, roles, today, knowledge, matchedEmp);
        }
      }
      if (!result && aiParsed?.intent && aiParsed.intent !== 'general') {
        if (aiParsed.intent === 'attendance') result = await handleAttendanceQuery(req.user, roles, today, { dateCtx, employeeEntity, deptEntity });
        else if (aiParsed.intent === 'leads') result = await handleLeadsQuery(req.user, roles, today, { rawMsg, dateCtx, employeeEntity });
        else if (aiParsed.intent === 'billing') result = await handleBillingQuery(req.user, roles, today, { rawMsg: aiParsed.invoiceNumber || rawMsg, dateCtx });
        else if (aiParsed.intent === 'stoves') result = await handleStoveQuery(rawMsg, roles, knowledge);
        else if (aiParsed.intent === 'shipping') result = await handleShippingQuery(rawMsg, roles);
        else if (aiParsed.intent === 'employees_directory') result = await handleEmployeesDirectoryQuery(roles, today, { rawMsg, deptEntity });
        else if (aiParsed.intent === 'approvals') result = await handleApprovalsQuery(req.user, roles, { rawMsg, employeeEntity });
        else if (aiParsed.intent === 'payslips') result = await handlePayslipsQuery(req.user, roles, { rawMsg, dateCtx, employeeEntity });
        else if (aiParsed.intent === 'summary') result = await handleSummaryQuery(req.user, roles, today, { dateCtx });
      }
      if (!result) {
        const geminiReply = await answerGeneralWithGemini(rawMsg, req.user?.name || 'User');
        if (geminiReply) {
          result = {
            reply: geminiReply,
            cards: [],
            actions: [],
            suggestions: roles.isAdmin
              ? ['Today company summary', 'Direct visit leads', 'Pending forward requests']
              : ['Today summary', 'My attendance today', 'Stove price list']
          };
        }
      }
    }

    if (!result) {
      recordUnmatchedQuery(rawMsg);
      result = {
        reply: `I couldn't find an exact EMS match for **"${rawMsg}"** yet — I have logged this phrasing for daily site training. Meanwhile, try any topic below (you can also mention a staff name or *"yesterday"* / *"last month"*):`,
        cards: [],
        actions: [],
        suggestions: roles.isAdmin
          ? ['Today company summary', 'Direct visit leads', 'Pending forward requests']
          : ['Today summary', 'My attendance today', 'Latest payslip', 'Stove price list']
      };
    }

    res.json(result);
  } catch (error) {
    console.error('Assistant query error:', error);
    res.status(500).json({ message: 'Assistant query failed', error: error.message });
  }
};
