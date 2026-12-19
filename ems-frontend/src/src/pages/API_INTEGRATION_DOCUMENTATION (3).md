# 🚀 THE SM GROUPS — EMS ⟷ Billing Integration Guide

> **Production Billing Domain**: `https://billing.thesmgroups.com`  
> **API Gateway Base URL**: `https://billing.thesmgroups.com/api/integrations/ems`  
> **Target System**: EMS (`ems.thesmgroups.com`)

---

## 📌 Summary of Integration

There are **ONLY 2 API Endpoints** required to connect EMS with Billing:

| # | Action in EMS | API Endpoint in Billing System |
|---|---------------|--------------------------------|
| **1** | **When HR submits "Register New Employee" modal** | `POST /api/integrations/ems/sync-employee` |
| **2** | **When Employee clicks "My Payslips" in sidebar** | `POST /api/integrations/ems/sso-token` *(or direct link)* |

---

## 🔑 Authentication Headers (Included in all requests)

```http
x-client-key: sm_ems_live_8f93a1c5d7204e8b9a10fc43
x-secret-key: sm_sec_9941a382e75dc9b314e7a890472e39bf
Content-Type: application/json
```

---

## 1️⃣ ENDPOINT 1: Add / Register Employee in Billing System

Triggered automatically in EMS backend whenever HR clicks **"+ Add Employee"** on `ems.thesmgroups.com/admin/employees`.

* **Method**: `POST`
* **URL**: `https://billing.thesmgroups.com/api/integrations/ems/sync-employee`

### 📦 Exact Request Payload (Matching EMS Register Form):

```json
{
  "profilePic": "https://ems.thesmgroups.com/uploads/employees/priya.jpg",
  "name": "PRIYA R",
  "bloodGroup": "B+",
  "dob": "12/04/1998",
  "dateOfJoining": "01/03/2026",
  "staffId": "TSMG018",
  "password": "Password@123",
  "email": "priya.r@thesmgroups.com",
  "phone": "9876543210",
  "emergencyContact": "9876500000",
  "department": "Telecaller",
  "designation": "Senior Telecalling Specialist",
  "address": "No. 45, Gandhi Road, Chennai, Tamil Nadu",
  "points": 0,
  "status": "Active"
}
```

> 💡 **Smart Aliasing Supported**: The backend also accepts `customEmployeeId`, `corporateEmail`, `residentialAddress`, `loginPassword`, `fullName`, and `profileImage` automatically.

### ✅ Success Response (`200 OK` / `201 Created`):

```json
{
  "success": true,
  "action": "created",
  "message": "Employee 'PRIYA R' (TSMG018) created in Billing System with ID TSMG018.",
  "user": {
    "_id": "6707a098bc1234def",
    "name": "PRIYA R",
    "email": "priya.r@thesmgroups.com",
    "phone": "9876543210",
    "staffId": "TSMG018",
    "department": "Telecaller",
    "designation": "Senior Telecalling Specialist",
    "status": "Active"
  }
}
```

---

## 2️⃣ ENDPOINT 2: "My Payslips" Sidebar Button (1-Click SSO)

In EMS Sidebar on `ems.thesmgroups.com/employee`, place a **"My Payslips"** button right below **"My Tasks"** (and above "My Profile").

```
  WORKSPACE
  ├── Attendance
  ├── Dashboard
  ├── Leave Requests
  ├── File Complaint
  ├── My Expenses
  ├── My ID Card
  ├── My Tasks
  ├── 💳 My Payslips   <-- (ADD THIS BUTTON HERE)
  └── My Profile
```

### 🛠️ Implementation Option A: Backend SSO Call (Recommended)

When employee clicks **"My Payslips"**, EMS frontend calls your EMS backend, which calls Billing API:

* **Method**: `POST`
* **URL**: `https://billing.thesmgroups.com/api/integrations/ems/sso-token`

#### Request Payload:
```json
{
  "staffId": "TSMG018",
  "email": "priya.r@thesmgroups.com",
  "name": "PRIYA R",
  "department": "Telecaller",
  "designation": "Senior Telecalling Specialist",
  "redirectTo": "/portal/payslips"
}
```

