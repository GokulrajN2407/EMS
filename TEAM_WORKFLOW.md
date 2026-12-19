# EMS Team Collaboration & New Feature Flow Guide

This guide is for the **2 developers** working on **SM Groups EMS** so both of you can safely modify, pull, push, and understand every new workflow without breaking each other's code.

---

## 1. Git Workflow (For 2 Developers)

### First-Time Setup (For Your Friend)
```powershell
git clone https://github.com/GokulrajN2407/EMS.git
cd EMS
```
Set your own Git name & email:
```powershell
git config user.name "<Your Name>"
git config user.email "<Your GitHub Email>"
```
Ask for the `.env` file privately (WhatsApp/secure share) and place it at `ems-backend/.env`. **Never commit `.env`.**

### Daily Workflow (Important!)
Always follow this order so you don't get conflicts:

1. **Before starting work — Pull latest changes:**
   ```powershell
   git checkout main
   git pull origin main
   ```
2. **Create a branch for your task (recommended):**
   ```powershell
   git checkout -b fix/courier-validation
   ```
3. **Make your edits, test locally, then check changed files:**
   ```powershell
   git status
   ```
4. **Stage & commit:**
   ```powershell
   git add .
   git commit -m "Describe clearly what you changed"
   ```
5. **Push your branch to GitHub:**
   ```powershell
   git push -u origin fix/courier-validation
   ```
6. **Merge into `main`:**
   - Open the GitHub repo → click **Compare & pull request** → review → **Merge pull request**.
   - Both developers run `git checkout main && git pull origin main` before starting the next task.

> **Never push these (already in `.gitignore`):**
> `node_modules/`, `.env`, `ems-backend/env`, `dist/`, `ems-frontend/assets/`, `uploads/`, `*.log`.

### Quick Troubleshooting
- **If `git push` asks for password:** GitHub does not accept account passwords. Use a **Personal Access Token (PAT)** with `repo` scope, `gh auth login`, or **GitHub Desktop**.
- **If you have a merge conflict:** Don't panic. Run `git status`, open the conflicted file(s), choose the correct lines between `<<<<<<<` and `>>>>>>>`, remove the markers, then `git add <file>` and `git commit`.

---

## 2. Architecture Overview

- **Backend:** `ems-backend/` (Express + MongoDB, port `5006` locally, `https://api.thesmgroups.com` live)
- **Frontend:** `ems-frontend/src/src/` (React + Vite + Tailwind, built to `ems-frontend/dist/`, `https://ems.thesmgroups.com` live)
- **Uploaded files:** Stored in `ems-backend/uploads/` and served from `/uploads/...` on the backend origin.

---

## 3. New Modules & End-to-End Flows

### A. Department Heads (`/admin/department-heads`)
- **Sidebar position:** `Workforce & HR` → `Estimations`, `Request Support`, `Department Heads`, `Employees`.
- **Current Team Heads:**
  | Department / Team | Team Head |
  | --- | --- |
  | Software Development / IT | **Sankarganesh Rathinavel** |
  | Sales And Marketing / Market and Account | **P.GANGA** |
  | COI (Center Of Information) / COI | **S Raja** |
- **Features:**
  - Displays only departments with an assigned head (plus **Add / Assign Head** button).
  - Clicking a department head card opens the team modal showing **active employees only** (excludes relieved/inactive/terminated).
  - Supports assigning & saving a **Team Leader** (`Department.teamLeader`).
  - Displays all **Assigned Team Tasks** for that department.

---

### B. Estimations (`/estimations` — Available to All Users)
- **Backend:** `models/Estimation.js`, `controllers/estimationController.js`, `routes/estimationRoutes.js`, `utils/estimationPdf.js`
- **Frontend:** `src/src/pages/EstimationPage.jsx`
- **Flow:**
  1. Any logged-in user creates an Estimation.
  2. Uses **Estimation Details (Department / Purpose)** (not Client Details).
  3. Categories: `Stationery`, `Material for Stove`, `Package Boxes`, `Trainers Salary`, `Other` (custom text input).
  4. Line items include **Description**, **Qty**, **Unit Cost**, **Discount %**, **Tax %**, and automatic **Grand Total**.
  5. **View** opens the generated executive PDF in a new tab; **PDF** downloads it.
  6. PDF includes company logo & theme color, styled table, `GRAND TOTAL` bar, **Team Head** signature block, and **Accounts Team Head** signature block.

