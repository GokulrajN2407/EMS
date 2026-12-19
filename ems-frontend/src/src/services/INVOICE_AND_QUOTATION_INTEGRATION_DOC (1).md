# 📑 THE SM GROUPS — Dedicated Invoice & Quotation Portals (EMS Integration)

> **Billing Portal**: `https://billing.thesmgroups.com`  
> **API Gateway Base**: `https://billing.thesmgroups.com/api`  
> **EMS Gateway Base**: `https://billing.thesmgroups.com/api/integrations/ems`  
> **Target Systems**: EMS (`ems.thesmgroups.com`) & Billing System  
> **Architecture Principle**: **Isolated Standalone Portals** (Zero sidebar, zero administrative access, strictly single-purpose containers like the Payslips page).

---

## 🎯 Architecture Overview (Like the Payslip Page)

Just like the **"My Payslips"** portal (`/portal/payslips`), the **Invoice** and **Quotation** pages are built as **100% Standalone Containers**:

```
┌────────────────────────────────────────────────────────────────────────┐
│  EMS SYSTEM (ems.thesmgroups.com)                                      │
│                                                                        │
│  WORKSPACE (In EMS Sidebar next of / below Dashboard):                 │
│  ├── 📊 Dashboard                                                      │
│  ├── 📄 Invoice    ───► [1-Click SSO] ───► ONLY Invoices Portal        │
│  ├── 📝 Quotation  ───► [1-Click SSO] ───► ONLY Quotations Portal      │
│  ├── ...                                                               │
│  └── 💳 My Payslips ───► [1-Click SSO] ───► ONLY Payslips Portal       │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│  BILLING SYSTEM (billing.thesmgroups.com)                              │
│                                                                        │
│  1. /portal/invoices:                                                  │
│     • Displays ONLY My Invoices                                        │
│     • NO sidebar, NO dashboard, NO administrative access               │
│     • Search, Filter, View Details, Download Official PDF, Create      │
│                                                                        │
│  2. /portal/quotations:                                                │
│     • Displays ONLY My Quotations                                      │
│     • NO sidebar, NO dashboard, NO administrative access               │
│     • Search, Filter, View Details, Download Official PDF, Create      │
│                                                                        │
│  3. /portal/payslips:                                                  │
│     • Displays ONLY My Payslips                                        │
│     • NO sidebar, NO dashboard, NO administrative access               │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 🔒 Permission & Access Rules

Only authorized personnel are permitted to view or create Invoices and Quotations:
1. **Sales And Marketing Department** (all staff whose department is `Sales And Marketing`, e.g., Mithun bala.V `TSMG010`).
2. **`TSMG006`** (DHANUSH K).
3. **Billing System Admin**.

> ⛔ **Strict Protection**: If an unauthorized staff member (e.g., Telecaller or Operations) attempts to open `/portal/invoices` or `/portal/quotations`, an **Access Restricted** card is displayed with no data exposed.

---

## ⚡ EMS 1-Click SSO Token API

When an employee clicks **Invoice**, **Quotation**, or **My Payslips** in EMS, the EMS backend calls the Billing System to generate a secure signed redirect link.

### Endpoint:
* **Method**: `POST`
* **URL**: `https://billing.thesmgroups.com/api/integrations/ems/sso-token`
* **Headers**:
  ```http
  x-client-key: sm_ems_live_8f93a1c5d7204e8b9a10fc43
  x-secret-key: sm_sec_9941a382e75dc9b314e7a890472e39bf
  Content-Type: application/json
  ```

### 1. Payload to Open INVOICE ONLY (`/portal/invoices`):
```json
{
  "staffId": "TSMG006",
  "name": "DHANUSH K",
  "email": "dhanush@thesmgroups.com",
  "department": "Development",
  "designation": "Full Stack Developer",
  "redirectTo": "/portal/invoices"
}
```

### 2. Payload to Open QUOTATION ONLY (`/portal/quotations`):
```json
{
  "staffId": "TSMG010",
  "name": "Mithun bala.V",
  "email": "mithun@thesmgroups.com",
  "department": "Sales And Marketing",
  "designation": "Sale Executive",
  "redirectTo": "/portal/quotations"
}
```

### 3. Payload to Open PAYSLIP ONLY (`/portal/payslips`):
```json
{
  "staffId": "TSMG005",
  "name": "Sachin M",
  "email": "sachin@thesmgroups.com",
  "redirectTo": "/portal/payslips"
}
```

