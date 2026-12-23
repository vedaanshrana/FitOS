# FitOS — Personal Body-Recomposition & Fitness OS

> Open-source, full-stack body-recomposition, nutrition, auto-shifting workout split, and body-measurement tracker built with React, TypeScript, Express, and Supabase.

**Live Demo:** [FitOS Live Demo](https://fitos-two-ruby.vercel.app/) _(replace with your deployed Vercel URL)_  
**Demo Account:** `demo@fitos.app` — **no password required** (or click **Continue with Demo** on the sign-in screen).  
In Demo Mode, the exercise and food libraries are read-only from Supabase (with bundled fallbacks), and all logs, splits, goals, and measurements live in your browser's `sessionStorage` for the current session only. Signing out or closing the session resets the demo to a fresh start.

---

## 1. Product Requirements Document (PRD)

### 1.1 Product Vision & Problem Statement

Most fitness trackers separate calorie logging, workout programming, and body-composition analytics into disconnected apps, or lock basic micronutrient and progressive-overload tracking behind subscriptions. **FitOS** unifies daily nutrition, micronutrient targets, an auto-shifting gym split, muscle recovery visualization, and body-recomposition metrics into a single mobile-first PWA that anyone can self-host or explore immediately via Demo Mode.

### 1.2 Target Users

- **Individuals pursuing body recomposition** (fat loss + muscle retention/gain) who want macro + micronutrient visibility alongside progressive overload tracking.
- **Self-hosters & developers** who want a private, RLS-isolated Supabase fitness workspace they own and control.
- **Evaluators & open-source contributors** exploring the product via the passwordless `demo@fitos.app` sandbox.

### 1.3 Core Functional Requirements

| Module                              | Capabilities                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| :---------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Demo-Only Access**                | • Passwordless **Demo Mode** (`demo@fitos.app`) using ephemeral `sessionStorage` state; no user sign-in or password login.<br>• Zero writes to Supabase Database or Storage; closing the session or signing out resets all demo data.                                                                                                                                                                                                                                                                                                         |
| **Dashboard & Daily Check-In**      | • Time-of-day greeting, date switcher, and 84-day consistency heatmap.<br>• One-tap gym check-in (**Visited Gym**, **Missed — Auto-Shift**, or **Rest Day**).<br>• Daily calorie/macro rings, steps & sleep wellness inputs, and estimated active calories burnt.                                                                                                                                                                                                                                                                             |
| **Nutrition & Micronutrients**      | • Meal-slot logging (`breakfast`, `lunch`, `snack`, `dinner`, `hydration`, `meal`) with quantity scaling.<br>• Read-only **Master Food Databank** (3,380+ items across Indian & USDA food groups) plus session/user custom foods and quick-add staple templates.<br>• Tracks calories, protein, carbs, fats, fiber, water, omega-3, 5 vitamins (A, B-complex, C, D, K), and 5 minerals (iron, magnesium, zinc, calcium, potassium).<br>• Optional meal photo attachments.                                                                     |
| **Workouts & Auto-Shifting Splits** | • Rolling N-day workout splits (starter **4-Day Upper / Lower Split** included).<br>• Missed gym days automatically preserve the next scheduled workout instead of skipping muscle groups.<br>• Per-exercise set/rep/weight/RIR logging with personal bests and historical progression.<br>• Interactive **Muscle Recovery Highlighter** (`fatigued`, `recovering`, `next_to_train`, `ready`).<br>• Searchable **Exercise Library** with body-part, equipment, mechanics, and force filters plus animated GIFs and step-by-step instructions. |
| **Body Measurements & Goals**       | • BMR & TDEE calculation (auto activity factor from 7-day attendance or manual override) with calorie deficit targets.<br>• Weight, waist, hip, and neck logging with weekly average weight tracking and optional progress photos.                                                                                                                                                                                                                                                                                                            |
| **PWA & Offline Support**           | • Installable on Android/iOS/Desktop via `vite-plugin-pwa` with Workbox runtime caching.                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

### 1.4 Non-Functional & Security Requirements

- **Demo-Only Backend Lockdown:** `requireAuth` unconditionally rejects all user-data and mutation endpoints (`403 DEMO_ONLY_MODE`) so no personal Supabase user tables can ever be accessed or modified.
- **Read-Only Library Access Only:** Only `GET /api/exercises`, `GET /api/exercises/resolve`, `GET /api/nutrition/databank`, and `GET /api/nutrition/databank/:foodCode` query Supabase (read-only) or fall back to bundled JSON catalogs.
- **No Secret Leakage:** `SUPABASE_SERVICE_ROLE_KEY` is strictly backend-only, and `/api/health/client-config` returns empty credentials so no Supabase keys are exposed to the browser.

---

## 2. Tech Stack & Repository Structure

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, Recharts, `react-muscle-highlighter`, `vite-plugin-pwa`
- **Backend:** Node.js, Express, TypeScript, Zod, `@supabase/supabase-js`
- **Database & Storage:** Supabase (PostgreSQL + RLS + Auth + `gym-media` Storage bucket)
- **Deployment:** Unified Vercel monorepo via [`vercel.json`](./vercel.json)

```text
.
├── backend/
│   ├── api/                    # Vercel serverless entrypoint
│   ├── src/
│   │   ├── controllers/        # Express route handlers
│   │   ├── data/               # Bundled master_exercises.json & master_food_databank.json
│   │   ├── middleware/         # Auth & read-only library middleware
│   │   ├── routes/             # API router (/api/*)
│   │   ├── services/           # Business logic & Supabase clients
│   │   ├── types/              # Backend domain & API types
│   │   └── utils/              # Env, validation, seed & media upload scripts
│   └── supabase/
│       └── schema.sql          # Full PostgreSQL schema, RLS policies & bootstrap RPC
├── frontend/
│   ├── public/icons/           # PWA icons
│   ├── src/
│   │   ├── components/         # AuthGate, Layout, MuscleMap, modals, cards
│   │   ├── contexts/           # AuthContext (Supabase Auth + ephemeral Demo Mode)
│   │   ├── hooks/              # Theme, PWA install, health check, profiles
│   │   ├── pages/              # Dashboard, Nutrition, Workout, MeasurementsAndSettings
│   │   ├── services/           # api.ts, demoStore.ts, storageService.ts, supabaseClient.ts
│   │   └── types/              # Shared frontend types
│   └── vite.config.ts
├── package.json                # Root workspace scripts
└── vercel.json                 # Unified Vercel frontend + backend routing
```

---

## 3. Running Locally on Your Machine

### Prerequisites

- **Node.js 20+** and **npm**
- _(Optional)_ A free [Supabase](https://supabase.com/) project — required for persistent user accounts, or if you want the exercise/food libraries served from PostgreSQL. Without Supabase configured, **Demo Mode** still runs using the bundled exercise and food JSON catalogs.

### Step 1: Clone & Install Dependencies

```bash
git clone <your-repo-url>
cd "Personal Fitness App"

npm --prefix backend install
npm --prefix frontend install
```

### Step 2: Configure Environment Variables

Copy the example env files:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Edit `backend/.env`:

```env
PORT=4000
NODE_ENV=development
CORS_ORIGIN=http://localhost:5173,https://*.vercel.app

# Required for persistent Supabase Auth/DB & read-only Supabase library queries
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key

# Optional: comma-separated allowlist (leave empty to allow any Supabase user)
ALLOWED_USER_EMAILS=
```

Edit `frontend/.env`:

```env
VITE_API_BASE_URL=http://localhost:4000/api
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```

### Step 3: Set Up Supabase Database & Seed Libraries _(Recommended)_

1. Create a new project in [Supabase](https://supabase.com/).
2. Open **SQL Editor** in the Supabase dashboard, paste the contents of [`backend/supabase/schema.sql`](./backend/supabase/schema.sql), and execute it.
3. Run the idempotent seed script to populate the master food databank (`gym_food_databank`) and exercise library (`gym_exercises`):
   ```bash
   npm --prefix backend run seed
   ```
4. _(Optional)_ If you have exercise GIFs/images to host in the `gym-media` bucket, run:
   ```bash
   npm --prefix backend run upload-media
   ```

### Step 4: Start the Development Servers

Run the backend and frontend in two separate terminals:

```bash
# Terminal 1 — Backend API (http://localhost:4000)
npm run dev:backend

# Terminal 2 — Frontend Vite App (http://localhost:5173)
npm run dev:frontend
```

Open `http://localhost:5173` in your browser and click **Launch Demo** (`demo@fitos.app`, no password required) to explore immediately.

### Step 5: Typecheck & Production Build

```bash
npm run typecheck
npm run build:backend
npm run build:frontend
```

---

## 4. Deploying to Production (Vercel + Supabase)

This repository is pre-configured for zero-config unified deployment on **Vercel** via [`vercel.json`](./vercel.json), which routes `/api/*` to the Express serverless function (`backend/api/index.ts`) and all other routes to the Vite SPA (`frontend/dist`).

### Option A: Vercel Dashboard (GitHub Integration)

1. Push your fork/repository to GitHub.
2. In Vercel, click **Add New → Project** and import your GitHub repository (keep **Root Directory** as `./`).
3. Add the following **Environment Variables** in **Project Settings → Environment Variables**:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `CORS_ORIGIN` (e.g. `https://your-fitos-app.vercel.app,https://*.vercel.app`)
   - _(Optional)_ `ALLOWED_USER_EMAILS` — leave unset for open registration/self-hosted users, or set comma-separated emails to restrict private access.
     > **Note:** `VITE_API_BASE_URL` automatically defaults to `/api` in production builds, and `frontend` fetches `SUPABASE_URL` / `SUPABASE_ANON_KEY` from `/api/health/client-config` at runtime if `VITE_*` build-time variables are omitted. Never expose `SUPABASE_SERVICE_ROLE_KEY` as a `VITE_*` variable.
4. Click **Deploy**.

### Option B: Vercel CLI

```bash
npm install -g vercel
vercel login
vercel --prod
```

Configure the same environment variables (`vercel env add SUPABASE_URL`, etc.) and run `vercel --prod` again.

### Installing as a Mobile App (PWA)

1. Open your deployed `https://your-fitos-app.vercel.app` URL in **Chrome on Android** (or **Safari on iOS** → Share → **Add to Home Screen**).
2. Tap the in-app **Install App on Android** banner (or Chrome menu `⋮` → **Install app**).
3. Launch **FitOS** from your home screen in standalone fullscreen mode with Workbox offline caching.

---

## 5. Contributing

1. Fork the repository and create a feature branch (`git checkout -b feat/my-feature`).
2. Run `npm run typecheck` and both builds (`npm run build:backend && npm run build:frontend`) before opening a pull request.
3. Keep all secrets out of version control (`.env` files are gitignored).

---

## 6. License

This project is licensed under the [MIT License](./LICENSE).
