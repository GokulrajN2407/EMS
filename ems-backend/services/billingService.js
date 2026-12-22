import axios from 'axios';

const BILLING_GATEWAY = 'https://billing.thesmgroups.com/api/integrations/ems';

const getBillingConfig = () => {
  const clientKey = process.env.EMS_BILLING_CLIENT_KEY || process.env.EMS_CLIENT_KEY || 'sm_ems_live_8f93a1c5d7204e8b9a10fc43';
  const secretKey = process.env.EMS_BILLING_SECRET_KEY || process.env.EMS_CLIENT_SECRET || 'sm_sec_9941a382e75dc9b314e7a890472e39bf';
  return {
    clientKey,
    secretKey,
    headers: {
      'x-client-key': clientKey,
      'x-secret-key': secretKey,
      'Content-Type': 'application/json'
    }
  };
};

const formatDateToDDMMYYYY = (dateVal) => {
  if (!dateVal) return '';
  const str = String(dateVal).trim();
  const ddmmyyyyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (ddmmyyyyMatch) {
    const day = ddmmyyyyMatch[1].padStart(2, '0');
    const month = ddmmyyyyMatch[2].padStart(2, '0');
    const year = ddmmyyyyMatch[3];
    return `${day}/${month}/${year}`;
  }
  try {
    const d = new Date(str);
    if (isNaN(d.getTime())) return str;
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  } catch {
    return '';
  }
};

/**
 * 1. Synchronize newly registered or updated employee to Billing System
 * Includes emergencyContact, canonical profile URL from EMS site, and residential address.
 */
export const syncEmployeeToBilling = async (employee) => {
  if (!employee) return null;

  try {
    const emp = employee.toObject ? employee.toObject() : employee;
    const staffId = emp.employeeId || emp.staffId || '';

    // Generate canonical profile picture URL from our EMS site
    let profilePic = '';
    if (emp.profilePhoto) {
      if (typeof emp.profilePhoto === 'string' && emp.profilePhoto.startsWith('http')) {
        profilePic = emp.profilePhoto;
      } else {
        const baseUrl = process.env.EMS_PUBLIC_URL || 'https://ems.thesmgroups.com';
        profilePic = `${baseUrl}/api/employees/${staffId}/photo`;
      }
    }

    const payload = {
      profilePic,
      name: emp.name || '',
      bloodGroup: emp.bloodGroup || '',
      dob: formatDateToDDMMYYYY(emp.dateOfBirth),
      dateOfJoining: formatDateToDDMMYYYY(emp.joiningDate),
      staffId: staffId,
      password: emp.plainTextPassword || emp.password || 'Password@123',
      email: emp.email || '',
      phone: emp.phone || '9876543210',
      emergencyContact: emp.emergencyContact || '',
      department: emp.department || '',
      designation: emp.designation || '',
      address: emp.address || '',
      points: emp.totalPoints || emp.points || 0,
      status: emp.status || 'Active'
    };

    console.log(`[Billing Sync] Syncing employee ${payload.staffId} (${payload.name}) to Billing System...`);
    console.log(`  - Emergency Contact: "${payload.emergencyContact}" | Address: "${payload.address}" | Photo URL: "${payload.profilePic}"`);

    const { headers } = getBillingConfig();

    const res = await axios.post(`${BILLING_GATEWAY}/sync-employee`, payload, {
      headers,
      timeout: 10000
    });

    console.log(`[Billing Sync SUCCESS] Employee ${payload.staffId}:`, res.data?.message || res.status);
    return { success: true, data: res.data };
  } catch (err) {
    const errorMsg = err.response?.data?.message || err.response?.data || err.message;
    console.error(`[Billing Sync ERROR] Failed for ${employee?.employeeId || employee?.staffId || 'employee'}:`, errorMsg);
    return { success: false, error: errorMsg };
  }
};

/**
 * 2. Synchronize all active employees to Billing System
 */
export const syncAllEmployeesToBillingService = async () => {
  try {
    const Employee = (await import('../models/Employee.js')).default;
    const employees = await Employee.find({ status: { $ne: 'Terminated' } });
    console.log(`[Billing Sync Service] Starting background sync for all ${employees.length} employees...`);
    let count = 0;
    for (const emp of employees) {
      const res = await syncEmployeeToBilling(emp);
      if (res?.success) count++;
    }
    console.log(`[Billing Sync Service] Successfully synced ${count} of ${employees.length} employees.`);
    return { success: true, count, total: employees.length };
  } catch (err) {
    console.error('[Billing Sync Service ERROR]:', err.message);
    return { success: false, error: err.message };
  }
};

