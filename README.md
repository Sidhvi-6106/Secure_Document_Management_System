# Personal Expense Tracker

> **Full‑stack personal finance application** for tracking income, expenses, EMIs, bill reminders, notifications, reports, and AI‑assisted financial suggestions.

---

## Table of Contents
- [Project Overview](#project-overview)
- [Tech Stack](#tech-stack)
- [Features](#features)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Installation & Quick Start](#installation--quick-start)
- [API Overview](#api-overview)
- [Frontend Details](#frontend-details)
- [Deployment](#deployment)
- [Environment Variables](#environment-variables)
- [Contributing](#contributing)
- [License](#license)

---

## Project Overview
Personal Expense Tracker is a **React/Vite** frontend paired with an **Express/MongoDB** backend. It helps users manage their finances, stay on top of recurring payments, get actionable insights, and interact with an AI‑driven finance assistant.

---

## Tech Stack
| Layer | Technology |
|---|---|
| **Frontend** | React 19, Vite, React Router, Zustand, Axios |
| **Styling** | Tailwind CSS 4 (plus custom CSS) |
| **Charts** | Chart.js, react‑chartjs‑2 |
| **UI Helpers** | lucide‑react icons, react‑hot‑toast |
| **Backend** | Node.js, Express 5 |
| **Database** | MongoDB with Mongoose |
| **Auth** | JWT, bcryptjs, HTTP‑only cookie sessions |
| **AI** | Groq SDK (OpenAI‑compatible) |
| **Deployment** | Vercel (frontend) & Render (backend) |

---

## Features
- **User authentication** (registration, login, JWT cookies)
- **Profile management** – username, phone, city, occupation, currency, monthly income
- **Transaction CRUD** – add, edit, view, soft‑delete income & expense records
- **EMI tracker** – due dates, paid/unpaid status, automatic payment toggles
- **Bill reminders** – recurring (monthly/quarterly/yearly) bills with notifications
- **Analytics & reports** – expense ratio, EMI ratio, savings, category breakdowns
- **AI‑powered suggestions & chatbot** – finance advice using Groq API
- **Local UI settings** – theme, compact mode, notifications, email summaries, AI insight toggle
- **Vercel rewrites** – seamless frontend‑backend communication in production

---

## Project Structure
```
expense-tracker/
├─ backend/               # Express API, MongoDB models, auth, AI routes
│   ├─ middleware/
│   ├─ models/
│   ├─ routes/
│   ├─ server.js
│   └─ package.json
└─ frontend/              # React Vite app
    ├─ public/
    ├─ src/
    │   ├─ components/
    │   ├─ context/
    │   ├─ pages/
    │   ├─ utils/
    │   ├─ App.jsx
    │   └─ main.jsx
    ├─ vite.config.js
    ├─ tailwind.config.js
    ├─ vercel.json
    └─ package.json
```

---

## Prerequisites
- **Node.js** v18+ (https://nodejs.org/)
- **npm** (comes with Node) or **yarn**
- **MongoDB Atlas** account or local MongoDB instance
- Optional: **Groq API key** for AI features

---

## Installation & Quick Start
> Open two terminal windows from the project root.

### 1️⃣ Backend
```bash
cd backend
npm install
# Copy the example env and edit with your values
cp .env.example .env
# Edit .env → set DB_URL, JWT_SECRET, etc.
npm run dev   # starts with nodemon on the configured PORT
```
Backend will be available at `http://localhost:4000`.

### 2️⃣ Frontend
```bash
cd frontend
npm install
npm run dev
```
Frontend runs at `http://localhost:5173` and proxies API calls to the backend.

---

## API Overview
| Module | Base Path | Purpose |
|---|---|---|
| **Auth** | `/auth-api` | Register, login, logout, profile, password changes |
| **Transactions** | `/transactions-api` | Income & expense CRUD |
| **EMI** | `/emi-api` | EMI CRUD, paid/unpaid toggles |
| **Bill Reminders** | `/bill‑reminder-api` | Recurring bill CRUD, payment automation |
| **Analytics** | `/analytics-api` | Quick health metrics, AI analysis |
| **AI** | `/ai-api` | Suggestions & chatbot |

---

## Frontend Details
- **Routing** – React Router v7 with protected routes based on auth state.
- **State** – Global finance/auth state managed by Zustand.
- **API Client** – Centralised Axios instance (`src/utils/apiBase.js`).
- **Charts** – Dashboard visualisations using Chart.js.
- **Notifications** – Toasts via `react-hot-toast` and an in‑app notification centre.
- **Theme** – Dark/Light mode with Tailwind utilities.

---

## Deployment
### Frontend (Vercel)
- `vercel.json` contains rewrites that forward `/auth-api`, `/transactions-api`, etc. to the Render backend URL.
- Deploy via the Vercel CLI or GitHub integration.

### Backend (Render)
- Add the environment variables from the **Backend** section.
- Set the service type to **Node.js** and the start command to `npm start`.
- Ensure the public URL matches the rewrite destination in `frontend/vercel.json`.

---

## Environment Variables
### Backend (`backend/.env`)
```
PORT=4000                     # API port (must match Vite proxy)
DB_URL=your_mongodb_uri       # MongoDB connection string
JWT_SECRET=your_secret_key    # Used to sign JWTs
GROQ_API_KEY=your_groq_key   # (optional) AI suggestions
FRONTEND_URL=http://localhost:5173   # CORS origin for local dev
NODE_ENV=development          # Set to production in Render
```
### Frontend (`frontend/.env` – optional)
```
VITE_API_URL=http://localhost:4000   # Override only if you need an absolute backend URL
```
> In production, keep `VITE_API_URL` empty – the Vercel rewrites handle routing.

---

## Contributing
1. Fork the repository
2. Create a feature branch (`git checkout -b feat/awesome-feature`)
3. Make your changes and ensure the app still builds (`npm run lint && npm run build`)
4. Open a Pull Request with a clear description of the changes

Please follow the existing code style (Prettier + ESLint) and write unit/integration tests where appropriate.

---

## License
[MIT License](LICENSE)

---

*Happy budgeting!*
