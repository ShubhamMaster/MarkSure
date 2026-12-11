# MarkSure

### Management of Academic Results with Knowledge-based Scrutiny, Unified Revaluation & E-verification

*A Configurable, Tamper-Evident and Intelligent Result Lifecycle Management Framework for Universities*

> **"Every mark. Verified."**

> **Document type:** Complete project plan and system specification (final-year project + research-paper base)
> **Level:** University (multi-faculty, multi-college, CBCS / NEP-2020 credit framework)
> **Prepared:** November 2026
> **Version:** 1.0 — Final project plan (approved for design and development; no code written yet)

---

## Project Identity

| Item | Final value |
|---|---|
| **Project name** | **MarkSure** |
| **Full form (acronym)** | **M**anagement of **A**cademic **R**esults with **K**nowledge-based **S**crutiny, **U**nified **R**evaluation & **E**-verification |
| **One-line definition** | A university-level, rule-driven web platform that computes, verifies, publishes, revises and certifies examination results across the full result lifecycle, with tamper-evident integrity and predictive analytics |
| **Tagline** | *Every mark. Verified.* |
| **Research paper title** | *MarkSure: A Configurable, Tamper-Evident and Intelligent Result Lifecycle Management Framework for Universities with Integrated Post-Result Services* |
| **Short title (running head)** | MarkSure: Verifiable University Result Lifecycle Management |
| **Domain** | Educational Technology · Information Systems · Educational Data Mining · Digital Credential Verification |
| **Index terms (keywords)** | Result management system, rule engine, ordinance-as-configuration, revaluation workflow, hash-chained audit ledger, verifiable credentials, anomaly detection, early-warning system, explainable AI, CBCS, NEP 2020 |

### How the name maps to the research contributions

| Letter(s) | Meaning | Contribution it represents (see §4.2) |
|---|---|---|
| **M**anagement of **A**cademic **R**esults | End-to-end lifecycle management, from exam setup to certification | **C1** Unified result-lifecycle model; **C2** Ordinance-as-Configuration rule engine |
| **K**nowledge-based **S**crutiny | Statistical and ML scrutiny of marks before publication, and student risk prediction | **C5** Pre-publication anomaly detection; **C6** Explainable early-warning prediction |
| **U**nified **R**evaluation | One online workflow for scan copy, re-totalling, revaluation, question-level revaluation and challenge valuation | **C3** Post-result services state machine |
| **E**-verification | Signed, versioned, QR-verifiable marksheets and a hash-chained audit ledger | **C4** Tamper-evident result integrity |

### Usage conventions

- In the paper, write the name as **MarkSure** (not "MARKSURE"). Expand the acronym once, in the abstract or introduction.
- The student-facing portal is titled **"MarkSure — University Result Portal"**. The public verification page is titled **"MarkSure Verify"**.
- Code repository / folder name: `marksure`. Package and namespace prefix: `marksure-*`.

---

## Source Code — Setup, Run & Deploy

The full working system is in this folder: `server/` (Node.js + Express + PostgreSQL API) and `client/` (React, fully responsive web app). The sections after this one are the research/design plan; this section is the practical guide.

### Requirements

| Software | Version | Notes |
|---|---|---|
| Node.js | 20 or newer | Tested on Node 26 |
| PostgreSQL | 14 or newer | Tested on PostgreSQL 18. **Only the server needs to be running.** The `marksure` database is created automatically. |

### Quick start (first time)

1. Install dependencies (installs both server and client):
   ```bash
   npm install
   ```
2. Open `server/.env` and set **`DB_PASSWORD`** to your PostgreSQL password (the `postgres` user by default). All other settings have working defaults. `server/.env.example` documents every option.
3. Build. This **creates the database, applies the schema, fills in demo data, then builds the website**:
   ```bash
   npm run build
   ```
4. Start the server and open **http://localhost:5000**:
   ```bash
   npm start
   ```

For development with hot reload, run this and open http://localhost:5173:
```bash
npm run dev
```

### Automatic database setup (what happens on every build / start / deploy)

`npm run build`, `npm run db:setup` and `npm start` (when `AUTO_MIGRATE=true`) all run the same idempotent routine in [server/src/db/setup.js](server/src/db/setup.js):

| Step | Blank PostgreSQL | Database already exists |
|---|---|---|
| 1. Database | `CREATE DATABASE marksure` | Skipped |
| 2. Schema | Applies every file in [server/src/db/migrations](server/src/db/migrations) in order | Applies **only new** migration files; applied ones are recorded in `schema_migrations` and skipped |
| 3. Secrets | Generates a JWT secret (stored in DB) and an Ed25519 signing key (stored in `server/keys/`) | Reuses the existing ones |
| 4. Demo data | Inserts the demo university (60 students, 2 semesters, staff, courses), then processes and publishes Semester I through the real pipeline | Inserts **only missing rows**. Existing rows and your own changes are never overwritten. |

An advisory lock stops two servers from migrating at the same moment. If PostgreSQL is unreachable or the password is wrong, you get a clear message (for example *"Set DB_PASSWORD in server/.env"*).

**To change the database in a future version**, add a new file such as `server/src/db/migrations/003_add_parent_portal.sql` and use `IF NOT EXISTS` where possible. The next `npm run build` or deploy applies it once. Never edit a migration that has already been applied; the setup warns if you do.

### Demo accounts (created by the seed; change or disable before real use)

| Role | Username | Password |
|---|---|---|
| Student | `2025CSE003` (any `2025CSE001`–`2025CSE060`) | `Student@123` |
| Controller of Examinations | `coe` | `Coe@1234` |
| Faculty | `faculty1`, `faculty2`, `faculty3` | `Faculty@123` |
| Head of Department | `hod.cse` | `Hod@1234` |
| Examiner | `examiner1` … `examiner4` | `Examiner@123` |
| Administrator | `admin` | `Admin@123` |

The login page has quick-fill buttons for these accounts (remove the `DEMO` list in [client/src/pages/Login.jsx](client/src/pages/Login.jsx) for production). For a real deployment set `SEED_DEMO_DATA=false`.

### 5-minute demo walkthrough (for viva / presentation)

1. **Faculty** (`faculty3`) → Marks Entry → *HS201 · CIA* → type or paste marks → **Submit**.
2. **HoD** (`hod.cse`) → Marks Approval → approve HS201 CIA and CS201 CIA (they become **LOCKED**).
3. **Examiner** (`examiner1`) → Evaluation Queue → evaluate the 5 pending *MA201* answer books on screen. The total is computed automatically, and every page must be seen before submitting.
4. **CoE** (`coe`) → Exam Sessions → *May–Jun 2026* → **Process results** → Scrutiny tab: the system flags a **lenient examiner** (z-score) and an **internal/external gap** for 2025CSE007 → review each flag → **Approve** (a SHA-256 snapshot is recorded) → **Publish**.
5. **Student** (`2025CSE003`) → My Results → download the signed grade card (QR code) → Post-Result Services → apply for a *scan copy* (issued instantly) and a *question-level revaluation* → pay (simulated gateway).
6. **Examiner** assigned as revaluer (see CoE → Revaluation Desk) → blind revaluation → the decision engine applies the policy → the result is re-computed and **version 2** of the grade card is issued.
7. Open the old grade card's QR / document number on **/verify** → it shows **SUPERSEDED** and links to the new version. CoE → Audit Ledger → **Verify entire chain**.
8. CoE → Ordinance Policies → **Simulate** a policy change (for example a grace limit) on a session before activating it. CoE → Early Warning shows at-risk students with explanations.

### Tests

```bash
npm test
```
This runs 16 unit tests of the rule engine (grading, grace, SGPA/CGPA, ATKT, relative grading, revaluation decision table, refund rule, anomaly detectors, risk model, audit hashing). No database is needed.

To run the end-to-end API test (21 checks covering the full lifecycle as every role), start the server on a **fresh demo database** first, then:
```bash
node server/scripts/smoke-test.js http://localhost:5000
```

**Verified during development (Nov 2026, PostgreSQL 18, Node 26):**
- **Database setup:** blank database to fully seeded in about 4–5 s. A second run skips everything in about 1.1 s. Deleted seed rows are refilled, and a new migration is applied alone.
- **Tests:** 16/16 unit tests and 21/21 end-to-end checks pass.
- **Processing speed:** 60 students processed in 46 ms.
- **Tamper tests:**
  - A grade edited directly in SQL makes that grade card verify as **TAMPERED**.
  - `UPDATE` on `audit_ledger` is blocked by a trigger.
  - A superuser edit with the trigger disabled is pinpointed by chain verification.

### Deploying (college server or cloud VM)

1. Install Node.js and PostgreSQL on the server, then copy this folder (without `node_modules`).
2. Create `server/.env` with the real `DB_*` values, set `NODE_ENV=production`, set `PUBLIC_BASE_URL=https://your-domain` (printed in QR codes) and set `SEED_DEMO_DATA=false`.
3. Run these commands. Every later deploy uses the same commands; only new migrations are applied.
   ```bash
   npm ci
   ```
   ```bash
   npm run build
   ```
   ```bash
   npm start
   ```
4. Put Nginx (TLS) in front of port 5000 and keep the process alive with PM2 or a Windows service.
5. **Back up `server/keys/`** together with the database. It holds the private key that signs grade cards. Keep it out of git; it is already in `.gitignore`.

### What is implemented (vs. the plan below)

| Module (§8) | Status in code |
|---|---|
| M1 Identity & access | Login with lockout, JWT, RBAC + ABAC (faculty only own courses, examiner only own scripts), password change |
| M2 Academic masters | Departments, programmes, schemes, courses with components and question papers, students, university settings |
| M3 Exam sessions | Create a session with auto-enrolment and coded answer scripts, plus service windows |
| M4 Internal marks | Grid entry, paste from Excel, validation, Draft → Submitted → Locked workflow, CoE unlock with reason |
| M5 Evaluation | Masked dummy numbers, examiner allocation, OSM with auto-total and the "every page seen" rule, progress dashboard |
| M6 Rule engine | Policy JSON (versioned), absolute and relative grading, minimum-grace algorithm, SGPA/CGPA, ATKT, class award, what-if simulator |
| M7 Verification & publication | Consistency checks (blockers), anomaly detection (warnings), human review, approval with snapshot hash, publish |
| M8 Student portal | Dashboard, results (mobile cards), trends, class comparison, backlogs, early-warning alerts |
| M9 Post-result services | Scan copy, re-totalling (auto), revaluation, **question-level revaluation**, blind revaluers, third examiner / senior referral, refunds, SLA, timeline, cascading CGPA recompute, versioned re-issue |
| M11–M12 Documents & verification | Ed25519-signed PDF grade cards with QR, public verify page (VALID / SUPERSEDED / TAMPERED), verification log visible to the student |
| M13 Payments | Simulated gateway (test mode) with receipts and refunds |
| M14 Notifications | In-app notifications and notices (email/SMS adapters are future work) |
| M15–M16 Analytics & intelligence | Pass %, grade distribution, internal–external correlation, examiner z-scores, trends, explainable at-risk model (logistic regression, exact SHAP-style contributions) |
| M17 Grievances | Tickets with responses |
| M18 Audit & security | Hash-chained append-only ledger with DB trigger and chain verifier, Helmet/CSP, rate limits, parameterised SQL |

**Implementation choices that differ from §15:**
- **Backend framework:** Express with versioned SQL migrations instead of NestJS + Prisma. This is simpler to run and gives exact control over the "create / skip / refill" database behaviour.
- **ML service:** the early-warning model runs inside the Node server instead of a separate Python service, so there is one runtime to install.
- **Not yet built:** real payment gateway, SMS/email delivery, scanner hardware, live DigiLocker/NAD API, multilingual UI. They are behind clear extension points and listed in §23.

### Source layout

```
├── package.json            root scripts: build / start / dev / test (npm workspaces)
├── server/
│   ├── .env.example        all settings documented
│   ├── src/
│   │   ├── server.js       Express app (serves API + built React app)
│   │   ├── config.js
│   │   ├── db/             setup.js (auto create/migrate/seed), migrations/*.sql, seed.js, pool.js
│   │   ├── engine/         rules.js (grading, grace, SGPA, revaluation), anomaly.js, risk.js, defaultPolicy.js
│   │   ├── services/       results.js (process/approve/publish), postResult.js (revaluation workflow),
│   │   │                   documents.js (signing, PDFs, verification), policy.js, risk.js
│   │   ├── routes/         auth, admin, marks, evaluation, results, student, staffServices, verify, policies, analytics, misc
│   │   └── lib/            audit.js (hash chain), crypto.js (Ed25519, hashing), auth.js, http.js, notify.js
│   ├── test/               rules.test.js (unit tests)
│   └── scripts/            smoke-test.js (end-to-end API test)
└── client/
    └── src/
        ├── App.jsx, api.js, auth.jsx
        ├── components/     Layout (responsive sidebar/drawer), ui.jsx (design system)
        └── pages/          Login, Verify, Profile, Grievances, RequestDetail,
                            student/*, staff/* (CoE/HoD/Faculty/Admin), examiner/* (OSM)
```

---

## Table of Contents