---

### C. Request Support (`/support-requests`)
- **Backend:** `models/SupportRequest.js`, `controllers/supportRequestController.js`, `routes/supportRequestRoutes.js`
- **Frontend:** `src/src/pages/SupportRequestPage.jsx`
- **Smart Approval Routing:**
  - **Cross-Department Request** (e.g., `DHANUSH K` in Software Development raises request to `COI`):
    ```text
    pending_dept_head (Requester's Head: Sankarganesh Rathinavel)
      → pending_support_head (Target Head: S Raja, selects Team Leader / Member)
      → approved_for_member
      → in_progress (Target team uploads required proof docs)
      → pending_requester_verify (Raised team verifies proof)
      → pending_admin_approval (Admin final approval)
      → resolved
    ```
  - **Same-Department Request** (requester head === target head):
    `pending_dept_head` approval skips directly to `approved_for_member`.
- **Important Rules:**
  - **At least 1 document is required** when raising a request (drag & drop supported + live upload progress bar).
  - **Proof upload box** is only shown to the **target team** (not the requesting team).
  - Supports inline **Image / PDF / Excel (`xlsx`)** preview, **Download**, and **Admin-only Delete**.

---

### D. Tasks Board & Team Points
- **Backend:** `models/Task.js`, `controllers/taskController.js`, `routes/taskRoutes.js`
- **Frontend:** `TaskManagement.jsx`, `EmployeeMyTasks.jsx`, `PerformanceLeaderboard.jsx`
- **Key Distinction — `Reference Docs` vs `Proof Uploaded`:**
  - **`task.referenceDocs`:** Documents uploaded by Admin / Task Assigner when creating the task.
  - **`task.attachments`:** Proof documents uploaded by the Team / Team Head to complete the task (up to **10 files**, drag & drop supported, live progress bar).
- **Document Viewer Modal:**
  - Split-pane inline **Image / PDF** preview, **Download** button, **Remark & Request Re-upload** (sends remark back to team), and **Admin-only Delete**.
- **Team Tasks & Team Points Logic:**
  - Team tasks leave `assignedTo` empty and set `department` (e.g., `Software Development`).
  - **Individual `Employee.totalPoints`** is updated **only** when `assignedTo` is set.
  - **Team Leaderboard** groups by Team (**Team Head → Team Leader → Team Members**) and sums `t.points` of `Completed` tasks **once per team** (preventing duplicate `3 × 20 = 60` points).

---

### E. Stock, Requirements, Proof & Courier Transit Flow
- **Backend:** `models/ChannelOrder.js`, `controllers/commerceController.js`, `utils/stockLedgerHelper.js`
- **Frontend:** `StockSectionPage.jsx`, `CouriersPage.jsx`, `CommerceHubPage.jsx`
- **Strict Fulfillment Stage Flow:**
  ```text
  Requirement
    → ProofUploaded  (Ready for Add Courier — inventory uploads proof photo/video)
    → InTransit      (ONLY allowed after BOTH proof AND courier partner + shipping label are uploaded)
    → Delivered      (Moves stock from Transit to Sales)
  ```
- **Enforcement Rule:**
  - Both backend (`createOrder`, `updateOrder`, `uploadShippingLabel`) and frontend (`StockSectionPage.jsx`) block moving an order to `InTransit` unless:
    1. Proof document(s) exist (`proofStockPhoto` or `proofMedia`), **AND**
    2. Courier partner + shipping label (`shippingLabelUrl`) are uploaded.

---

## 4. Security Reminder
- `ems-backend/config/db.js` currently has a hardcoded MongoDB fallback URI. Keep the GitHub repository **Private** until that URI is removed and moved solely into `.env`.
