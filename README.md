# CampusBench

**Campus-Assisted Online Assessment (OA) & Placement Prep Platform**

CampusBench bridges campus Training & Placement (T&P) workflows with realistic company-style Online Assessments. Students practice and compete in timed multi-section OAs (MCQs + Coding), while coordinators manage placement drives, eligibility rules, live proctoring telemetry, and cohort readiness analytics.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Monaco Editor
- **Backend:** Node.js, Express 5, TypeScript, Prisma ORM, Zod, Socket.io
- **Database:** PostgreSQL
- **Testing & CI:** Vitest / Supertest, GitHub Actions

---

## Core Architecture & Features

1. **Role-Based Access Control (RBAC):** `STUDENT`, `COORDINATOR`, and `RECRUITER` roles with JWT access/refresh auth.
2. **Placement Drive & Eligibility Engine:** Automated filtering & atomic drive registration based on CGPA, branch, active backlogs, and graduation batch.
3. **Server-Authoritative Timed OA Runner:** Multi-section assessments (Aptitude/CS-Core MCQs + Coding) with Socket.io timer sync, periodic answer auto-save, and ACID submission transactions.
4. **Coding Test-Case Evaluator:** Built-in code editor evaluated against public sample and hidden test cases.
5. **Live Proctoring Telemetry & Analytics:** Real-time tab-switch/fullscreen audit events streamed to coordinators, plus post-test topic-wise readiness breakdowns and cohort percentiles.

---

## Roadmap

- [x] **Milestone 0:** Repository setup & architecture blueprint
- [x] **Milestone 1:** TypeScript monorepo (`client/` & `server/`), PostgreSQL + Prisma schema, Auth & RBAC
- [ ] **Milestone 2:** Placement Drives & Eligibility Engine
- [ ] **Milestone 3:** Multi-Section Assessment Builder & Question Bank
- [ ] **Milestone 4:** Live Timed OA Runner & Coding Evaluator
- [ ] **Milestone 5:** Live Proctoring Telemetry & Readiness Analytics Dashboard
- [ ] **Milestone 6:** Seed data, integration tests, CI pipeline & deployment docs