- [Project Identity](#project-identity)
- [Source Code — Setup, Run & Deploy](#source-code--setup-run--deploy)

1. [Abstract](#1-abstract)
2. [Problem Statement & Motivation](#2-problem-statement--motivation)
3. [Market & Literature Survey — What Existing Systems Do](#3-market--literature-survey--what-existing-systems-do)
4. [Research Gap & Novel Contributions](#4-research-gap--novel-contributions)
5. [Objectives & Scope](#5-objectives--scope)
6. [Stakeholders, Roles & Permission Matrix](#6-stakeholders-roles--permission-matrix)
7. [System Architecture](#7-system-architecture)
8. [Module-wise Feature Specification (20 modules, 116 features, ≈290 sub-features)](#8-module-wise-feature-specification)
9. [End-to-End Workflows & State Machines](#9-end-to-end-workflows--state-machines)
10. [Core Algorithms & Business Logic](#10-core-algorithms--business-logic)
11. [Database Design](#11-database-design)
12. [API Design](#12-api-design)
13. [Non-Functional Requirements](#13-non-functional-requirements)
14. [Screens / UI Inventory per Role](#14-screens--ui-inventory-per-role)
15. [Technology Stack & Justification](#15-technology-stack--justification)
16. [Project Folder Structure](#16-project-folder-structure)
17. [Development Plan, Timeline & Team Split](#17-development-plan-timeline--team-split)
18. [Testing Strategy](#18-testing-strategy)
19. [Deployment Plan](#19-deployment-plan)
20. [Evaluation Plan & Metrics (for the Research Paper)](#20-evaluation-plan--metrics-for-the-research-paper)
21. [Research Paper Blueprint](#21-research-paper-blueprint)
22. [Risks & Mitigation](#22-risks--mitigation)
23. [Future Scope](#23-future-scope)
24. [References & Sources Surveyed](#24-references--sources-surveyed)
25. [Glossary](#25-glossary)

---

## 1. Abstract

Indian universities process results for lakhs of students every semester across hundreds of programmes, each with its own ordinances for passing, grace marks, condonation, grading and revaluation. Most institutions still run this as a chain of disconnected tools: spreadsheets for internal marks, a separate vendor for on-screen marking, a result-processing script, a static "enter your seat number" result page, and a paper or semi-online process for photocopy and revaluation. The published academic literature on "Student Result Management Systems" largely stops at CRUD + CGPA calculation + a login page.

**MarkSure** (*Management of Academic Results with Knowledge-based Scrutiny, Unified Revaluation & E-verification*) is a single platform that covers the **entire result lifecycle** — exam setup → internal and external marks capture → evaluation and moderation → rule-based result processing → verification and anomaly detection → staged publication → **post-result services** (scan copy of answer book, re-totalling, revaluation, challenge valuation, grievance) → re-issue of versioned, digitally signed and QR-verifiable marksheets → push to DigiLocker / NAD-ABC → analytics and early-warning prediction.

Its four research contributions are:

1. **Ordinance-as-Configuration Rule Engine** — passing rules, grace, condonation, grading (absolute/relative), ATKT and revaluation policies are data, not code, so one system serves many programmes and universities.
2. **Post-Result Services State Machine** — a formally defined, auditable, SLA-tracked workflow for photocopy → revaluation → result revision, including **question-level revaluation requests**.
3. **Tamper-Evident Result Integrity** — every mark change is written to a SHA-256 hash-chained audit ledger; every marksheet is versioned, digitally signed and verifiable by QR, and older versions are shown as *superseded* after revaluation.
4. **Pre-Publication Statistical Anomaly Detection + Explainable At-Risk Prediction** — catches data-entry and examiner-leniency errors *before* results go out (reducing revaluation load), and flags at-risk students from internal marks and attendance with explanations.

---

## 2. Problem Statement & Motivation

### 2.1 Problems observed in current university result systems

| # | Problem | Effect |
|---|---------|--------|
| P1 | Internal marks, practical marks and external marks live in different files/systems | Mismatches, missing marks, "Result Reserved" (RR) cases |
| P2 | Passing/grace/condonation rules are hard-coded or applied manually in Excel | Errors, inconsistent application, impossible to audit |
| P3 | Totalling errors in manual evaluation | A large share of re-totalling and revaluation requests are pure addition errors |
| P4 | No pre-publication sanity checks | Wrong results go live; public embarrassment; mass revaluation |
| P5 | Result-day traffic crashes the portal | Students cannot see results for hours |
| P6 | Photocopy / revaluation done on paper or a separate portal | No tracking, long delays (30–45+ days), no transparency, students miss next-semester deadlines |
| P7 | After revaluation the old marksheet stays valid | Two conflicting marksheets in circulation; fraud risk |
| P8 | Marksheet verification by employers/universities is manual (letters, emails) | Weeks of delay; fake marksheets go undetected |
| P9 | No analytics for faculty/HoD/IQAC | NAAC/NIRF/OBE reports compiled by hand |
| P10 | At-risk students are identified only after they fail | No timely intervention |
| P11 | Mark changes are not auditable | Insider manipulation cannot be detected or proved |
| P12 | Students are not notified at each stage | Repeated visits to the exam section, queues, phone calls |

### 2.2 Problem statement (one paragraph, for the paper)

> *To design and implement a configurable, secure and intelligent web-based result management system for a multi-programme university that automates the full examination-result lifecycle — from marks capture through rule-based result computation, verified publication and post-result services (photocopy, re-totalling and revaluation) — while guaranteeing tamper-evident integrity of every mark change, enabling instant third-party verification of marksheets, and providing predictive analytics for early academic intervention.*

---

## 3. Market & Literature Survey — What Existing Systems Do

### 3.1 Systems and portals studied

| # | System / Portal | Type | Key features observed |
|---|-----------------|------|-----------------------|
| 1 | **Delhi University Exam Portal** | Public university | Online application for revaluation / rechecking, photocopy of evaluated answer scripts, notifications, published revaluation results |
| 2 | **SPPU (Pune) Photocopy & Revaluation System** | State university | Online application for **scan copy** and **revaluation-after-scan-copy** under the same login, online fees only; Ordinance 134 A&B: revalued marks accepted only if change ≥ 10% of max marks; fee not refunded once processed |
| 3 | **NMIMS (SAP student portal)** | Deemed university | Revaluation allowed only after photocopy; photocopy window 2 days, revaluation window 3 days after result |
| 4 | **IGNOU Online Re-evaluation** | Open university | Scanned answer script by email (or photocopy by post); script under re-evaluation cannot also be copied |
| 5 | **Karnataka UUCMS (e.g., Tumkur Univ.)** | State unified system | Choose Revaluation / Re-totalling / Photocopy; 15-day application window; revaluation result in ~30–45 days |
| 6 | **Tamil Nadu DGE** | Board | Online retotalling / revaluation / photocopy; **hosted scan copies online instead of physical photocopies** |
| 7 | **MDU Rohtak** | State university | Online revaluation & rechecking; answer copies via RTI |
| 8 | **DAVV Indore (Ordinance 5)** | State university | 2 revaluers; **third examiner if variation > 10%**; average of the two closest marks; outside senior examiner if increase > 20% |
| 9 | **Kerala HSE / KTU** | Board / Tech univ. | Two independent revaluers; third valuation if they differ ≥ 10%; marks change if ≥ 5%; **fee refund if change ≥ 10–15%** |
| 10 | **MasterSoft / IITMS UES & UAIMS** | Commercial ERP | Configurable grace & condonation rules tied to ordinances, masking/unmasking (coding/decoding) of answer books, QP setting & moderation, absolute/relative grading, SGPA/CGPA, transcript verification, convocation |
| 11 | **Databus CampusAlly EMS** | Commercial ERP | OSM with auto-totalling, batch grace/moderation, CBCS & NEP SGPA/CGPA, score normalisation across paper sets |
| 12 | **Eklavvya OSM + Photocopy Portal** | Commercial SaaS | Masking, high-speed scanning, remote examiner marking, auto-moderation; self-service photocopy portal with live status timeline and per-subject answer-sheet PDF download |
| 13 | **OpenEduCat** | Open-source ERP | Moderation workflow via HoD/exam committee; **anomaly flags** (unusual fail rates, deviation from student history); grace with documented justification; keeps original + revised marks |
| 14 | **CyberVidya** | Commercial ERP | On-screen grade moderation |
| 15 | **Ellucian Banner (Banner Workflow)** | International SIS | Grade-change requests routed Instructor → Chair → Dean → Registrar, approve/deny with mandatory reason, worklists, email to student on completion |
| 16 | **Oracle PeopleSoft Campus Solutions (AWE)** | International SIS | Rule-based grade-change routing; some changes auto-approved (e.g., Incomplete within a year); requester and student notified; workflow position visible |
| 17 | **NAD / DigiLocker / ABC (APAAR)** | Government infrastructure | Only issuing institutions upload awards; results must be mapped to student's ABC/APAAR ID; students view via DigiLocker; QR verification at verify.digilocker.gov.in |
| 18 | **UGC CBCS / Credit Framework** | Regulation | 10-point grade scale (O=10, A+=9, A=8, B+=7, B=6, C=5, P=4, F/Ab=0); credit-weighted SGPA and CGPA; absolute or relative grading per ordinance |

### 3.2 Academic literature reviewed (Student Result Management Systems)

| Paper (year) | Stack | What it does | What it lacks |
|---|---|---|---|
| *Student Result Management System*, IJSREM (2025) | Web | RBAC, automated grading, historical analysis | No post-result services, no rule engine |
| Hemachandiran et al., IJSREM (2026) | MERN | Excel bulk upload, CGPA computation, JWT | No revaluation, no verification, no integrity |
| Arpita Singh, IJRASET (2026) | Java + HTML | Claims ~75% reduction in auditing time | Single-institution, fixed rules |
| Thompson et al., IJIRD (2026) | Next.js, Azure, MongoDB | Cloud, real-time notifications (Novu), Zod validation | No ordinance engine, no revaluation |
| Anusha et al., IJARSCT (2025); Mohan, IJSREM (2025) | Django | Profile/Course/Result/Report modules | Basic CRUD |
| Sowjanya, IJRASET (2026) | Spring Boot + React | GPA/CGPA, PDF transcripts, dashboards | No post-result workflow |
| Sharmin et al. (2019) | API/MVC | API-based course + result system (Bangladesh) | No evaluation/moderation |
| Thakur et al., IJSREM (2025) | Cloud SaaS, microservices | Load balancing, analytics | No revaluation, no integrity |
| Okebule et al. (2023) | Django + SQLite | Carry-over course handling, credit load checks | Small scale |
| Yağcı, *Smart Learning Environments* (2022) | ML | Predicts final grades from midterm grades (70–75% acc.) | Not integrated into an RMS |
| Jang et al., *Educ. & Inf. Tech.* (2022) | ML + XAI | Early at-risk prediction with explanations | Standalone research |
| Adnan et al., *IEEE Access* (2021) | ML/DL | At-risk prediction at different % of course length | LMS data only |
| Zhou (2026) | Ensemble | Early-warning system at weeks 4/8/12 (AUROC 0.891) | Standalone research |

### 3.3 Consolidated feature matrix (✔ = present, ✖ = absent, ◐ = partial)

| Feature | Typical student project | University portals | Commercial ERP | Banner/PeopleSoft | **MarkSure** |
|---|:-:|:-:|:-:|:-:|:-:|
| Role-based login | ✔ | ✔ | ✔ | ✔ | ✔ |
| CBCS SGPA/CGPA | ✔ | ✔ | ✔ | ◐ | ✔ |
| Configurable ordinance rule engine | ✖ | ✖ | ◐ | ◐ | ✔ |
| Grace / condonation rules | ✖ | ◐ | ✔ | ✖ | ✔ |
| Relative grading | ✖ | ◐ | ✔ | ✖ | ✔ |
| Internal + external marks integration | ◐ | ◐ | ✔ | ✔ | ✔ |
| Answer-book masking / coding | ✖ | ✔ | ✔ | ✖ | ✔ |
| Double valuation + moderation | ✖ | ◐ | ✔ | ✖ | ✔ |
| Pre-publication anomaly detection | ✖ | ✖ | ◐ | ✖ | ✔ (statistical) |
| Staged/scheduled publication | ✖ | ◐ | ◐ | ✔ | ✔ |
| Online scan copy of answer book | ✖ | ✔ | ✔ | ✖ | ✔ |
| Re-totalling / revaluation online | ✖ | ✔ | ✔ | ✖ | ✔ |
| Question-level revaluation request | ✖ | ✖ | ✖ | ✖ | ✔ (novel) |
| Revaluation policy engine (thresholds, 3rd examiner, refund) | ✖ | manual | ◐ | ✖ | ✔ |
| Live status timeline + SLA tracking | ✖ | ✖ | ✔ | ✔ | ✔ |
| Versioned marksheets (supersede on revaluation) | ✖ | ✖ | ✖ | ✖ | ✔ (novel) |
| Digitally signed QR marksheet | ✖ | ◐ | ◐ | ✖ | ✔ |
| Third-party verification portal | ✖ | ◐ | ◐ | ✖ | ✔ |
| Hash-chained tamper-evident audit | ✖ | ✖ | ✖ | ✖ | ✔ (novel) |
| DigiLocker / NAD-ABC export | ✖ | ◐ | ◐ | ✖ | ✔ |
| At-risk prediction with explanations | ✖ | ✖ | ✖ | ✖ | ✔ |
| Examiner leniency/strictness analytics | ✖ | ✖ | ◐ | ✖ | ✔ |
| CO-PO attainment (OBE) reports | ✖ | ✖ | ✔ | ✖ | ✔ |
| Result-day high-load design | ✖ | ✖ | ◐ | ✔ | ✔ |
| Parent portal | ✖ | ✖ | ✔ | ✖ | ✔ |
| Multilingual (English/Hindi/Marathi) | ✖ | ◐ | ◐ | ✖ | ✔ |

---

## 4. Research Gap & Novel Contributions

### 4.1 Gaps identified

- **G1 — Lifecycle fragmentation:** Literature treats "result management" as *storing and displaying marks*. Post-result services — the part students care about most after publication — are absent from published SRMS designs.
- **G2 — Hard-coded academic rules:** Every published system hard-codes one grading scheme. Real universities run dozens of schemes (old/new syllabus, CBCS, NEP, autonomous colleges), with grace, condonation and revaluation thresholds that differ per ordinance.
- **G3 — No integrity model:** None of the surveyed SRMS papers address *who changed which mark, when, and whether the history has been tampered with*.
- **G4 — Reactive error handling:** Errors are discovered by students after publication (through revaluation). Systems do not detect anomalies before release.
- **G5 — Verification bottleneck:** Marksheets are verified manually by third parties.
- **G6 — Prediction research is disconnected:** Student-performance-prediction papers rarely live inside the operational result system that holds the data.

### 4.2 Contributions (claim these in the paper)

| ID | Contribution | Addresses |
|----|--------------|-----------|
| C1 | **Unified result-lifecycle model** with 9 phases and formally defined state machines | G1 |
| C2 | **Ordinance-as-Configuration rule engine** (JSON-based DSL) for passing, grace, condonation, grading and revaluation policies | G2 |
| C3 | **Post-result services workflow** with question-level revaluation, multi-examiner decision rule, automatic refunds and SLA monitoring | G1 |
| C4 | **Hash-chained audit ledger + versioned, signed, QR-verifiable marksheets** | G3, G5 |
| C5 | **Pre-publication anomaly detection** (examiner z-scores, distribution shift, internal–external gap, blank/outlier entries) | G4 |
| C6 | **Integrated explainable early-warning model** using internal assessment and attendance | G6 |

### 4.3 Hypotheses to test (for the evaluation section)

- **H1:** Rule-engine-based processing reduces result-processing time by ≥ 70% vs. spreadsheet processing, with zero computation errors on a benchmark dataset.
- **H2:** Pre-publication anomaly detection catches ≥ 90% of injected data-entry errors.
- **H3:** Online post-result workflow reduces median revaluation turnaround from ~30–45 days to ≤ 10 working days (simulated).
- **H4:** The portal serves ≥ 5,000 concurrent result requests with p95 latency < 500 ms on modest hardware.
- **H5:** The early-warning model identifies at-risk students by mid-semester with F1 ≥ 0.75.
- **H6:** System Usability Scale (SUS) score ≥ 75 among students and staff.

---

## 5. Objectives & Scope

### 5.1 Objectives

1. Automate result computation for CBCS/NEP programmes with configurable rules.
2. Provide a secure, high-availability result publication portal.
3. Digitise photocopy, re-totalling, revaluation and grievance processes end to end.
4. Make every marksheet verifiable instantly and every mark change auditable.
5. Provide analytics for students, faculty, HoDs, IQAC and the Controller of Examinations (CoE).
6. Predict at-risk students early and support intervention.

### 5.2 In scope

- University → Faculty → College → Department → Programme → Scheme → Semester → Course hierarchy
- Regular, ATKT/backlog, supplementary, improvement and re-examination exams
- Theory, practical, oral, project, internship, seminar and audit course types
- Internal (CIA) + external (ESE) marks; OSM-ready evaluation module (simulated scanning for the project)
- Result processing, publication, post-result services, certificates, verification, analytics, notifications, payments (sandbox)

### 5.3 Out of scope (for the final-year build — listed as future work)

- Online proctored exam delivery
- Physical high-speed scanning hardware integration (simulated with PDF upload)
- Production DigiLocker/NAD API (needs institutional registration — build an exporter in the official bulk-upload format and a mock API)
- Real payment settlement (use Razorpay/Paytm **test mode**)

---

## 6. Stakeholders, Roles & Permission Matrix

### 6.1 Roles

| Role | Description |
|------|-------------|
| **Super Admin** | Technical owner; manages tenants, system configuration, backups |
| **Controller of Examinations (CoE)** | Final authority for exam schedule, result approval, publication, revaluation decisions |
| **Deputy/Assistant Registrar (Exams)** | Day-to-day operations, form approval, hall tickets |
| **Exam Section Operator** | Data entry, verification, document printing |
| **Dean / Principal** | Approves college-level results, views analytics |
| **HoD** | Approves department marks, moderation, department analytics |
| **Faculty (Course Teacher)** | Enters internal marks, attendance, CO mapping |
| **Examiner / Evaluator** | Evaluates masked answer scripts (OSM) |
| **Moderator / Chief Examiner** | Reviews samples, applies moderation |
| **Revaluer** | Independent examiner for revaluation (cannot be original examiner) |
| **Grievance Committee Member** | Handles escalated grievances |
| **Accounts Officer** | Fees, refunds, reconciliation |
| **IQAC / NAAC Coordinator** | OBE, accreditation reports |
| **Student** | Views results, applies for services, downloads documents |
| **Parent / Guardian** | Read-only view of ward's results (with student consent) |
| **Verifier (Employer / Other University)** | Verifies marksheets via QR / verification ID |
| **Auditor** | Read-only access to audit ledger and reports |

### 6.2 Permission matrix (C = create, R = read, U = update, A = approve, P = publish, — = none)

| Resource | SuperAdmin | CoE | ExamOp | Dean/Principal | HoD | Faculty | Examiner | Revaluer | Student | Parent | Verifier | Auditor |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Academic structure | CRU | CRUA | R | R | R | R | — | — | — | — | — | R |
| Rule/ordinance config | R | CRUA | R | R | R | — | — | — | — | — | — | R |
| Internal marks | R | RA | R | RA | RA | CRU (own courses, until lock) | — | — | R (own) | R (ward) | — | R |
| External marks (OSM) | — | RA | R | — | — | — | CRU (assigned scripts) | — | — | — | — | R |
| Result processing | — | CRUA | CR | R | R | — | — | — | — | — | — | R |
| Result publication | — | P | — | — | — | — | — | — | — | — | — | R |
| Own result | — | — | — | — | — | — | — | — | R | R | — | — |
| Post-result request | — | RA | RU | R | R | — | — | CRU (assigned) | C R | R | — | R |
| Certificates | — | CRUA | CR | R | — | — | — | — | R (own) | R | R (verify only) | R |
| Audit ledger | R | R | — | — | — | — | — | — | — | — | — | R |
| Analytics | R | R | R | R (college) | R (dept) | R (own courses) | — | — | R (own) | R (ward) | — | R |

**Access model:** RBAC (role) + ABAC (attribute) — e.g., a faculty user can edit only courses where `course_offering.faculty_id = user.id AND marks_lock = false`. An examiner never sees student identity (masked script IDs).

---

## 7. System Architecture

### 7.1 High-level architecture

```mermaid
flowchart TB
    subgraph Clients
        S[Student / Parent Web + PWA]
        F[Faculty / Examiner Portal]
        A[CoE / Admin Console]
        V[Public Verification Page]
    end

    CDN[CDN + WAF + Rate Limiter]
    GW[API Gateway / Reverse Proxy - Nginx]

    subgraph Core["Application Services (NestJS, modular monolith)"]
        AUTH[Auth & IAM]
        ACAD[Academic Structure]
        EXAM[Exam Setup & Registration]
        MARKS[Marks Capture & OSM]
        RULE[Rule Engine]
        PROC[Result Processing]
        PUB[Publication]
        PRS[Post-Result Services]
        DOC[Documents & Certificates]
        PAY[Payments]
        NOTI[Notifications]
        AUD[Audit Ledger]
        RPT[Reports & Analytics]
    end

    subgraph Intelligence["Analytics Service (Python FastAPI)"]
        ANOM[Anomaly Detection]
        PRED[At-Risk Prediction + SHAP]
        EXAMR[Examiner Behaviour Analytics]
    end

    subgraph Data
        PG[(PostgreSQL - primary + read replica)]
        RD[(Redis - cache, sessions, rate limit)]
        MQ[[BullMQ job queues]]
        OBJ[(MinIO / S3 - answer scripts, PDFs)]
        WH[(Analytics schema)]
    end

    subgraph External
        PGW[Payment Gateway - test mode]
        SMS[SMS / Email / WhatsApp]
        NAD[DigiLocker / NAD-ABC exporter]
        SSO[University SSO - optional]
    end

    S & F & A & V --> CDN --> GW --> Core
    Core --> PG & RD & MQ & OBJ
    MQ --> DOC & NOTI & PROC
    Core <--> Intelligence
    Intelligence --> WH
    PAY <--> PGW
    NOTI --> SMS
    DOC --> NAD
    AUTH <--> SSO
```

### 7.2 Architectural decisions

| Decision | Choice | Reason |
|---|---|---|
| Overall style | **Modular monolith** + one Python analytics microservice | Simple for a student team to build and deploy; module boundaries allow splitting later |
| Communication | REST (OpenAPI) + background job queue + domain events | Heavy work (result processing, PDF generation, notifications) runs in the background |
| Database | PostgreSQL (relational, ACID, JSONB for rule configs) | Academic data is highly relational; transactions are essential for marks |
| Caching | Redis | Result-day reads, session store, OTP, rate limits |
| Files | S3-compatible object storage (MinIO locally) | Answer-script scans and generated PDFs |
| Result-day strategy | Pre-compute + pre-render result JSON per student into Redis/CDN at publish time | Reads never hit heavy SQL on result day |
| Integrity | Append-only hash-chained `audit_ledger` table + digital signatures | Tamper evidence without the cost and complexity of a full blockchain |
| Multi-tenancy (optional) | `university_id` on all tables + PostgreSQL row-level security | Same deployment can serve affiliated/autonomous colleges |

### 7.3 Layered view (inside each module)

```
Controller (REST)  ->  DTO validation (class-validator / Zod)
      |
Service (business logic)  ->  Rule Engine / Domain policies
      |
Repository (Prisma ORM)  ->  PostgreSQL
      |
Domain Events  ->  Audit Ledger, Notifications, Analytics
```

---

## 8. Module-wise Feature Specification

> Notation: **M** = module, **F** = feature, bullets = sub-features.
> Priority: **[P1]** must-have for the final demo, **[P2]** should-have, **[P3]** good-to-have / research extension.

---

### M1. Identity, Authentication & Access Control

**F1.1 Login & authentication [P1]**
- Login by PRN / Enrollment No. + password (students), email / employee ID (staff)
- OTP login (mobile/email) as an alternative for students
- Mandatory **MFA (TOTP / email OTP)** for CoE, examiners and admins
- Optional university SSO (SAML / OIDC, e.g., Google Workspace / Microsoft 365)
- Server-side bot protection: rate limiting + progressive delay after failed attempts
- "Remember this device" with trusted-devices list

**F1.2 Account lifecycle [P1]**
- Bulk student account creation from admission data (CSV/Excel import)
- First-login forced password change; password policy (length, breached-password check)
- Forgot password via OTP; account lock after N failures; admin unlock
- Deactivation on graduation → alumni read-only mode (documents still accessible)

**F1.3 Authorization [P1]**
- RBAC roles (Section 6) + ABAC scopes (college, department, course, assigned scripts)
- Time-boxed permissions (examiner access valid only during the evaluation window)
- Delegation (CoE can delegate approval authority for a date range, logged)
- Separation of duties: original examiner ≠ revaluer ≠ moderator for the same script

**F1.4 Session security [P1]**
- JWT access token (15 min) + rotating refresh token (HttpOnly, Secure, SameSite cookie)
- Concurrent-session limit for privileged roles; "log out all devices"
- Login history page (IP, device, time) visible to the user

**F1.5 Consent & privacy [P2]**
- Student consent toggle for parent access
- Student can see who verified their marksheet
- Privacy notice aligned with India's Digital Personal Data Protection (DPDP) Act, 2023

---

### M2. Academic Structure & Master Data

**F2.1 Organisation hierarchy [P1]**
- University → Faculty/School → College/Institute → Department
- Autonomous vs. affiliated college flag (autonomous colleges may process their own results)

**F2.2 Programme & scheme management [P1]**
- Programme (B.Tech CSE, MBA, B.Sc., …) with duration, number of semesters, total credits
- **Scheme / pattern versioning** (e.g., 2019 pattern, 2024 NEP pattern) — each student is tied to the scheme of their admission year
- NEP multiple entry/exit (certificate after Year 1, diploma after Year 2, degree, honours / honours-with-research)
- Major / minor / specialisation / honours track definitions

**F2.3 Course catalogue [P1]**
- Course code, title, credits (L-T-P), course type: Theory / Practical / Oral / Project / Internship / Seminar / Audit / MOOC (SWAYAM-NPTEL credit transfer)
- Category: Core, Elective, Open Elective, AEC, SEC, VAC, IKS, etc.
- **Assessment components per course** (e.g., CIA-1 15, CIA-2 15, Assignment 10, ESE 60; Practical 25 + Oral 25) with a minimum per component and overall
- Course Outcomes (COs) and CO–PO/PSO mapping matrix (for OBE)
- Equivalence mapping between old- and new-scheme courses (for backlog students)

**F2.4 Student master [P1]**
- Personal details, photo, signature, category, PwD status (extra time / scribe), ABC/APAAR ID
- Admission year, scheme, programme, division/batch, roll no., PRN, enrollment no.
- Status: Active / Year Down / Detained / Dropped / Exited / Passed Out
- Lateral entry, branch change and re-admission history

**F2.5 Academic calendar [P1]**
- Term dates, exam windows, target result dates, post-result service windows
- Holidays (used to calculate SLAs in working days)

**F2.6 Grade-scale masters [P1]**
- Multiple grade scales (UGC 10-point; legacy 7-point; percentage-based) assignable per scheme
- Grade letter, grade point, marks range (absolute) or statistical bands (relative)
- Special grades: Ab (Absent), F, I (Incomplete), W (Withdrawn), X (Detained), PP/NP (audit pass / not pass), RR / RLE (Result Reserved / Result Late Entry)

---

### M3. Examination Setup, Registration & Eligibility

**F3.1 Exam session setup [P1]**
- Exam session (e.g., "Nov–Dec 2026, Regular + Backlog")
- Courses included, exam types (regular / backlog / supplementary / improvement)
- Fee rules per form type, late-fee slabs

**F3.2 Online exam form [P1]**
- Auto-populated course list (current semester + pending backlogs)
- Elective-choice and credit-load validation (min/max)
- Fee calculation and online payment
- Approval chain: Student → College/Department → Exam Section
- Form-correction window with change log

**F3.3 Eligibility engine [P1]**
- Attendance threshold (e.g., ≥ 75%) with medical condonation (configurable)
- Term-work / internal-assessment completion
- Fee-dues clearance; disciplinary hold
- Carry-forward rule (e.g., cannot enter Year 3 with more than N backlogs from Year 1)
- Output: Eligible / Not Eligible (with reason) / Provisionally Eligible

**F3.4 Hall ticket (admit card) [P1]**
- PDF with photo, signature, seat number, exam centre, course-wise schedule, QR code
- Bulk generation; reprint marked "DUPLICATE"
- Automatically blocked if ineligible

**F3.5 Timetable & seating [P2]**
- Clash-free timetable generator (graph-colouring heuristic — handles students carrying multiple backlogs)
- Room/seat allocation with alternate-programme seating; invigilator duty roster
- Attendance sheets and absentee marking (feeds the "Ab" status automatically)

**F3.6 Unfair-means (UFM) cases [P2]**
- Record malpractice case per student-course, committee decision, penalty (cancel paper / cancel session / debar N sessions)
- Result automatically withheld until a decision is recorded

**F3.7 Special provisions [P2]**
- PwD: scribe, extra time, alternative exam — recorded for audit
- Medical / re-exam requests

---

### M4. Internal Assessment & Marks Capture

**F4.1 Internal marks entry [P1]**
- Spreadsheet-like grid per course offering per component (keyboard navigation)
- Bulk import from Excel template with a row-level validation report
- Validation: 0 ≤ marks ≤ max, decimals policy, "AB" entry, mandatory fields
- States: **Draft → Submitted → HoD Approved → Locked**
- Unlock request with reason (approved by HoD/CoE; written to the audit ledger)

**F4.2 Practical / oral / project marks [P1]**
- Internal + external examiner joint entry with both e-approvals
- Rubric-based marking for projects/theses (criteria and weights)

**F4.3 Attendance integration [P2]**
- Import from the attendance system or enter a summary %
- Used by the eligibility engine and the at-risk prediction model

**F4.4 CO-wise marks [P2]**
- Marks per question tagged with a CO → automatic CO attainment

**F4.5 Late-entry handling [P1]**
- Missing internal marks flagged as **RLE**; only that course is shown as reserved, not the whole result

---

### M5. Answer-Script Management, Evaluation & Moderation

**F5.1 Answer-book coding / masking [P1]**
- Each booklet carries a barcode; seat number mapped to a random **dummy number**
- Mapping stored encrypted; examiners only ever see dummy numbers
- Decoding only after marks are finalised (CoE role)

**F5.2 Scan & upload (simulated OSM) [P1]**
- Upload scanned PDF per booklet; page-count check; blank-page detection
- Quality checks: missing pages, unreadable scans → re-scan queue

**F5.3 Examiner allocation [P1]**
- Allocation by subject expertise and workload balancing
- Conflict-of-interest exclusion (examiner's own college excluded)
- Daily evaluation quota; reallocation on leave

**F5.4 On-Screen Marking (OSM) interface [P1]**
- Page viewer with zoom/rotate
- Question-wise marks panel generated from the question-paper scheme (sub-questions, "attempt any 4 of 6" logic)
- **Auto-totalling** — removes totalling errors, a major source of re-totalling requests
- Annotation tools (tick, cross, comment); mandatory "seen" stamp on every page before submit
- Model answer / marking scheme side panel
- Best-of-N handling when a student attempts extra questions

**F5.5 Double valuation (configurable) [P2]**
- Two independent examiners for selected programmes (e.g., PG)
- Difference > threshold (e.g., 15% of max) → third examiner; final = average of the two closest marks

**F5.6 Moderation [P1]**
- Chief examiner reviews a random sample (e.g., 10%) per examiner
- Examiner-level scaling (moderation) with mandatory justification
- Hints from M16 (lenient/strict examiner z-scores)

**F5.7 Evaluation monitoring dashboard [P2]**
- Scripts total / evaluated / pending / flagged per course and examiner
- Average time per script (too fast → quality alert)
- Examiner remuneration report

---

### M6. Rule Engine & Result Processing (Core)

**F6.1 Ordinance-as-Configuration [P1]** — rules stored as versioned JSON policies (see §10.1)
- Component-wise passing minimum (e.g., ESE ≥ 40% of ESE max AND total ≥ 40%)
- Heads of passing (internal + external combined vs. separate)
- Rule versions with effective dates; every result records which policy version produced it
- **Rule simulator ("what-if")**: run a new policy on last session's data and compare before activation

**F6.2 Grace-marks engine [P1]**
- Configurable: max grace per course, max total grace per semester, eligible components, max number of courses
- Types: passing grace, class/distinction grace (to reach a boundary), NSS/NCC/sports grace (per ordinance)
- Grace marked with a symbol on the marksheet as per ordinance
- Minimum-grace algorithm (least grace to pass the most courses — §10.3)

**F6.3 Condonation [P2]**
- Condonation of a deficiency in aggregate/total per ordinance

**F6.4 Grade computation [P1]**
- **Absolute grading:** marks → grade via fixed ranges
- **Relative grading:** mean/SD-based bands per course, with a minimum class size and absolute fallback
- Normalisation across multiple question-paper sets (z-score / percentile)

**F6.5 SGPA / CGPA / percentage [P1]**
- SGPA = Σ(Cᵢ × GPᵢ) / ΣCᵢ (failed-course credits included/excluded per policy)
- CGPA over all semesters; best-attempt or latest-attempt rule for backlog/improvement
- CGPA → % conversion as notified by the university (configurable formula, not hard-coded)
- Class/division (Distinction, First Class, Higher Second, Second, Pass)

**F6.6 Result status computation [P1]**
- PASS / FAIL / ATKT / Year Down / Promoted / Detained / Withheld (UFM, fees) / RR / RLE / Absent
- ATKT evaluator (e.g., promoted if failed in ≤ N courses or ≤ X credits)
- Credits earned vs. registered; ABC credit computation

**F6.7 Ranking & merit [P2]**
- Programme-, college- and university-wise merit lists
- Tie-breaker rules (configurable)
- Gold-medal eligibility (first attempt, no backlog)

**F6.8 Batch processing [P1]**
- Process by session / programme / college as a background job with progress bar
- Idempotent re-run; dry-run mode
- Processing report: counts by status, errors, warnings

---

### M7. Result Verification, Approval & Publication

**F7.1 Pre-publication checks [P1]**
- Completeness: every registered student-course has marks or a valid status
- Consistency: components sum to total; grade matches policy; SGPA recomputed independently
- **Statistical anomaly report (M16)**: pass-rate deviation vs. last 3 sessions, examiner leniency, internal–external gap, duplicate patterns, outliers
- Checklist sign-off: Exam Section → CoE

**F7.2 Multi-level approval [P1]**
- Operator → Assistant Registrar → CoE (→ Result Committee for selected programmes)
- Each approval records user, timestamp and the hash of the result snapshot approved
- Reject with reason → back to processing

**F7.3 Publication [P1]**
- Scheduled release (date/time) with embargo
- Partial publication (programme-wise / college-wise)
- **Pre-render** per-student result JSON + PDF at publish time; warm cache
- Withheld results shown with a reason code (UFM, fees, RR) and no marks
- Tabulation register (TR) / result gazette PDF for colleges
- Re-publication after correction with version number and change summary

**F7.4 Result-day readiness [P1]**
- Per-IP rate limiting; virtual waiting room above a load threshold
- Lightweight fallback lookup page (seat no. + date of birth)
- Public status page

---

### M8. Student Result Portal

**F8.1 Result view [P1]**
- Course-wise internal, external, total, grade, grade point, credits, status
- SGPA, CGPA, credits earned, result status, class
- Symbol legend (grace, condonation, changed after revaluation)

**F8.2 Downloads [P1]**
- Provisional e-marksheet PDF with QR code and digital signature
- Consolidated grade card (all semesters)
- Always serves the latest valid version

**F8.3 Personal analytics [P2]**
- SGPA trend across semesters; course performance vs. anonymised class average
- Credit progress toward the degree (per category vs. required)
- "What SGPA do I need for target CGPA?" calculator
- Backlog tracker with next exam schedule

**F8.4 Academic history [P1]**
- All attempts per course (regular, backlog, improvement) and which attempt counts

**F8.5 Accessibility & language [P2]**
- WCAG 2.1 AA; screen-reader friendly tables; English / Hindi / Marathi UI

---

### M9. Post-Result Services (Photocopy, Re-totalling, Revaluation, Challenge) — Flagship Module

**F9.1 Service catalogue (configurable per session) [P1]**

| Service | What the student gets | Typical rule |
|---|---|---|
| **Verification / Re-totalling** | Re-check of totals, unassessed questions, posting errors | Auto-resolved instantly when OSM was used (machine totals); manual otherwise |
| **Scan copy / Photocopy** | PDF of the evaluated answer book with annotations and question-wise marks | Window of N days after result |
| **Revaluation** | Fresh evaluation by independent examiner(s) | Often allowed only after scan copy (SPPU / NMIMS model) — configurable |
| **Question-level revaluation** *(novel)* | Student selects specific questions with a short justification | Lower fee; examiner focuses on flagged questions but may review the whole script |
| **Challenge valuation** | Re-evaluation by a subject expert under committee oversight | Higher fee; refundable on significant change; allowed after revaluation |
| **Grievance** | Free-text complaint (missing marks, wrong course, wrongly marked absent) | Routed to the exam section |

**F9.2 Application [P1]**
- Eligibility check: inside the window, result published, not under UFM
- Multi-course cart (several courses, one payment)
- Question-level mode: question list auto-loaded from the paper scheme; student ticks questions + writes a reason (≤ 300 characters)
- Declaration that marks may increase **or decrease** (as per policy)
- Payment → application number + acknowledgement PDF

**F9.3 Scan-copy delivery [P1]**
- Script retrieved by barcode → watermarked PDF ("Issued to PRN XXXX on DATE") → available in the portal for N days + email link
- Examiner identity masked (examiner code optional)
- Download counter; link expiry

**F9.4 Revaluation processing [P1]**
- Auto-assignment to a revaluer ≠ original examiner, same subject, different college
- Blind revaluation: revaluer does not see original marks (configurable)
- Same OSM screen as F5.4 with the student's flagged questions highlighted
- **Decision policy engine (§10.5)**:
  - |Δ| ≤ T1 (e.g., 10% of max) → original marks retained
  - |Δ| > T1 → revised marks accepted, or sent to a second revaluer
  - Two revaluers differ by > T2 → third examiner; final = average of the two closest
  - Increase > T3 (e.g., 20%) → senior/external examiner referral; original examiner flagged for review
  - Decrease policy: "may decrease" / "never decrease" / "decrease only if > T1"
- Recompute that student's SGPA, CGPA, status and class using the same rule engine

**F9.5 Status tracking & SLA [P1]**
- Live timeline: Applied → Paid → Script Retrieved → Copy Issued → Assigned → Evaluated → Third Examiner (if needed) → Decision → Result Updated → Marksheet Re-issued
- SLA per stage in working days; breach alerts on the CoE dashboard; auto-escalation
- Student sees the expected completion date

**F9.6 Outcome & communication [P1]**
- Outcome letter PDF: original marks, revised marks, decision, effective result
- Notification at every stage (SMS / email / in-app)
- Public revaluation-result notice (seat-number based)

**F9.7 Refunds [P1]**
- Configurable refund rule (e.g., full refund if change ≥ 10% of max, or status changes FAIL → PASS)
- Automatic refund through the payment gateway API (sandbox); refund status tracked

**F9.8 Downstream effects [P1]**
- If the student passes after revaluation → cancel their backlog exam registration and refund that exam fee
- Marksheet re-issued as a **new version**; old version shown as *Superseded* on the verification portal
- Merit list recomputed if affected
- DigiLocker / NAD record re-exported

**F9.9 Administrative analytics [P2]**
- Revaluation rate per course/examiner; % with changed marks; average change
- Examiners with high change rates → quality review
- Turnaround-time distribution

**F9.10 Fast-track queue [P2]**
- Priority for final-year students (placement / higher-studies deadlines) and students whose promotion depends on the outcome

---

### M10. Backlog, Supplementary & Improvement Exams

- **F10.1** Automatic backlog list per student with eligibility for the next session [P1]
- **F10.2** Supplementary (immediate) exam for final-semester students [P2]
- **F10.3** Improvement exam: best/latest-attempt rule, grade cap after improvement [P2]
- **F10.4** Internal-marks carry-forward or re-assessment option [P2]
- **F10.5** Scheme-change equivalence for students failing in an old scheme [P2]
- **F10.6** Attempt limits and maximum span period (e.g., N + 2 years) [P2]

---

### M11. Documents & Certificates

**F11.1 Document types [P1]**
- Semester grade card / marksheet
- Consolidated marksheet / transcript (incl. sealed-envelope requests for foreign universities)
- Provisional degree certificate, degree certificate (convocation)
- Passing, migration, medium-of-instruction, CGPA-to-% conversion and rank certificates
- Duplicate marksheet (on loss — affidavit upload, fee, "DUPLICATE" mark)

**F11.2 Template designer [P2]**
- HTML/CSS templates with placeholders; per-scheme layouts; regional-language support
- Security features: microtext line, background pattern, unique serial number

**F11.3 Digital signature & QR [P1]**
- Each document gets a **document ID**, a SHA-256 hash of its canonical data and a server signature (ECDSA/RSA)
- QR encodes `verify-URL + document ID + short signature`
- PDF signed (PAdES) where possible

**F11.4 Document request workflow [P1]**
- Request → fee → approval → generation → dispatch (download / courier tracking number)
- Bulk generation for convocation

**F11.5 DigiLocker / NAD-ABC export [P2]**
- Export results in the NAD bulk-upload format mapped to ABC/APAAR IDs
- Validation report for missing ABC IDs (records without an ID cannot be uploaded)
- Export log; re-export after revaluation

---

### M12. Third-Party Verification Portal

- **F12.1** Public page: scan QR or enter document ID → *Valid / Superseded / Revoked / Not Found*, with key details (name, programme, semester, SGPA, issue date) [P1]
- **F12.2** Verifier accounts for employers/universities; bulk verification via CSV [P2]
- **F12.3** Consent-based full verification (student shares a time-limited link) [P2]
- **F12.4** Verification log visible to the student ("Verified by XYZ Pvt Ltd on …") [P2]
- **F12.5** API for background-verification agencies (API key, rate-limited) [P3]
- **F12.6** Tamper check: hash recomputed from the database and compared with the signed hash [P1]

---

### M13. Payments & Accounts

- **F13.1** Fee heads: exam form, late fee, photocopy, revaluation, challenge valuation, duplicate marksheet, transcript, verification [P1]
- **F13.2** Payment gateway (Razorpay / PayU **test mode**): UPI, cards, net-banking [P1]
- **F13.3** Webhook signature verification, idempotency keys, pending-payment reconciliation job [P1]
- **F13.4** Auto-refund engine (M9 rules) + manual refund with approval [P1]
- **F13.5** PDF receipts, daily collection report, head-wise reports, settlement reconciliation [P2]
- **F13.6** Fee concession/waiver per policy [P3]

---

### M14. Notifications & Communication

- **F14.1** Channels: in-app, email, SMS, WhatsApp, web push [P1 in-app + email; P2 the rest]
- **F14.2** Event triggers: form approved, hall ticket ready, result published, low-SGPA alert, request status change, SLA breach, refund processed [P1]
- **F14.3** Template manager with variables and languages; DLT-registered SMS templates (India) [P2]
- **F14.4** Notice board / circulars with attachments and audience filters [P1]
- **F14.5** Delivery logs, retries with exponential backoff, user preferences [P2]
- **F14.6** Throttled bulk sending on result day [P2]

---

### M15. Reports & Analytics

**F15.1 Result analysis [P1]**
- Programme / college / course-wise pass %, grade distribution, toppers, failures
- Trend vs. previous sessions
- Gender / category-wise analysis for government returns

**F15.2 Faculty & course reports [P2]**
- Internal vs. external marks correlation per course
- Faculty-wise results (for improvement, not punishment)

**F15.3 OBE / accreditation [P2]**
- CO attainment (direct: marks; indirect: course-exit survey), PO/PSO attainment
- Data for NAAC, NIRF (graduation outcomes) and AISHE

**F15.4 CoE dashboard [P1]**
- Live KPIs: results pending, processing status, revaluation queue, SLA breaches, collections
- Pass-% heatmap by programme × semester

**F15.5 Export [P1]**
- Excel / CSV / PDF for every report; scheduled email reports

---

### M16. Intelligence Layer (Statistics & ML)

**F16.1 Pre-publication anomaly detection [P1 — research core]**
- Examiner leniency/strictness z-scores (§10.6)
- Distribution shift: pass % beyond k·σ of the last 3 sessions
- Internal–external gap outliers (possible inflated internals or entry errors)
- Entry-error patterns: marks > max, identical marks for a whole batch, copy-paste sequences, total entered in a component field
- Isolation Forest on per-student feature vectors for multivariate outliers
- Output: ranked flags with explanations; operator marks each *Valid* or *Corrected*

**F16.2 Early-warning at-risk prediction [P2 — research core]**
- Features: attendance %, CIA-1/CIA-2, assignment completion, previous SGPA, backlog count, trend
- Models compared: Logistic Regression, Random Forest, XGBoost — selected by recall/F1 on the at-risk class
- **SHAP explanations** per student
- Mentor dashboard with at-risk list and an intervention log (to measure effect)

**F16.3 Examiner quality index [P2]**
- Revaluation change rate + moderation adjustments + evaluation speed

**F16.4 Help assistant (chatbot) [P3]**
- Answers FAQs from the university's own rules and the logged-in student's own data, with access checks

**F16.5 Demand forecasting [P3]**
- Predict revaluation applications per course to plan examiner capacity

---

### M17. Grievance & Helpdesk

- **F17.1** Tickets by category (marks missing, name error, hall-ticket issue, payment failure, revaluation delay) [P1]
- **F17.2** Auto-routing, SLA and escalation matrix (Operator → AR → CoE → Grievance Committee) [P1]
- **F17.3** Attachments, conversation thread, satisfaction rating on closure [P2]
- **F17.4** Knowledge base / FAQs [P2]
- **F17.5** Name/DOB correction with document proof → updates master data and re-issues documents [P2]

---

### M18. Audit, Security & Integrity

- **F18.1** **Hash-chained audit ledger** for every change to marks, results, rules and documents (§10.7) [P1]
- **F18.2** Ledger verification tool: recompute the chain and report the first broken link [P1]
- **F18.3** Daily anchoring: root hash emailed to the CoE / stored offline so even a DB admin cannot silently rewrite history [P2]
- **F18.4** Field-level encryption for sensitive data (dummy-number mapping, identity numbers) [P1]
- **F18.5** Admin activity monitoring: bulk or after-hours changes → alerts [P2]
- **F18.6** Daily full backup + point-in-time recovery; restore tested [P1]
- **F18.7** OWASP Top-10 controls (§13.2) [P1]

---

### M19. Administration & Configuration

- **F19.1** System settings (university name, logos, signatures, academic year) [P1]
- **F19.2** Policy editor UI for rules (JSON-schema validation + simulator) [P1]
- **F19.3** Service windows (forms, photocopy, revaluation) [P1]
- **F19.4** Master-data import/export wizards [P1]
- **F19.5** Feature flags (e.g., challenge valuation, relative grading) [P2]
- **F19.6** Maintenance mode with banner [P2]

---

### M20. Parent / Guardian & Alumni Portal

- **F20.1** Parent login linked to the student (with consent): results, attendance summary, at-risk alerts [P2]
- **F20.2** Alumni: download documents, apply for transcripts, share verification links [P2]

---

### Feature count summary

| Module | Features | ≈ Sub-features |
|---|---|---|
| M1 Identity & Access | 5 | 20 |
| M2 Academic Structure | 6 | 24 |
| M3 Exam Setup & Eligibility | 7 | 26 |
| M4 Internal Marks | 5 | 12 |
| M5 Evaluation & Moderation | 7 | 24 |
| M6 Rule Engine & Processing | 8 | 28 |
| M7 Verification & Publication | 4 | 17 |
| M8 Student Portal | 5 | 13 |
| M9 Post-Result Services | 10 | 38 |
| M10 Backlog / Improvement | 6 | 6 |
| M11 Documents | 5 | 16 |
| M12 Verification Portal | 6 | 6 |
| M13 Payments | 6 | 6 |
| M14 Notifications | 6 | 6 |
| M15 Reports | 5 | 12 |
| M16 Intelligence | 5 | 14 |
| M17 Grievance | 5 | 5 |
| M18 Audit & Security | 7 | 7 |
| M19 Admin | 6 | 6 |
| M20 Parent / Alumni | 2 | 2 |
| **Total** | **116** | **≈ 290** |

---

## 9. End-to-End Workflows & State Machines

### 9.1 The 9-phase result lifecycle (Contribution C1)

```mermaid
flowchart LR
    P1[1. Exam Setup & Registration] --> P2[2. Internal Marks Capture]
    P2 --> P3[3. Exam Conduct & Script Coding]
    P3 --> P4[4. Evaluation & Moderation]
    P4 --> P5[5. Decoding & Result Processing]
    P5 --> P6[6. Verification & Anomaly Check]
    P6 --> P7[7. Approval & Publication]
    P7 --> P8[8. Post-Result Services]
    P8 --> P9[9. Certification, Verification & Analytics]
    P8 -- revised marks --> P5
    P6 -- errors found --> P4
```

### 9.2 Result (per student per semester) state machine

```mermaid
stateDiagram-v2
    [*] --> Registered
    Registered --> MarksPending: exam conducted
    MarksPending --> Computed: all components available
    MarksPending --> Reserved: RLE / RR
    Reserved --> Computed: missing marks received
    Computed --> Flagged: anomaly detected
    Flagged --> Computed: corrected / marked valid
    Computed --> Approved: CoE approval
    Approved --> Published: release time reached
    Approved --> Withheld: UFM / fee hold
    Withheld --> Published: hold cleared
    Published --> UnderRevision: revaluation accepted
    UnderRevision --> Published: recomputed (version + 1)
    Published --> [*]
```

### 9.3 Post-result service request state machine (Contribution C3)

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> PaymentPending: submit
    PaymentPending --> Submitted: payment success
    PaymentPending --> Cancelled: timeout / failure
    Submitted --> ScriptRetrieved: barcode located
    ScriptRetrieved --> CopyIssued: type = PHOTOCOPY
    CopyIssued --> Closed
    ScriptRetrieved --> AutoRetotalled: type = RETOTAL and OSM
    AutoRetotalled --> Decided
    ScriptRetrieved --> Assigned: type = REVAL / QUESTION_REVAL
    Assigned --> Evaluated: revaluer submits
    Evaluated --> ThirdExaminer: difference > T2
    ThirdExaminer --> Evaluated2: submitted
    Evaluated --> Decided: policy applied
    Evaluated2 --> Decided: average of two closest
    Decided --> ResultUpdated: marks changed
    Decided --> Closed: no change
    ResultUpdated --> RefundInitiated: refund rule met
    ResultUpdated --> Closed
    RefundInitiated --> Closed: refund success
    Closed --> [*]
```

Every transition: (a) is validated by a guard, (b) writes an audit-ledger entry, (c) emits a notification event, (d) updates the SLA timer.

### 9.4 Revaluation sequence

```mermaid
sequenceDiagram
    actor St as Student
    participant P as Portal
    participant PG as Payment Gateway
    participant PRS as Post-Result Service
    participant EX as Revaluer
    participant RE as Rule Engine
    participant DOC as Document Service
    participant N as Notifications

    St->>P: Select course + questions, submit
    P->>PG: Create order
    PG-->>P: Payment success (webhook, signature verified)
    P->>PRS: Create request (Submitted)
    PRS->>N: "Application received"
    PRS->>EX: Assign script (≠ original examiner)
    EX->>PRS: Submit revalued marks (blind)
    PRS->>RE: Apply revaluation policy
    RE-->>PRS: Decision (retain / revise / third examiner)
    alt marks revised
        PRS->>RE: Recompute SGPA / CGPA / status
        PRS->>DOC: Re-issue marksheet v2, mark v1 Superseded
        PRS->>PG: Refund if rule met
    end
    PRS->>N: "Revaluation result declared"
    N-->>St: SMS + email + in-app
```

### 9.5 Marks-entry approval workflow

```
Faculty (Draft) → Submit → HoD review → Approve → LOCKED
                               └── Reject (reason) → Faculty (Draft)
LOCKED → Unlock request (reason) → CoE approve → Draft (logged)
```

### 9.6 Third-party verification flow

```
Verifier scans QR → /verify/{docId}?sig=… →
   1. Look up document by ID
   2. Recompute SHA-256 of canonical data from DB
   3. Verify server signature
   4. Return status: VALID | SUPERSEDED (link to latest) | REVOKED | TAMPERED | NOT_FOUND
   5. Log verification (verifier IP/account, time) → visible to student
```

---

## 10. Core Algorithms & Business Logic

### 10.1 Ordinance-as-Configuration — policy schema (example)

```json
{
  "policyId": "BTECH-NEP-2024",
  "version": 3,
  "effectiveFrom": "2026-06-01",
  "gradeScale": "UGC10",
  "grading": { "mode": "ABSOLUTE", "relative": { "minClassSize": 30, "fallback": "ABSOLUTE" } },
  "passing": {
    "THEORY":    { "components": { "ESE": { "minPct": 40 } }, "totalMinPct": 40 },
    "PRACTICAL": { "components": { "PR":  { "minPct": 40 } }, "totalMinPct": 40 }
  },
  "grace": {
    "enabled": true,
    "maxPerCourse": 10,
    "maxPerSemester": 10,
    "maxCourses": 3,
    "applyTo": ["ESE"],
    "symbol": "*",
    "classGrace": { "enabled": true, "maxMarks": 1 }
  },
  "sgpa": { "includeFailedCredits": true, "decimals": 2, "rounding": "HALF_UP" },
  "cgpa": { "attemptRule": "BEST", "decimals": 2 },
  "percentageFormula": "CGPA * 10",
  "classAward": [
    { "name": "First Class with Distinction", "minCgpa": 7.75 },
    { "name": "First Class", "minCgpa": 6.75 },
    { "name": "Higher Second Class", "minCgpa": 6.25 },
    { "name": "Second Class", "minCgpa": 5.5 },
    { "name": "Pass Class", "minCgpa": 4.0 }
  ],
  "atkt": { "maxFailedCourses": 5, "carryForwardRule": "YEAR1_CLEAR_BEFORE_YEAR3" },
  "revaluation": {
    "requiresPhotocopyFirst": true,
    "windowDays": { "photocopy": 7, "revaluation": 7 },
    "acceptIfChangePctOfMaxGreaterThan": 10,
    "thirdExaminerIfRevaluersDifferPct": 10,
    "seniorReferralIfIncreasePct": 20,
    "allowDecrease": "IF_ABOVE_THRESHOLD",
    "refund": { "fullIfChangePctOfMax": 10, "fullIfStatusChange": true }
  }
}
```

The values above are **illustrative defaults** — each university fills its own ordinance values via the Policy Editor (M19). The engine validates the JSON against a JSON Schema and the simulator previews impact before activation.

### 10.2 Course result computation

```
function computeCourse(enrolment, policy):
    comps = marks of each component (CIA, ESE, PR, OR …)
    if any component status == ABSENT and is mandatory → grade = "Ab", passed = false
    if any component missing → status = RLE ; return
    total = Σ comps
    passedComponents = ∀ c: comps[c] ≥ policy.passing[type].components[c].minPct × max[c]
    passed = passedComponents AND total ≥ totalMinPct × maxTotal
    grade = policy.grading.mode == ABSOLUTE
              ? lookupRange(gradeScale, total% )
              : relativeGrade(total, courseStats)        // §10.4
    if not passed: grade = "F", gp = 0
    return {total, grade, gp = gradeScale[grade], creditsEarned = passed ? credits : 0}
```

### 10.3 Minimum-grace allocation (greedy, ordinance-bounded)

Goal: pass the **maximum number of failed courses** using the **least total grace**, within `maxPerCourse`, `maxPerSemester` and `maxCourses`.

```
deficits = [ (course, needed = minPassMarks − obtained) for failed courses
             where needed ≤ maxPerCourse and failure is in a grace-eligible component ]
sort deficits ascending by needed
budget = maxPerSemester ; applied = []
for d in deficits:
    if d.needed ≤ budget and len(applied) < maxCourses:
        apply grace d.needed to d.course ; budget −= d.needed ; applied.append(d)
# Policy option: if ALL failed courses cannot be cleared, either apply partial grace
# or apply none (ordinances differ) → configurable flag "graceOnlyIfResultChanges".
```

Sorting ascending gives the optimal count for a single budget constraint (it is the classic "maximise items under capacity with unit value" case). Every grace entry is stored separately from the raw marks so the marksheet can show the symbol and auditors can see raw vs. final.

### 10.4 Relative grading (one common approach)

```
μ, σ = mean and SD of total marks of PASSED students in the course
if classSize < minClassSize: use absolute grading
Bands (example):  O  ≥ μ + 1.5σ
                  A+ ∈ [μ + 1.0σ, μ + 1.5σ)
                  A  ∈ [μ + 0.5σ, μ + 1.0σ)
                  B+ ∈ [μ,        μ + 0.5σ)
                  B  ∈ [μ − 0.5σ, μ)
                  C  ∈ [μ − 1.0σ, μ − 0.5σ)
                  P  ∈ [passing mark, μ − 1.0σ)
                  F  < passing mark  (absolute floor — never relative)
```
Band multipliers are part of the policy JSON so universities can tune them.

### 10.5 Revaluation decision rule (configurable)

```
O = original marks, R1 = first revaluer, R2 = second revaluer (optional), M = max marks
pct(x) = 100 × |x| / M

if mode == SINGLE_REVALUER:
    Δ = R1 − O
    if pct(Δ) ≤ T1:                 final = O         // no change
    elif Δ < 0 and allowDecrease == NEVER:  final = O
    elif pct(Δ) > T3 and Δ > 0:     refer to senior examiner → final = S ; flag original examiner
    else:                           final = R1

if mode == TWO_REVALUERS:
    if pct(R1 − R2) > T2:  R3 = third examiner
        final = average of the two closest among {R1, R2, R3}
    else:
        final = (R1 + R2) / 2
    then apply the same T1 / allowDecrease checks against O

refund = pct(final − O) ≥ refund.fullIfChangePctOfMax
         OR (refund.fullIfStatusChange AND status(O) ≠ status(final))
```

This captures the published rules of several universities surveyed (SPPU 10% acceptance rule, DAVV third-examiner + closest-two average + 20% senior referral, Kerala/KTU refund thresholds) as **parameter choices of one algorithm** — a useful point for the paper.

### 10.6 Examiner leniency / strictness detection

For course *c* with examiners *e₁…eₖ* (scripts are randomly allocated, so each examiner's sample should have a similar mean):

```
μ_c, σ_c        = mean, SD of all scripts in course c
μ_e, n_e        = mean marks and count for examiner e
z_e = (μ_e − μ_c) / (σ_c / √n_e)          // standard error of the examiner's sample mean
flag if |z_e| > 3 (configurable)  → "lenient" if z_e > 0, "strict" if z_e < 0
```
Additional checks: variance ratio (an examiner giving nearly identical marks to everyone), Kolmogorov–Smirnov test between examiner distribution and course distribution, unusually short time per script.

### 10.7 Hash-chained audit ledger (Contribution C4)

Each row:

```
ledger(id, ts, actor_id, actor_role, entity, entity_id, action,
       before_json, after_json, reason, ip, prev_hash, hash)

hash = SHA-256( prev_hash ‖ ts ‖ actor_id ‖ entity ‖ entity_id ‖ action ‖
                canonical(before_json) ‖ canonical(after_json) ‖ reason )
```
- Inserts only (application DB role has no UPDATE/DELETE on this table; enforced by PostgreSQL grants + trigger).
- Verification job walks the chain; any edited row breaks every later hash.
- Daily **anchor**: the latest hash is signed and emailed to the CoE / written to write-once storage. To rewrite history undetected, an attacker would also need to change the externally held anchors.
- Why not a full blockchain? A single university is the only writer, so consensus brings no benefit; a hash chain + external anchoring gives tamper evidence at a fraction of the cost. (Discuss this trade-off in the paper; a permissioned blockchain such as Hyperledger Fabric is a future-work option for multi-university consortia.)

### 10.8 Marksheet signing & QR

```
canonical = JSON (sorted keys) of {docId, version, PRN, name, programme, semester,
             courses[{code, credits, grade, gp}], sgpa, cgpa, result, issuedAt}
docHash   = SHA-256(canonical)
signature = ECDSA_P256_sign(privateKey, docHash)       // private key in HSM / KMS / secured file
QR        = https://verify.<univ>/v/{docId}?s={base64url(signature[0..16])}
```
On revaluation: new version `v+1` is issued; `v` gets `status = SUPERSEDED, supersededBy = v+1`.

### 10.9 SGPA / CGPA (UGC CBCS formula)

```
SGPA_k = Σ_i (C_i × G_i) / Σ_i C_i            over courses i in semester k
CGPA   = Σ_k (SGPA_k × CR_k) / Σ_k CR_k       CR_k = total credits of semester k
Rounded to 2 decimals (configurable rounding mode)
```
Worked example (store as a unit test):

| Course | Credits | Grade | GP | C×GP |
|---|---|---|---|---|
| CS301 | 4 | A+ | 9 | 36 |
| CS302 | 4 | A | 8 | 32 |
| CS303 | 3 | B+ | 7 | 21 |
| CS304L | 2 | O | 10 | 20 |
| HS301 | 2 | B | 6 | 12 |
| **Total** | **15** | | | **121** |

SGPA = 121 / 15 = **8.07**

### 10.10 Pre-publication completeness & consistency checks (rule list)

| Check ID | Rule | Severity |
|---|---|---|
| CHK-01 | Every exam registration has a course result row | Blocker |
| CHK-02 | Σ components = total | Blocker |
| CHK-03 | 0 ≤ component ≤ max | Blocker |
| CHK-04 | Grade matches policy for total | Blocker |
| CHK-05 | Recomputed SGPA (independent implementation) = stored SGPA | Blocker |
| CHK-06 | Absent in ESE but marks > 0 | Blocker |
| CHK-07 | Student with UFM case has status Withheld | Blocker |
| CHK-08 | Pass % of course deviates > 2σ from last 3 sessions | Warning |
| CHK-09 | Examiner \|z\| > 3 | Warning |
| CHK-10 | Internal ≥ 90% and external ≤ 30% (gap outlier) | Warning |
| CHK-11 | Identical marks for > 80% of a batch in a component | Warning |
| CHK-12 | Missing ABC/APAAR ID (blocks NAD export only) | Info |

---

## 11. Database Design

### 11.1 Main entities (PostgreSQL)

```mermaid
erDiagram
    UNIVERSITY ||--o{ COLLEGE : has
    COLLEGE ||--o{ DEPARTMENT : has
    DEPARTMENT ||--o{ PROGRAMME : offers
    PROGRAMME ||--o{ SCHEME : versions
    SCHEME ||--o{ SCHEME_COURSE : contains
    COURSE ||--o{ SCHEME_COURSE : in
    COURSE ||--o{ ASSESSMENT_COMPONENT : defines
    SCHEME }o--|| POLICY_VERSION : governed_by
    STUDENT }o--|| SCHEME : follows
    STUDENT ||--o{ EXAM_REGISTRATION : files
    EXAM_SESSION ||--o{ EXAM_REGISTRATION : for
    EXAM_REGISTRATION ||--o{ COURSE_ENROLMENT : includes
    COURSE_ENROLMENT ||--o{ COMPONENT_MARK : has
    COURSE_ENROLMENT ||--o| ANSWER_SCRIPT : produces
    ANSWER_SCRIPT ||--o{ EVALUATION : evaluated_by
    EVALUATION }o--|| USER : examiner
    COURSE_ENROLMENT ||--|| COURSE_RESULT : yields
    STUDENT ||--o{ SEMESTER_RESULT : gets
    SEMESTER_RESULT ||--o{ COURSE_RESULT : aggregates
    SEMESTER_RESULT ||--o{ DOCUMENT : issued_as
    STUDENT ||--o{ SERVICE_REQUEST : raises
    SERVICE_REQUEST ||--o{ SERVICE_REQUEST_ITEM : lines
    SERVICE_REQUEST_ITEM }o--|| COURSE_RESULT : about
    SERVICE_REQUEST ||--o{ PAYMENT : paid_by
    PAYMENT ||--o{ REFUND : may_have
    DOCUMENT ||--o{ VERIFICATION_LOG : verified
    USER ||--o{ AUDIT_LEDGER : acts
```

### 11.2 Key tables and columns

| Table | Important columns |
|---|---|
| `users` | id, username, email, phone, password_hash (argon2id), mfa_secret_enc, status, last_login_at |
| `roles`, `user_roles` | role code, scope_type (UNIVERSITY/COLLEGE/DEPT/COURSE), scope_id, valid_from, valid_to |
| `students` | id, user_id, prn, enrollment_no, abc_id, name, dob, category, pwd_flag, programme_id, scheme_id, admission_year, status |
| `programmes` | id, dept_id, code, name, level (UG/PG/PhD), duration_sem, total_credits |
| `schemes` | id, programme_id, code (e.g., 2024-NEP), policy_version_id, grade_scale_id |
| `courses` | id, code, title, credits, l, t, p, type, category |
| `assessment_components` | id, course_id, code (CIA1/ESE/PR/OR), max_marks, min_pass_pct, is_external, weight |
| `policy_versions` | id, policy_code, version, effective_from, json (JSONB), status (DRAFT/ACTIVE/RETIRED), approved_by |
| `grade_scales`, `grade_bands` | letter, grade_point, min_pct, max_pct |
| `exam_sessions` | id, name, start_date, end_date, status, windows (JSONB) |
| `exam_registrations` | id, student_id, session_id, form_status, eligibility_status, eligibility_reasons, seat_no |
| `course_enrolments` | id, registration_id, course_id, attempt_type (REGULAR/BACKLOG/IMPROVEMENT), attempt_no |
| `component_marks` | id, enrolment_id, component_id, marks, status (PRESENT/AB/UFM), entered_by, state (DRAFT/SUBMITTED/APPROVED/LOCKED) |
| `answer_scripts` | id, enrolment_id, barcode, dummy_no, scan_object_key, pages, mapping_enc |
| `evaluations` | id, script_id, examiner_id, round (ORIGINAL/REVAL1/REVAL2/REVAL3/MODERATION), question_marks (JSONB), total, submitted_at, duration_sec |
| `course_results` | id, enrolment_id, internal, external, raw_total, grace, final_total, grade, grade_point, credits_earned, status, policy_version_id, version |
| `semester_results` | id, student_id, session_id, semester_no, sgpa, cgpa, credits_registered, credits_earned, result_status, class_award, version, publish_status, snapshot_hash |
| `service_requests` | id, request_no, student_id, type, state, sla_due_at, created_at |
| `service_request_items` | id, request_id, course_result_id, questions (JSONB), reason, decision, original_marks, final_marks |
| `payments` | id, purpose, ref_id, amount, gateway_order_id, gateway_payment_id, status, signature_verified |
| `refunds` | id, payment_id, amount, reason, gateway_refund_id, status |
| `documents` | id, doc_no, type, student_id, ref_id, version, canonical_hash, signature, status (VALID/SUPERSEDED/REVOKED), superseded_by, object_key |
| `verification_logs` | id, document_id, verifier_id / ip, result, ts |
| `notifications` | id, user_id, channel, template, payload, status, attempts |
| `anomaly_flags` | id, session_id, check_code, entity, entity_id, score, explanation, resolution, resolved_by |
| `risk_predictions` | id, student_id, course_id, model_version, probability, top_factors (JSONB), created_at |
| `audit_ledger` | id, ts, actor_id, entity, entity_id, action, before_json, after_json, reason, ip, prev_hash, hash |

### 11.3 Data rules

- **Never overwrite marks**: corrections create a new row/version; history is preserved and linked to the audit ledger.
- `course_results.version` and `semester_results.version` increase on every revision; documents point to an exact version.
- Indexes: `(student_id, session_id)`, `(session_id, course_id)`, `(barcode)`, `(dummy_no)`, `(doc_no)`, partial index on `service_requests(state) WHERE state NOT IN ('CLOSED','CANCELLED')`.
- Partition large tables (`component_marks`, `audit_ledger`) by exam session / month.
- Row-level security on `university_id` / `college_id` for multi-college deployments.

---

## 12. API Design

REST, JSON, versioned under `/api/v1`, documented with OpenAPI (Swagger). Representative endpoints:

| Method | Endpoint | Role | Purpose |
|---|---|---|---|
| POST | `/auth/login`, `/auth/otp/request`, `/auth/otp/verify`, `/auth/refresh`, `/auth/logout` | All | Authentication |
| GET | `/me` | All | Profile and permissions |
| CRUD | `/programmes`, `/schemes`, `/courses`, `/courses/{id}/components` | Admin/CoE | Masters |
| CRUD | `/policies`, POST `/policies/{id}/simulate`, POST `/policies/{id}/activate` | CoE | Rule engine |
| POST | `/exam-sessions/{id}/registrations` | Student | Exam form |
| GET | `/exam-sessions/{id}/hall-ticket` | Student | Hall ticket PDF |
| GET/PUT | `/course-offerings/{id}/marks?component=CIA1` | Faculty | Internal marks grid |
| POST | `/course-offerings/{id}/marks/import` | Faculty | Excel import |
| POST | `/course-offerings/{id}/marks/submit` / `approve` / `unlock-request` | Faculty/HoD | Marks workflow |
| GET | `/evaluator/queue`, GET `/scripts/{dummyNo}`, POST `/scripts/{dummyNo}/evaluation` | Examiner | OSM |
| POST | `/results/process` (session, programme, dryRun) | CoE/Operator | Start processing job |
| GET | `/results/jobs/{jobId}` | CoE/Operator | Job progress |
| GET | `/results/checks?session=` | CoE | Pre-publication checks + anomalies |
| POST | `/results/approve`, `/results/publish` | CoE | Approval/publication |
| GET | `/students/me/results`, `/students/me/results/{sem}/pdf` | Student | Result view/download |
| GET | `/services/catalogue` | Student | Available post-result services |
| POST | `/services/requests` | Student | Apply (photocopy/reval/…) |
| GET | `/services/requests/{id}` | Student | Status timeline |
| GET | `/revaluer/queue`, POST `/revaluer/items/{id}/evaluation` | Revaluer | Revaluation |
| POST | `/payments/orders`, POST `/payments/webhook` | Student/System | Payment |
| GET | `/verify/{docId}` (public) | Anyone | Verification |
| GET | `/analytics/...` | Per role | Reports |
| GET | `/audit/ledger?entity=&id=`, POST `/audit/verify-chain` | Auditor | Integrity |

Conventions: idempotency key header on all POSTs that create payments or requests; cursor pagination; problem+json error format; per-route rate limits; every mutating endpoint writes to the audit ledger via an interceptor.

---

## 13. Non-Functional Requirements

### 13.1 Performance & scalability

| ID | Requirement | Target |
|---|---|---|
| NFR-P1 | Result view latency on result day | p95 < 500 ms at 5,000 concurrent users (single VM + Redis) |
| NFR-P2 | Result processing throughput | ≥ 10,000 students (≈ 60,000 course results) processed in < 5 minutes |
| NFR-P3 | PDF marksheet generation | ≥ 50 PDFs/second with worker pool; pre-generated at publish |
| NFR-P4 | Marks grid save | < 300 ms for 120-row save |
| NFR-P5 | Horizontal scaling | Stateless API pods; sessions in Redis |

### 13.2 Security (OWASP Top-10 mapping)

| Threat | Control |
|---|---|
| Broken access control | Central RBAC + ABAC guard on every route; object-level checks (student can only fetch own result); automated authorization tests |
| Cryptographic failures | TLS 1.2+; argon2id password hashing; AES-256-GCM field encryption; keys outside the repo (env/KMS) |
| Injection | ORM parameterised queries; input validation with schemas; no raw SQL concatenation |
| Insecure design | Threat model (STRIDE) for marks change, revaluation and verification flows |
| Security misconfiguration | Helmet security headers, CSP, CORS allow-list, disabled stack traces in production |
| Vulnerable components | `npm audit` / `pip-audit` / Dependabot in CI |
| Auth failures | MFA for staff; lockout; refresh-token rotation; session revocation |
| Data integrity failures | Hash-chained ledger; signed documents; webhook signature verification |
| Logging & monitoring failures | Structured logs, alerting on anomalous admin activity |
| SSRF | No user-controlled outbound URLs; allow-list for gateway calls |

Additional: file-upload scanning (type/size checks; PDFs re-rendered), CSRF protection for cookie auth, rate limiting, no personal data in URLs, data minimisation in public verification (show only what is needed).

### 13.3 Availability & reliability

- Target 99.5% availability during result and revaluation windows
- Daily backups + WAL archiving (point-in-time recovery); restore drill before each result day
- Background jobs are idempotent and retryable; dead-letter queue for failures
- Graceful degradation: if analytics service is down, publication still proceeds (warnings only)

### 13.4 Privacy & compliance

- DPDP Act 2023: purpose limitation, consent for parent access, data-retention policy, grievance officer contact
- Answer scripts retained for the period specified by the university ordinance, then purged with a deletion log
- RTI-friendly export of a student's own records

### 13.5 Usability & accessibility

- Mobile-first responsive UI (most students check results on phones)
- WCAG 2.1 AA (contrast, keyboard navigation, ARIA labels)
- Multilingual (i18n): English, Hindi, Marathi
- Target SUS ≥ 75

### 13.6 Maintainability

- Modular code with clear module boundaries; ≥ 70% unit-test coverage on rule engine and result processing (aim for ~100% on the rule engine)
- OpenAPI documentation; ADRs (architecture decision records) in `/docs/adr`

---

## 14. Screens / UI Inventory per Role

| Role | Screens |
|---|---|
| **Public** | Landing page, result lookup (fallback), notices, verification page, FAQ |
| **Student** | Dashboard (alerts, upcoming deadlines), Profile, Exam form, Hall ticket, Results (semester tabs), Result analytics, Academic history/backlogs, Post-result services (catalogue → cart → payment → tracking timeline), Scan-copy viewer, Documents (download/request), Payments & receipts, Grievances, Notifications, Settings (consent, language, devices) |
| **Parent** | Ward's results, attendance summary, alerts |
| **Faculty** | My courses, Marks entry grid (per component), Import wizard, Submission status, Course analytics, At-risk students list, CO attainment |
| **HoD** | Department approval queue, Unlock requests, Department analytics, Faculty-wise reports |
| **Examiner** | Evaluation queue, OSM screen, Progress/remuneration |
| **Moderator** | Sample review, Examiner statistics, Moderation actions |
| **Revaluer** | Revaluation queue, OSM screen with flagged questions |
| **Exam Section** | Exam session setup, Form approvals, Eligibility report, Hall tickets, Seating, Script coding, Processing jobs, Check reports, Service-request desk, Document printing |
| **CoE** | Command dashboard (KPIs, SLA breaches), Policy editor + simulator, Approval & publication console, Anomaly review, Revaluation decisions (third examiner), Merit lists, Audit viewer |
| **Accounts** | Collections, Refund queue, Reconciliation |
| **Admin** | Users & roles, Masters import, Templates, Notification templates, Feature flags, System health |
| **Auditor** | Ledger explorer, Chain verification, Reports |

UI design guidelines: one primary action per screen, status chips with consistent colours (Draft = grey, Pending = amber, Approved = blue, Published/Valid = green, Rejected/Revoked = red), timeline component reused across exam form, marks workflow and service requests.

---

## 15. Technology Stack & Justification

| Layer | Recommended | Why | Alternative |
|---|---|---|---|
| Frontend | **React 18 + TypeScript + Vite**, Tailwind CSS, shadcn/ui, TanStack Query, React Hook Form + Zod, Recharts, i18next | Industry standard, typed, fast; great for dashboards | Next.js (if SSR/SEO needed for public pages) |
| Data grid | AG Grid Community / TanStack Table | Excel-like marks entry | Handsontable (licence) |
| PDF viewer | PDF.js (react-pdf) | Scan copy + OSM viewer | — |
| Backend | **Node.js 20 + NestJS + TypeScript** | Modular structure maps cleanly to M1–M20; guards/interceptors for RBAC and audit | Django + DRF, Spring Boot |
| ORM | Prisma | Type-safe, migrations | TypeORM |
| Database | **PostgreSQL 16** | ACID, JSONB for policies, row-level security, partitioning | MySQL 8 |
| Cache / queues | **Redis 7 + BullMQ** | Result-day cache, rate limits, background jobs | RabbitMQ |
| Object storage | MinIO (local) / AWS S3 | Scripts and PDFs | Local disk (dev only) |
| PDF generation | Puppeteer/Playwright (HTML → PDF) + pdf-lib for signing/QR | Pixel-perfect templates | PDFKit |
| Analytics / ML | **Python 3.11 + FastAPI**, pandas, scikit-learn, XGBoost, SHAP | Standard ML stack | — |
| Auth | Passport.js (JWT, OIDC), otplib (TOTP), argon2 | — | Keycloak |
| Notifications | Nodemailer (SMTP), SMS provider API (e.g., MSG91/Twilio test), web-push | — | — |
| Payments | Razorpay **test mode** SDK | Simple sandbox, UPI support | PayU, Paytm |
| Testing | Jest, Supertest, Playwright (E2E), k6 (load), pytest | — | Cypress, JMeter |
| DevOps | Docker, Docker Compose, GitHub Actions, Nginx | Reproducible setup | Kubernetes (future) |
| Monitoring | Prometheus + Grafana, Loki / ELK for logs, Sentry for errors | — | — |

**Simpler alternative for a smaller team:** Django (monolith) + Django REST Framework + PostgreSQL + Celery + React. Keep the same modules and algorithms — the research contributions do not depend on the framework.

---

## 16. Project Folder Structure

> This was the original planned layout. The **implemented** layout is in [Source layout](#source-layout) near the top of this file.

```
marksure/
├── README.md                     ← this document
├── docs/
│   ├── adr/                      ← architecture decision records
│   ├── diagrams/                 ← exported UML/ER diagrams
│   ├── policies/                 ← sample ordinance JSON policies
│   └── research/                 ← datasets description, experiment logs, paper drafts
├── apps/
│   ├── web/                      ← React frontend
│   │   └── src/
│   │       ├── app/              ← routing, layouts per role
│   │       ├── features/         ← auth, results, marks, osm, services, documents, analytics…
│   │       ├── components/       ← shared UI (Timeline, StatusChip, DataGrid…)
│   │       └── i18n/
│   ├── api/                      ← NestJS backend
│   │   ├── prisma/               ← schema.prisma, migrations, seed
│   │   └── src/
│   │       ├── common/           ← guards (RBAC/ABAC), audit interceptor, filters
│   │       └── modules/
│   │           ├── auth/  academic/  exam/  marks/  evaluation/
│   │           ├── rule-engine/  processing/  publication/
│   │           ├── post-result/  documents/  verification/
│   │           ├── payments/  notifications/  reports/  grievance/  audit/  admin/
│   └── analytics/                ← FastAPI service
│       ├── app/ (anomaly/, prediction/, examiner/)
│       ├── models/               ← trained model artifacts (versioned)
│       └── notebooks/            ← experiments for the paper
├── packages/
│   └── shared/                   ← shared TS types, policy JSON schema
├── infra/
│   ├── docker-compose.yml        ← postgres, redis, minio, api, web, analytics, nginx
│   ├── nginx/
│   └── k6/                       ← load-test scripts
└── .github/workflows/            ← CI: lint, test, build, security scan
```

---

## 17. Development Plan, Timeline & Team Split

### 17.1 Methodology

Agile Scrum, 2-week sprints, GitHub Projects board, feature branches + pull-request reviews, demo to guide at the end of each sprint.

### 17.2 Phased timeline (≈ 24 weeks)

| Phase | Weeks | Deliverables |
|---|---|---|
| **0. Requirements & design** | 1–2 | This plan finalised, SRS, use-case diagrams, ER diagram, UI wireframes (Figma), policy JSON schema |
| **1. Foundation** | 3–4 | Repo, Docker setup, CI, auth (login, OTP, RBAC), audit-ledger interceptor, masters (programme, scheme, course, student import) |
| **2. Exam & marks** | 5–7 | Exam session, exam form + eligibility, hall ticket PDF, internal marks grid + workflow + Excel import |
| **3. Evaluation** | 8–9 | Script coding/masking, PDF upload, examiner allocation, OSM screen with auto-total, moderation |
| **4. Rule engine & processing** | 10–12 | Policy engine, grading (absolute + relative), grace algorithm, SGPA/CGPA, status/ATKT, batch jobs, simulator |
| **5. Verification & publication** | 13–14 | Completeness/consistency checks, anomaly service v1, approvals, scheduled publication, pre-rendering, student result portal |
| **6. Post-result services** | 15–17 | Catalogue, application + payment, scan copy, revaluation workflow, decision engine, SLA, refunds, versioned re-issue |
| **7. Documents & verification** | 18–19 | Signed PDFs with QR, verification portal, document requests, NAD export format |
| **8. Analytics & ML** | 20–21 | Dashboards, OBE reports, at-risk model + SHAP, examiner analytics |
| **9. Hardening & evaluation** | 22–23 | Security testing, load testing (k6), usability study (SUS), experiments for the paper |
| **10. Documentation & paper** | 24 | Final report, user manuals, demo video, research paper submission |

If time is short, deliver all **[P1]** features first (they alone form a complete, demonstrable system), then add [P2] features.

### 17.3 Team split (4 members — adjust names)

| Member | Primary ownership | Secondary |
|---|---|---|
| Member A (Lead / Backend) | Rule engine, result processing, post-result services | Architecture, code reviews |
| Member B (Frontend) | Student portal, OSM UI, marks grid, dashboards | i18n, accessibility |
| Member C (Backend / DevOps) | Auth, payments, documents & signing, verification, Docker/CI | Security testing |
| Member D (Data / ML) | Analytics service: anomaly detection, at-risk prediction, reports | Research paper experiments & writing |

---

## 18. Testing Strategy

| Level | Tooling | Focus |
|---|---|---|
| Unit | Jest / pytest | Rule engine (every policy option), grace algorithm, SGPA/CGPA, revaluation decision rule, hash chain |
| Property-based | fast-check / Hypothesis | Invariants: SGPA ∈ [0, 10]; grace never exceeds limits; final marks ≤ max; revaluation with Δ ≤ T1 never changes marks |
| Integration | Supertest + test DB (Testcontainers) | API + DB flows, workflow transitions, authorization (every role × every endpoint) |
| E2E | Playwright | Exam form → marks → processing → publish → revaluation → re-issued marksheet → verification |
| Load | k6 | Result-day scenario (5k VUs), processing job of 10k students |
| Security | OWASP ZAP baseline scan, dependency audit, manual IDOR tests | OWASP Top-10 |
| Data validation | Golden dataset | Compare system output with manually verified results of a past semester (anonymised) |
| Usability | SUS questionnaire, task-completion time | Students, faculty, exam staff |
| Integrity | Tamper test | Modify a ledger row / marksheet field directly in DB → verification must detect it |

**Sample test cases (Revaluation decision, T1 = 10%, M = 60):**

| O | R1 | Expected final | Reason |
|---|---|---|---|
| 22 | 26 | 22 | Δ = 4 = 6.7% ≤ 10% → retain |
| 22 | 30 | 30 | Δ = 8 = 13.3% > 10% → revise |
| 30 | 22 | 22 or 30 | Depends on `allowDecrease` |
| 20 | 35 | Senior referral | Δ = 25% > T3 (20%) |

---

## 19. Deployment Plan

| Environment | Setup |
|---|---|
| Local | Docker Compose: postgres, redis, minio, api, web, analytics, mailhog (fake SMTP) |
| Staging | Single cloud VM (4 vCPU / 8 GB) or college server; Nginx + TLS (Let's Encrypt); seeded with anonymised demo data |
| Production (future) | 2+ API instances behind load balancer, managed PostgreSQL with read replica, Redis, S3, CDN for static assets and pre-rendered results |

CI/CD (GitHub Actions): lint → unit tests → build images → integration tests → security scan → deploy to staging on `main`.

**Seed/demo data:** generate a synthetic university (3 colleges, 6 programmes, 2,000 students, 4 semesters of marks) with a Python generator so the demo and experiments never use real student data.

---

## 20. Evaluation Plan & Metrics (for the Research Paper)

| Exp. | Hypothesis | Method | Metric |
|---|---|---|---|
| E1 | H1 — processing speed & accuracy | Process the synthetic dataset (2k–20k students) with the engine vs. a spreadsheet baseline done by volunteers on a sample | Time (s), errors per 1,000 results |
| E2 | Rule-engine flexibility | Encode the revaluation/grace rules of 4–5 real universities (SPPU, DAVV, Kerala/KTU, NMIMS) as policies; run the same test cases | % of published rules expressible without code change |
| E3 | H2 — anomaly detection | Inject known errors (swapped marks, ×10 typos, lenient examiner +15%, missing components) at 1–5% rate | Precision, recall, F1 per error type |
| E4 | H3 — turnaround | Simulate 500 revaluation requests with examiner capacity; compare with the manual baseline from published timelines (30–45 days) | Median & p90 turnaround (days), SLA breach % |
| E5 | H4 — load | k6 ramp to 5k / 10k virtual users on result lookup, with and without pre-rendering | p50/p95/p99 latency, error rate, throughput |
| E6 | H5 — at-risk prediction | Synthetic + (if permitted) anonymised real data; 5-fold CV; compare LR/RF/XGBoost | Accuracy, precision, recall, F1, ROC-AUC; SHAP summary |
| E7 | Integrity | Random tampering of ledger rows/documents | Detection rate (expected 100%), verification time |
| E8 | H6 — usability | 30+ students, 10+ staff perform tasks | SUS score, task success, time on task |

Present results as tables + charts (latency vs. users, anomaly-detection PR curves, turnaround histograms, SHAP beeswarm).

---

## 21. Research Paper Blueprint

**Suggested title:**
*"MarkSure: A Configurable, Tamper-Evident and Intelligent Result Lifecycle Management Framework for Universities with Integrated Post-Result Services"* (final)

**Keywords:** see Project Identity table at the top of this document.

Alternative: *"Ordinance-as-Configuration: A Rule-Driven Architecture for University Result Processing, Revaluation and Verifiable Credentials"*

**Structure (IEEE format, 6–8 pages):**

1. **Abstract** (150–250 words) — problem, approach, 4 contributions, key results
2. **Introduction** — scale of university examinations, pain points (§2), contributions list (§4.2)
3. **Related Work** — (a) SRMS literature (§3.2), (b) commercial/OSM systems (§3.1), (c) credential verification (NAD/DigiLocker, Blockcerts, W3C Verifiable Credentials), (d) educational data mining / early warning; end with the gap table (§3.3)
4. **System Design** — architecture (§7), lifecycle model and state machines (§9)
5. **Methodology** — rule engine and policy schema (§10.1), grace and revaluation algorithms (§10.3, §10.5), anomaly detection (§10.6), integrity model (§10.7–10.8), prediction model (M16)
6. **Implementation** — stack (§15), key screens
7. **Experiments & Results** — E1–E8 (§20)
8. **Discussion** — trade-offs (hash chain vs. blockchain, relative grading fairness, ethics of prediction: used for support, never for penalties)
9. **Conclusion & Future Work** (§23)
10. **References**

**Possible venues:** IEEE conferences in India (e.g., ICCCNT, INDICON), Springer LNNS/AISC conference proceedings, or journals such as *Education and Information Technologies* (for the analytics angle). Prefer UGC-CARE / Scopus-indexed venues and avoid predatory journals.

---

## 22. Risks & Mitigation

| Risk | Impact | Mitigation |
|---|---|---|
| Scope too large for the timeline | High | Strict P1/P2/P3 priorities; P1 alone is a complete system |
| Rule variations across programmes are underestimated | High | Start with policy schema + simulator early (week 2); collect 3 real ordinances |
| No access to real data | Medium | Synthetic data generator; anonymised sample only with written permission |
| Payment / SMS / DigiLocker integrations need institutional accounts | Medium | Sandbox/test modes and mock adapters behind interfaces |
| Result-day performance | Medium | Pre-rendering + cache + load testing in Phase 9 |
| ML model bias / misuse | Medium | Use only academic features; no caste/gender features for prediction; explanations; human-in-the-loop |
| Security flaws (IDOR on results) | High | Central authorization guard + automated role × endpoint tests |
| Team member unavailability | Medium | Module ownership with a secondary owner; documented code |

---

## 23. Future Scope

1. Real OSM hardware integration (high-speed scanners) and AI-assisted evaluation for objective/short answers (suggestions only, examiner decides)
2. Handwriting OCR to pre-fill question-wise marks from paper mark-slips
3. Permissioned blockchain (Hyperledger Fabric) for multi-university credential consortium; W3C Verifiable Credentials wallet export
4. Live DigiLocker/NAD-ABC API integration after institutional registration
5. Native mobile app (React Native) with push notifications and biometric login
6. Multilingual voice assistant for result queries
7. Adaptive remedial-learning recommendations linked to the at-risk model
8. Kubernetes autoscaling and multi-region disaster recovery
9. Integration with LMS (Moodle/Canvas) for automatic internal-assessment import
10. Academic integrity analytics across sessions (detect organised malpractice patterns)

---

## 24. References & Sources Surveyed

### 24.1 University portals, ordinances and government systems

1. University of Delhi — Revaluation / Rechecking / Photocopy: https://exam.du.ac.in/exam/revaluation
2. SPPU Online Photocopy & Revaluation system (college instruction sheet): https://www.engineering.brahmavalley.com/SPPU_Exam%20Photocopy.pdf
3. University of Pune Circular No. 70 of 2011 (Ordinance 134 A & B): http://unipune.ac.in/university_files/pdf/imp_cir_college/Ordinance%20134%20AB.pdf
4. NMIMS — FAQ for new revaluation process (2025): https://www.nmims.edu/docs/2025/FAQ-for-NEW-Revaluation-process.pdf
5. IGNOU Online Re-evaluation: https://onlineservices.ignou.ac.in/reevaluation/
6. Tumkur University (Karnataka UUCMS) result & revaluation overview: https://articles.findmycollege.com/tumkur-university-result/
7. Directorate of Government Examinations, Tamil Nadu: https://en.wikipedia.org/wiki/Directorate_of_Government_Examinations
8. MDU revaluation/rechecking guide (third-party): https://www.mduiitmlearn.app/blog-details/mdu-revaluation-and-rechecking-form-is-now-live-complete-guide-2026
9. DAVV Indore — Ordinance No. 5: https://www.dauniv.ac.in/frontassets/ordinance/OrdinanceNo514112018.pdf
10. Kerala HSE revaluation refund rules: https://www.hsslive.in/2017/10/refund-of-hss-revaluation-fee.html
11. KTU revaluation fee refund order: https://ktulive-edumate.blogspot.com/2017/11/order-for-refund-of-fee-for-revaluation.html
12. National Academic Depository: https://en.wikipedia.org/wiki/National_Academic_Depository
13. GBU — NAD/ABC guide: https://gbu.edu.in/nad-abc/
14. Sanskar Educational Group — ABC ID & NAD: https://sanskareducationalgroup.ac.in/wp-content/uploads/2023/11/ABC-ID_NAD.pdf
15. DigiLocker document verification guidance: https://citizenaffairs.in/articles/use-digilocker-education-documents-safely/
16. UGC CBCS 10-point grading explained (secondary): https://openeducat.org/gradebook/india/cbcs/ and https://mycgpatopercentage.in/blog/ugc-cbcs-10-point-grading-system
   *(Before writing the paper, cite the original UGC CBCS Guidelines (2015) and the UGC Curriculum & Credit Framework for UG Programmes (2022) PDFs from ugc.gov.in instead of secondary sites.)*

### 24.2 Commercial / international systems

17. MasterSoft/IITMS University Examination System: https://www.iitms.co.in/ues.html
18. MasterSoft UAIMS: https://www.iitms.co.in/products/university-administration-and-information-management-system/
19. Databus CampusAlly EMS: https://databus.co/campusally/features/examination/
20. Eklavvya Onscreen Evaluation: https://www.eklavvya.com/onscreen-evaluation/
21. Eklavvya — Answer sheet photocopy & revaluation: https://www.eklavvya.com/blog/answer-sheet-photocopy-revaluation-process/
22. Eklavvya — Onscreen marking tools compared: https://www.eklavvya.com/blog/onscreen-marking-tools/
23. OpenEduCat Exam Management: https://openeducat.org/feature-exam-management-system/
24. CyberVidya Exam Management: https://cybervidya.net/exam-management
25. LearningSpiral — Future exam trends: https://learningspiral.co.in/the-future-of-university-management-systems-7-ways-online-exam-solutions-make-exams-faster-safer-smarter/
26. Univ. of Illinois — Banner Workflow Student Grade Change: https://answers.illinois.edu/systemoffices/page.php?id=106432
27. Montclair State — Grade Change Approval: https://www.montclair.edu/red-hawk-central/how-to-guides/grade-change-approval/
28. MSU Denver — Banner Workflow Grade Changes: https://www.msudenver.edu/wp-content/uploads/2021/07/User-Guide_Grade-Changes.pdf
29. Univ. of Pittsburgh — Grade Change Approval (PeopleSoft): https://www.registrar.pitt.edu/sites/default/files/pdf/Academic%20Center%20Grade%20Change%20Approval.pdf
30. CSU Stanislaus — Grade Change AWE: https://www.csustan.edu/sites/default/files/2023-08/grade_change_mod_bpg_dec2022.pdf
31. UMBC — Grade Change Request: https://umbc.atlassian.net/wiki/spaces/faq/pages/30754451/Grade+Change+Request

### 24.3 Academic literature

32. *Student Result Management System*, IJSREM, 2025. https://consensus.app/papers/details/aec50b022cc159faadd81c36edf9361d/
33. Hemachandiran M. P. et al., *Student Result Management System* (MERN), IJSREM, 2026. https://consensus.app/papers/details/96bc2bfe5c3150b1a79e527a57d82500/
34. A. Singh, *Student Result Management System (SRMS)*, IJRASET, 2026. https://consensus.app/papers/details/5a7138391385544cae2fe8b320979cac/
35. N. Thompson et al., *A Student Result Management System*, IJIRD, 2026. https://consensus.app/papers/details/051743e1efe15d5b86546b09bd787683/
36. P. Anusha et al., *Design and Implementation of a Web-Based Academic Result Management System Using Django*, IJARSCT, 2025. https://consensus.app/papers/details/d93f5a2ec20f5761808d2fa95a97345e/
37. A. Sowjanya, *Academic Result Management System*, IJRASET, 2026. https://consensus.app/papers/details/4faadf9da0f551bd8e7644b4254e88d0/
38. S. Sharmin et al., *API Based Course-Result Management System*, 2019. https://consensus.app/papers/details/4bf1f5b30c2a57fd9a42cb1d537d56f8/
39. U. Thakur et al., *Cloud-Based Web Application as Result Management System*, IJSREM, 2025. https://consensus.app/papers/details/65737c7b6c125906a521fcdcaf483d48/
40. T. Okebule et al., *Implementation of a Cohesive Student End Result Manager*, IJMCR, 2023. https://consensus.app/papers/details/f193b2e72aca5678a3106622a0fed105/
41. M. Yağcı, *Educational data mining: prediction of students' academic performance using machine learning algorithms*, Smart Learning Environments, 2022. https://consensus.app/papers/details/e3bb673a0fce5b7b965745f0e79b6cf6/
42. Y. Jang et al., *Practical early prediction of students' performance using machine learning and eXplainable AI*, Education and Information Technologies, 2022. https://consensus.app/papers/details/09707d3240185c1fbc88d488446f904a/
43. M. Adnan et al., *Predicting at-Risk Students at Different Percentages of Course Length for Early Intervention Using Machine Learning Models*, IEEE Access, 2021. https://consensus.app/papers/details/6b9f581540ba5194a9bdde64b9987268/
44. Y. S. Balcıoğlu et al., *Predicting academic performance of students with machine learning*, Information Development, 2023. https://consensus.app/papers/details/f782366a49b25a24894d31318aba12e5/
45. W. Zhou, *A Machine Learning-Based Early Warning System for Student Academic Performance Prediction*, 2026. https://consensus.app/papers/details/d5643925e9f557e987030c455d82e0a4/

### 24.4 Standards to cite

- OWASP Top 10 (2021) — https://owasp.org/Top10/
- W3C Verifiable Credentials Data Model — https://www.w3.org/TR/vc-data-model/
- Blockcerts open standard for blockchain credentials — https://www.blockcerts.org/
- WCAG 2.1 — https://www.w3.org/TR/WCAG21/
- Digital Personal Data Protection Act, 2023 (India)

> **Note for the paper:** Several items above are vendor pages or third-party blogs. Use them to describe *features available in the market*, but cite official ordinances, UGC documents and peer-reviewed papers for factual or numerical claims.

---

## 25. Glossary

| Term | Meaning |
|---|---|
| ABC / APAAR ID | Academic Bank of Credits / Automated Permanent Academic Account Registry — student's national academic ID |
| ATKT | Allowed To Keep Terms — promotion to next year with backlogs |
| CBCS | Choice Based Credit System |
| CIA | Continuous Internal Assessment |
| CoE | Controller of Examinations |
| CO / PO / PSO | Course / Programme / Programme-Specific Outcomes |
| ESE | End-Semester Examination |
| NAD | National Academic Depository (via DigiLocker) |
| NEP 2020 | National Education Policy 2020 |
| OBE | Outcome-Based Education |
| OSM | On-Screen Marking |
| RLE / RR | Result Late Entry / Result Reserved |
| SGPA / CGPA | Semester / Cumulative Grade Point Average |
| SLA | Service Level Agreement (time limit per workflow stage) |
| SUS | System Usability Scale |
| UFM | Unfair Means (exam malpractice) |

---

*End of MarkSure project plan — Version 1.0 (Final). Next step: freeze the P1 scope with your guide, collect 2–3 real ordinances from your university's exam section to fill the policy JSON, then start Phase 0 (SRS, wireframes, ER diagram).*
