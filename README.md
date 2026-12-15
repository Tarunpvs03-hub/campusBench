# CampusBench

**Campus-Assisted Online Assessment (OA) & Placement Prep Platform**

CampusBench bridges campus Training & Placement (T&P) workflows with realistic company-style Online Assessments. Students practice and compete in timed multi-section OAs (MCQs + Coding), while coordinators manage placement drives, eligibility rules, live proctoring telemetry, and cohort readiness analytics.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Socket.io Client
- **Backend:** Node.js, Express 5, TypeScript, Prisma ORM, Zod, Socket.io
- **Database:** PostgreSQL
- **Testing & CI:** Vitest, Supertest, GitHub Actions

---

## Core Architecture & Features

1. **Role-Based Access Control (RBAC):** `STUDENT`, `COORDINATOR`, and `RECRUITER` roles with JWT access tokens + HTTP-only rotating refresh cookies and reuse revocation.
2. **Placement Drive & Eligibility Engine:** Automated CGPA, branch, active backlog, graduation batch, and deadline gating with one-click student registration and coordinator shortlisting.
3. **Multi-Section Assessment Builder & Question Bank:** Reusable MCQ and Coding question bank tagged by topic and difficulty; build multi-section assessments (`APTITUDE`, `CS_CORE`, `CODING`) with automatic mark totals and student-safe test-case sanitization.
4. **Server-Authoritative Timed OA Runner & Coding Evaluator:** Socket.io server-synced countdown timer, periodic answer auto-save, sandboxed JavaScript (`vm`) & Python (`python3 -I`) test-case evaluator (public sample run + hidden grading), and ACID submission transactions.
5. **Live Proctoring Telemetry & Readiness Analytics:** Real-time tab-switch, window-blur, fullscreen-exit, and paste audit streams over Socket.io, plus student topic mastery breakdowns and cohort leaderboards with percentiles.

---

## Quick Start

### 1. Environment Setup

```bash
cp server/.env.example server/.env
# Update DATABASE_URL and JWT secrets in server/.env
```

### 2. Install Dependencies & Initialize Database

```bash
npm --prefix server install
npm --prefix client install
npm --prefix server run db:generate
npm --prefix server run db:push
npm --prefix server run db:seed
```

### 3. Run Development Servers

```bash
# Run both Express + Socket.io API (http://localhost:5000) and Vite client (http://localhost:5173)
npm run dev

# Or run separately:
npm run dev:server
npm run dev:client
```

### Seeded Demo Accounts (Password: `Password123!`)

| Role | Email |
| :--- | :--- |
| `COORDINATOR` | `tpo@campus.edu` |
| `RECRUITER` | `recruiter@acme.io` |
| `STUDENT` | `tarun@campus.edu` |
| `STUDENT` | `riya@campus.edu` |

---

## Verification & Scripts

```bash
npm run test:server   # Run Vitest + Supertest API & evaluator suite
npm run typecheck     # TypeScript checks for both server and client
npm run build:server  # Compile server TypeScript to server/dist
npm run build:client  # Build production client bundle to client/dist
```

---

## Roadmap

- [x] **Milestone 0:** Repository setup & architecture blueprint
- [x] **Milestone 1:** TypeScript monorepo (`client/` & `server/`), PostgreSQL + Prisma schema, Auth & RBAC
- [x] **Milestone 2:** Placement Drives & Eligibility Engine
- [x] **Milestone 3:** Multi-Section Assessment Builder & Question Bank
- [x] **Milestone 4:** Live Timed OA Runner & Coding Evaluator
- [x] **Milestone 5:** Live Proctoring Telemetry & Readiness Analytics Dashboard
- [x] **Milestone 6:** Seed data, integration tests, CI pipeline & deployment docs