/**
 * 3. Generate 1-Click SSO Token for Staff into Billing Portal
 * Supports /staff/invoices, /staff/quotations, and /portal/payslips
 */
export const getStaffBillingSsoUrl = async (employee, target = 'payslips') => {
  const staffId = employee.employeeId || employee.staffId || '';
  const email = employee.email || employee.corporateEmail || '';
  const name = employee.name || employee.fullName || '';
  const department = employee.department || '';
  const designation = employee.designation || '';
  const role = employee.role || 'employee';
  const isAdmin = role === 'admin';
  const isDeepak = staffId.toUpperCase() === 'TSMG018' || name.toLowerCase().includes('deepak');
  const deptLower = department.toLowerCase();
  const desigLower = designation.toLowerCase();
  const isSalesOrAllowedStaff =
    isAdmin ||
    isDeepak ||
    staffId.toUpperCase() === 'TSMG006' ||
    staffId.toUpperCase() === 'TSMG025' ||
    name.toLowerCase().includes('samaraj') ||
    deptLower.includes('sales') ||
    deptLower.includes('marketing') ||
    deptLower.includes('mechanical') ||
    deptLower.includes('account') ||
    desigLower.includes('mechanical') ||
    desigLower.includes('account');
  const isBillingTarget =
    target === 'invoices' || target === '/portal/invoices' || target === '/staff/invoices' || target === '/admin/invoices' ||
    target === 'quotations' || target === '/portal/quotations' || target === '/staff/quotations' || target === '/admin/quotations';
  const isSalesAuthorized = isAdmin || (isSalesOrAllowedStaff && isBillingTarget);
  const { headers } = getBillingConfig();

  let redirectTo = isAdmin ? '/admin/payslips' : '/portal/payslips';
  if (target === 'invoices' || target === '/portal/invoices' || target === '/staff/invoices' || target === '/admin/invoices') {
    redirectTo = isAdmin ? '/admin/invoices' : '/portal/invoices';
  } else if (target === 'quotations' || target === '/portal/quotations' || target === '/staff/quotations' || target === '/admin/quotations') {
    redirectTo = isAdmin ? '/admin/quotations' : '/portal/quotations';
  } else if (target === 'payslips' || target === '/portal/payslips' || target === '/admin/payslips') {
    redirectTo = isAdmin ? '/admin/payslips' : '/portal/payslips';
  } else if (typeof target === 'string' && target.startsWith('/')) {
    redirectTo = target;
  }

  const payload = {
    staffId,
    email,
    name,
    role,
    department: isSalesAuthorized ? 'Sales And Marketing' : department,
    designation,
    redirectTo
  };

  try {
    const res = await axios.post(`${BILLING_GATEWAY}/sso-token`, payload, {
      headers,
      timeout: 10000
    });

    if (res.data?.ssoUrl) {
      return res.data.ssoUrl;
    }
    throw new Error(res.data?.message || 'Billing portal did not return an SSO URL');
  } catch (err) {
    const errorMsg = err.response?.data?.message || err.response?.data || err.message;
    console.error(`[Billing SSO Error] Failed for ${staffId} target ${target}:`, errorMsg);
    throw new Error(typeof errorMsg === 'string' ? errorMsg : 'Failed to generate Billing SSO link');
  }
};

export const getPayslipSsoUrl = async (employee) => {
  return getStaffBillingSsoUrl(employee, 'payslips');
};

/**
 * 4. Sync requirement & fulfillment status back to Billing System
 * Stages: 'Requirement' | 'ProofUploaded' | 'InTransit' | 'Delivered'
 */
export const syncRequirementStatusToBilling = async (invoiceNumber, requirementStatus) => {
  const inv = String(invoiceNumber || '').trim();
  if (!inv) return null;
  const allowed = ['Requirement', 'ProofUploaded', 'InTransit', 'Delivered'];
  if (!allowed.includes(requirementStatus)) return null;

  try {
    const { headers } = getBillingConfig();
    const res = await axios.post(
      `${BILLING_GATEWAY}/requirement-status`,
      { invoiceNumber: inv, requirementStatus },
      { headers, timeout: 8000 }
    );
    return res.data;
  } catch (err) {
    console.error(
      `[Billing Requirement Sync ERROR] ${inv} -> ${requirementStatus}:`,
      err.response?.data?.message || err.message
    );
    return null;
  }
};