#### Response:
```json
{
  "success": true,
  "ssoUrl": "https://billing.thesmgroups.com/auth/sso?token=eyJhbGciOiJIUzI1Ni...&target=%2Fportal%2Fpayslips"
}
```
👉 *EMS opens `ssoUrl` in a new browser tab (`window.open(ssoUrl, '_blank')`). The employee is instantly logged into their Billing portal payslips without password prompts!*

---

### 🛠️ Implementation Option B: Direct Hyperlink (Simplest)

EMS can directly render a standard link in the sidebar without a backend proxy:

```html
<a 
  href="https://billing.thesmgroups.com/api/integrations/ems/sso-redirect?client_key=sm_ems_live_8f93a1c5d7204e8b9a10fc43&client_secret=sm_sec_9941a382e75dc9b314e7a890472e39bf&staffId=TSMG018&redirect_to=/portal/payslips" 
  target="_blank"
  class="sidebar-link"
>
  <i class="icon-payslip"></i>
  <span>My Payslips</span>
</a>
```

---

## 💻 EMS Code Integration Snippets

### 1. Node.js (EMS Backend)
```javascript
const axios = require('axios');

const BILLING_GATEWAY = 'https://billing.thesmgroups.com/api/integrations/ems';
const HEADERS = {
  'x-client-key': 'sm_ems_live_8f93a1c5d7204e8b9a10fc43',
  'x-secret-key': 'sm_sec_9941a382e75dc9b314e7a890472e39bf',
  'Content-Type': 'application/json'
};

// 1. Trigger when new employee registers in EMS
async function onEmployeeRegister(employeeData) {
  try {
    const res = await axios.post(`${BILLING_GATEWAY}/sync-employee`, employeeData, { headers: HEADERS });
    console.log('Employee synced to Billing:', res.data);
  } catch (err) {
    console.error('Failed to sync to billing:', err.response?.data || err.message);
  }
}

// 2. Trigger when staff clicks "My Payslips" in EMS
async function getPayslipSsoUrl(employee) {
  const res = await axios.post(`${BILLING_GATEWAY}/sso-token`, {
    staffId: employee.staffId,
    email: employee.email,
    name: employee.name,
    redirectTo: '/portal/payslips'
  }, { headers: HEADERS });

  return res.data.ssoUrl;
}
```

---

### 2. PHP (EMS Backend / Laravel)
```php
<?php

function syncEmployeeToBilling($employee) {
    $url = "https://billing.thesmgroups.com/api/integrations/ems/sync-employee";
    
    $payload = json_encode([
        "profilePic"       => $employee['profilePic'] ?? '',
        "name"             => $employee['name'],
        "bloodGroup"       => $employee['bloodGroup'] ?? '',
        "dob"              => $employee['dob'] ?? '',
        "dateOfJoining"    => $employee['dateOfJoining'] ?? '',
        "staffId"          => $employee['customEmployeeId'] ?? $employee['staffId'],
        "password"         => $employee['password'] ?? 'Password@123',
        "email"            => $employee['corporateEmail'] ?? $employee['email'],
        "phone"            => $employee['phone'],
        "emergencyContact" => $employee['emergencyContact'] ?? '',
        "department"       => $employee['department'] ?? '',
        "designation"      => $employee['designation'] ?? '',
        "address"          => $employee['residentialAddress'] ?? '',
        "points"           => $employee['points'] ?? 0,
        "status"           => "Active"
    ]);

    $ch = curl_init($url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_POSTFIELDS, $payload);
    curl_setopt($ch, CURLOPT_HTTPHEADER, [
        "Content-Type: application/json",
        "x-client-key: sm_ems_live_8f93a1c5d7204e8b9a10fc43",
        "x-secret-key: sm_sec_9941a382e75dc9b314e7a890472e39bf"
    ]);

    $response = curl_exec($ch);
    curl_close($ch);
    return json_decode($response, true);
}
?>
```

---

## 3️⃣ Deployment to VPS (`187.77.184.25`)

To deploy this updated integration controller to your VPS:

```powershell
scp "d:\billing-system\backend\controllers\integrationController.js" root@187.77.184.25:/var/www/billing-backend/controllers/
ssh root@187.77.184.25 "pm2 restart all"
```