### Response Example (`200 OK`):
```json
{
  "success": true,
  "ssoUrl": "https://billing.thesmgroups.com/auth/sso?token=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...&target=%2Fportal%2Finvoices"
}
```

When EMS opens `ssoUrl` in a new tab:
1. Billing authenticates the employee via token.
2. Displays the official **Brand Loader** (`LogoSpinner` with pulsing bull logo and wave dots: *"Redirecting to your invoice portal..."*).
3. Lands directly on `/portal/invoices` (or `/portal/quotations`).
4. **Result**: The employee sees **ONLY** their invoice/quotation table, with zero full access or dashboard navigation.

---

## 💻 EMS Code Integration Snippets

### 1. EMS Backend (Node.js Express / Service)

Place this inside `/var/www/ems-backend/services/billingService.js` on the server:

```javascript
const axios = require('axios');

const BILLING_GATEWAY = 'https://billing.thesmgroups.com/api/integrations/ems';
const HEADERS = {
  'x-client-key': process.env.EMS_BILLING_CLIENT_KEY || 'sm_ems_live_8f93a1c5d7204e8b9a10fc43',
  'x-secret-key': process.env.EMS_BILLING_SECRET_KEY || 'sm_sec_9941a382e75dc9b314e7a890472e39bf',
  'Content-Type': 'application/json'
};

/**
 * Get 1-Click Single Sign-On link for specific portal
 * @param {Object} employee - Employee document from EMS
 * @param {'invoices'|'quotations'|'payslips'} portalType
 */
async function getBillingPortalUrl(employee, portalType = 'payslips') {
  let target = '/portal/payslips';
  if (portalType === 'invoices') target = '/portal/invoices';
  if (portalType === 'quotations') target = '/portal/quotations';

  const res = await axios.post(`${BILLING_GATEWAY}/sso-token`, {
    staffId: employee.staffId || employee.customEmployeeId,
    email: employee.corporateEmail || employee.email,
    name: employee.fullName || employee.name,
    department: employee.department,
    designation: employee.designation,
    redirectTo: target
  }, { headers: HEADERS });

  return res.data.ssoUrl;
}

module.exports = { getBillingPortalUrl };
```

---

### 2. EMS Backend Controller / Route

```javascript
// In EMS backend routes:
router.get('/api/employee/billing-portal', async (req, res) => {
  try {
    const { type } = req.query; // 'invoices', 'quotations', or 'payslips'
    const employee = req.user;   // Current authenticated staff in EMS

    // RBAC: Invoices & Quotations are only allowed for Sales & Marketing OR TSMG006 (Dhanush)
    if (type === 'invoices' || type === 'quotations') {
      const dept = (employee.department || '').toLowerCase();
      const staffId = (employee.staffId || employee.customEmployeeId || '').toUpperCase();
      const isAllowed = dept.includes('sales') || staffId === 'TSMG006';

      if (!isAllowed) {
        return res.status(403).json({ message: 'Access allowed only for Sales And Marketing & TSMG006.' });
      }
    }

    const ssoUrl = await getBillingPortalUrl(employee, type);
    res.json({ success: true, ssoUrl });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Could not connect to Billing System' });
  }
});
```

---

### 3. EMS Frontend (Sidebar Component on `ems.thesmgroups.com`)

In your EMS Sidebar right below **Dashboard**:

