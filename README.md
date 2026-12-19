# SM Groups — Employee Management System (EMS)

Full-stack EMS platform for **The SM Groups**, containing both backend API and React frontend.

## Project Structure

```text
EMS/
├── ems-backend/          # Node.js + Express + MongoDB (port 5006)
│   ├── config/           # DB connection
│   ├── controllers/      # Route handlers & business logic
│   ├── middleware/       # Auth & role guards
│   ├── models/           # Mongoose schemas
│   ├── routes/           # Express API routes (/api/*)
│   ├── services/         # Billing & external integrations
│   ├── utils/            # PDF generators, stock helpers, etc.
│   └── server.js         # Entry point
├── ems-frontend/         # React + Vite + Tailwind CSS
│   ├── src/src/          # React source code
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/     # Axios API client
│   │   └── store/
│   ├── index.html
│   ├── tailwind.config.js
│   └── package.json
├── TEAM_WORKFLOW.md      # Team Git collaboration & new feature flow guide
└── .gitignore
```

## Local Setup

### 1. Backend
```powershell
cd ems-backend
npm install
```
Create `ems-backend/.env` with your MongoDB URI, JWT secret, and port (never commit `.env`):
```env
PORT=5006
MONGODB_URI=<your-mongodb-uri>
JWT_SECRET=<your-jwt-secret>
```
Run backend:
```powershell
npm start
```

### 2. Frontend
```powershell
cd ems-frontend
npm install
npm run build
```
Serve locally:
```powershell
npx serve -s dist -l 3000
```
Or run Vite dev server:
```powershell
npm run dev
```

## Deployment (Live Server — `187.77.184.25`)
```powershell
# Backend changed files
scp ems-backend/controllers/<file>.js root@187.77.184.25:/var/www/ems-backend/controllers/

# Frontend build
cd ems-frontend
npm run build
scp -r dist\* root@187.77.184.25:/var/www/ems-frontend/
```
Then on the VPS:
```bash
pm2 restart ems-backend
```

See [TEAM_WORKFLOW.md](./TEAM_WORKFLOW.md) for the **2-developer Git workflow** and documentation of all **new modules & flows**.
