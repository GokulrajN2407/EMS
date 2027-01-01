
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '.env') });

import dns from 'dns';
if (process.platform === 'win32') {
  try {
    dns.setDefaultResultOrder('ipv4first');
    dns.setServers(['8.8.8.8', '8.8.4.4']);
  } catch (e) {}
}

import express from 'express';
import cors from 'cors';
import { connectDB } from './config/db.js';

import authRoutes from './routes/authRoutes.js';
import employeeRoutes from './routes/employeeRoutes.js';
import taskRoutes from './routes/taskRoutes.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import activityLogRoutes from './routes/activityLogRoutes.js';
import canvaRoutes from './routes/canvaRoutes.js';
import attendanceRoutes from './routes/attendanceRoutes.js';
import departmentRoutes from './routes/departmentRoutes.js';
import expenseRoutes from './routes/expenseRoutes.js';
import leaveRoutes from './routes/leaveRoutes.js';
import complaintRoutes from './routes/complaintRoutes.js';
import holidayRoutes from './routes/holidayRoutes.js';
import memoryRoutes from './routes/memoryRoutes.js';
import leadRoutes from './routes/leadRoutes.js';
import stoveRoutes from './routes/stoveRoutes.js';
import npcRoutes from './routes/npcRoutes.js';
import coiLeadRoutes from './routes/coiLeadRoutes.js';
import placementLeadRoutes from './routes/placementLeadRoutes.js';
import assetRoutes from './routes/assetRoutes.js';
import invoiceRoutes from './routes/invoiceRoutes.js';
import productRoutes from './routes/productRoutes.js';
import companyRoutes from './routes/companyRoutes.js';
import payslipRoutes from './routes/payslipRoutes.js';
import categoryRoutes from './routes/categoryRoutes.js';
import shippingRoutes from './routes/shippingRoutes.js';
import assistantRoutes from './routes/assistantRoutes.js';
import flipkartRoutes from './routes/flipkartRoutes.js';
import estimationRoutes from './routes/estimationRoutes.js';
import supportRequestRoutes from './routes/supportRequestRoutes.js';
import commerceRoutes from './routes/commerceRoutes.js';
import welderRoutes from './routes/welderRoutes.js';
import chatRoutes from './routes/chatRoutes.js';

import { syncAllEmployeePasswords } from './utils/syncEmployeePasswords.js';
import { startAutoCheckOutCron } from './services/autoCheckoutCron.js';
import { startAssistantTrainerCron } from './services/assistantTrainerCron.js';
import { syncAllEmployeesToBillingService } from './services/billingService.js';

// Connect to database and sync passwords & billing accounts
connectDB().then(() => {
  syncAllEmployeePasswords();
  startAutoCheckOutCron();
  startAssistantTrainerCron();
  // Asynchronously ensure all employees are up-to-date in Billing System
  syncAllEmployeesToBillingService().catch(err => {
    console.error('Initial background Billing sync error:', err.message);
  });
});

const app = express();

// Universal CORS & Preflight handler
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (!origin || origin.endsWith('.thesmgroups.com') || origin.includes('localhost') || origin.includes('127.0.0.1')) {
    res.setHeader('Access-Control-Allow-Origin', origin || '*');
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept, Origin, x-skip-cache, X-Skip-Cache');
  
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

app.use(cors({
  origin: true,
  credentials: true,
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin', 'x-skip-cache', 'X-Skip-Cache']
}));

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Serve static uploads (for stove images & videos, festival memories, receipts, etc.)
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), {
  maxAge: '7d',
  etag: true,
  setHeaders: (res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
}));
app.use('/api/uploads', express.static(path.join(__dirname, 'uploads'), {
  maxAge: '7d',
  etag: true,
  setHeaders: (res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
}));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/employee', employeeRoutes);
app.use('/api/staff', employeeRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api', analyticsRoutes); // contains /api/dashboard and /api/performance
app.use('/api/activity-logs', activityLogRoutes);
app.use('/api/canva', canvaRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/departments', departmentRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/leaves', leaveRoutes);
app.use('/api/complaints', complaintRoutes);
app.use('/api/holidays', holidayRoutes);
app.use('/api/memories', memoryRoutes);
app.use('/api/leads', leadRoutes);
app.use('/api/stoves', stoveRoutes);
app.use('/api/npc-documents', npcRoutes);
app.use('/api/coi-leads', coiLeadRoutes);
app.use('/api/placement-leads', placementLeadRoutes);
app.use('/api/assets', assetRoutes);
app.use('/api/invoices', invoiceRoutes);
app.use('/api/products', productRoutes);
app.use('/api/companies', companyRoutes);
app.use('/api/payslips', payslipRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/shipping', shippingRoutes);
app.use('/api/assistant', assistantRoutes);
app.use('/api/commerce', commerceRoutes);
app.use('/api/flipkart', flipkartRoutes);
app.use('/api/estimations', estimationRoutes);
app.use('/api/support-requests', supportRequestRoutes);
app.use('/api/welders', welderRoutes);
app.use('/api/chat', chatRoutes);

app.get('/', (req, res) => {
  res.send('API is running...');
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', time: new Date() });
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date() });
});

// Universal global error handler ensuring CORS headers are always returned
app.use((err, req, res, next) => {
  console.error('Express global error:', err);
  const origin = req.headers.origin;
  if (!origin || origin.endsWith('.thesmgroups.com') || origin.includes('localhost') || origin.includes('127.0.0.1')) {
    res.setHeader('Access-Control-Allow-Origin', origin || '*');
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept, Origin, x-skip-cache, X-Skip-Cache');
  res.status(err.status || 500).json({
    message: err.message || 'Server error',
    error: process.env.NODE_ENV === 'production' ? null : err.stack
  });
});

const PORT = process.env.PORT || 5000;

if (!process.env.VERCEL) {
  app.listen(PORT, '0.0.0.0', () => console.log(`Server running on port ${PORT}`));
}

export default app;