```jsx
import React, { useState } from 'react';

const EMSSidebar = ({ currentEmployee }) => {
  const [opening, setOpening] = useState(null);

  const dept = (currentEmployee?.department || '').toLowerCase();
  const staffId = (currentEmployee?.staffId || currentEmployee?.customEmployeeId || '').toUpperCase();
  const isSalesOrDhanush = dept.includes('sales') || staffId === 'TSMG006';

  const openBillingPortal = async (portalType) => {
    try {
      setOpening(portalType);
      const res = await fetch(`/api/employee/billing-portal?type=${portalType}`);
      const data = await res.json();
      if (data.ssoUrl) {
        window.open(data.ssoUrl, '_blank');
      } else {
        alert(data.message || 'Unable to open portal');
      }
    } catch (err) {
      alert('Error launching billing portal');
    } finally {
      setOpening(null);
    }
  };

  return (
    <aside className="w-64 bg-white border-r">
      <div className="p-4 space-y-1">
        {/* Standard EMS Navigation */}
        <a href="/employee/attendance" className="flex items-center px-4 py-3 text-sm text-slate-600">
          Attendance
        </a>
        <a href="/employee/dashboard" className="flex items-center px-4 py-3 text-sm font-bold bg-red-600 text-white rounded-xl">
          Dashboard
        </a>

        {/* ── NEXT OF DASHBOARD: INVOICE & QUOTATION (Sales & Dhanush ONLY) ── */}
        {isSalesOrDhanush && (
          <div className="pt-1 pb-1 space-y-1">
            <button
              onClick={() => openBillingPortal('invoices')}
              disabled={opening === 'invoices'}
              className="w-full flex items-center justify-between px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-red-50 hover:text-red-600 rounded-xl transition-all"
            >
              <span className="flex items-center gap-2">
                📄 Invoices
              </span>
              <span className="text-[10px] uppercase tracking-wider bg-red-100 text-red-600 px-1.5 py-0.5 rounded font-bold">
                {opening === 'invoices' ? 'Opening...' : 'Portal'}
              </span>
            </button>

            <button
              onClick={() => openBillingPortal('quotations')}
              disabled={opening === 'quotations'}
              className="w-full flex items-center justify-between px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-red-50 hover:text-red-600 rounded-xl transition-all"
            >
              <span className="flex items-center gap-2">
                📝 Quotations
              </span>
              <span className="text-[10px] uppercase tracking-wider bg-red-100 text-red-600 px-1.5 py-0.5 rounded font-bold">
                {opening === 'quotations' ? 'Opening...' : 'Portal'}
              </span>
            </button>
          </div>
        )}

        {/* Other EMS Items */}
        <a href="/employee/leave" className="flex items-center px-4 py-3 text-sm text-slate-600">
          Leave Requests
        </a>
        <a href="/employee/complaints" className="flex items-center px-4 py-3 text-sm text-slate-600">
          File Complaint
        </a>
        <a href="/employee/expenses" className="flex items-center px-4 py-3 text-sm text-slate-600">
          My Expenses
        </a>
        <a href="/employee/id-card" className="flex items-center px-4 py-3 text-sm text-slate-600">
          My ID Card
        </a>
        <a href="/employee/tasks" className="flex items-center px-4 py-3 text-sm text-slate-600">
          My Tasks
        </a>

        {/* Payslips for ALL Staff */}
        <button
          onClick={() => openBillingPortal('payslips')}
          disabled={opening === 'payslips'}
          className="w-full flex items-center px-4 py-3 text-sm text-slate-600 hover:bg-slate-50 rounded-xl"
        >
          💳 {opening === 'payslips' ? 'Opening Payslips...' : 'My Payslips'}
        </button>

        <a href="/employee/profile" className="flex items-center px-4 py-3 text-sm text-slate-600">
          My Profile
        </a>
      </div>
    </aside>
  );
};

export default EMSSidebar;
```

---

## 🎨 Official Brand Loader (`LogoSpinner.jsx`)

When entering either portal or waiting for data, the official brand loader displays:
- **Logo**: Centered THE SM GROUPS bull logo with breathing pulse animation & glowing red drop-shadow.
- **Dots**: 3 sequential jumping dots in Dark Slate (`#0f172a`), Brand Red (`#DC2C2B`), and Slate (`#64748b`).
- **Subtitle**: Clear status text (`"Loading your invoices..."`, `"Redirecting to your quotation portal..."`).

---

## 🚀 Summary of URLs & Files

| Portal | Dedicated Route | Access Permitted | Experience |
|---|---|---|---|
| **Invoice** | `https://billing.thesmgroups.com/portal/invoices` | Sales & Marketing Department + TSMG006 | **Invoice ONLY** (No sidebar, no dashboard, like payslips) |
| **Quotation** | `https://billing.thesmgroups.com/portal/quotations` | Sales & Marketing Department + TSMG006 | **Quotation ONLY** (No sidebar, no dashboard, like payslips) |
| **Payslips** | `https://billing.thesmgroups.com/portal/payslips` | All Active Staff | **Payslips ONLY** (No sidebar, no dashboard) |

### Deployment:
- The latest frontend has been built into `d:\billing-system\frontend\dist\`.
- Upload the contents of `frontend/dist/` into Hostinger `public_html/`.
