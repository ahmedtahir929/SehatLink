# SehatLink — Doctor Patient Application

> **University of Central Punjab — BSSE Final Year Project (`F26SE056`)**
> **Product Owner (Advisor):** Hafiza Maria Kiran
> **Current Phase:** Sprint 1 (Foundation & Core Authentication) — Architecture Ready for Team Contribution

SehatLink is a bilingual (English LTR / Urdu RTL) doctor–patient appointment platform built around **four core differentiators** missing from existing Pakistani platforms (Marham, Oladoc):

1. **Conversational AI Specialist Discovery & Medication Q&A** (`EP-04`) with safety guardrails and red-flag triage.
2. **Compound Natural-Language Doctor Search & Inline Booking** (`EP-05`) — e.g., *"Find me a nearby pediatrician charging around PKR 2,000 and available at 4 PM"*.
3. **Real-Time Queue & Wait-Time Tracking** (`EP-06`) inspired by ride-hailing apps (inDrive) with live Socket.IO updates (<5s latency).
4. **Dual-Confirmation Escrow-Style Payments** (`EP-07`) — funds are held (`HELD`) and released (`RELEASED`) only after **both** patient and doctor confirm the consultation took place.

---

## Architecture Overview

SehatLink uses a **three-tier layered modular monolith** (per Phase II SDS v1.0) with a hybrid **PostgreSQL + MongoDB** data tier and a separate **outbox worker** process.

```mermaid
flowchart LR
    Client["React Web Client\n(Vite + TypeScript)\nPatient / Doctor / Admin"]
    API["Express REST API\n+ Socket.IO\n(Modular Monolith)"]
    Worker["Outbox Worker\n& Timers"]
    PG[("PostgreSQL 17+\n(Prisma, 35 Tables)\nSystem of Record")]
    MG[("MongoDB 7+\n(Mongoose, 9 Collections)\nDynamic Data & TTL")]
    Vault[("Private Encrypted Vault\n(AES-256-GCM)\nS3 in Prod / Local in Dev")]
    Ext["External Adapters (CMP-01)\nSMS · Email · Google · Maps\nLLM · Payment Gateway · CAPTCHA"]

    Client -->|"HTTPS / JSON + WSS"| API
    API --> PG
    API --> MG
    API --> Vault
    API --> Ext
    PG -->|"outbox_events"| Worker
    Worker --> MG
    Worker --> Ext
```

- **PostgreSQL (System of Record):** 35 normalized tables & 20 enums (`users`, `staff_credentials`, `otp_codes`, `sessions`, `patients`, `doctors`, `doctor_applications`, `doctor_documents`, `slots`, `appointments`, `payments`, `payment_state_history`, `prescriptions`, `reviews`, `audit_logs`, `outbox_events`, etc.) with GiST exclusion constraints, partial unique indexes, CHECK constraints, and append-only triggers.
- **MongoDB (Dynamic Data):** 9 collections (`chat_sessions`, `chat_messages`, `queue_snapshots`, `notifications`, `doctor_updates`, `application_snapshots`, `activity_events`, `rate_limits`, `lab_tests`) with automatic TTL indexes.
- **Replaceable Adapters (`CMP-01`):** Every external service (SMS, Email, Storage, CAPTCHA, Google Identity, LLM, Payment Gateway) sits behind a TypeScript interface in `server/src/integrations/`.

---

## Team Roster & Strict Ownership Matrix

| Member | Reg# | Role | Assigned SP |
| :--- | :--- | :--- | :---: |
| **Ahmed Tahir** | L1F23BSSE0123 | Scrum Master (S1), Backend Architect, PostgreSQL/MongoDB Schema & Escrow Payment Lead | **95 SP** |
| **Rana Muhammad Ahmad** | L1F23BSSE0112 | Conversational AI / LLM Integration Lead & Full-Stack Developer | **92 SP** |
| **Irtaza Naseer** | L1F23BSSE0178 | Frontend Lead (React Web/Mobile UI), Live Queue Tracking & Google Maps API | **89 SP** |

### Sprint 1 Status

| Story | Title | SP | Assignee | Branch | Status |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **US-01** | Patient Sign-Up & Login with Phone Number (OTP) | 13 | **Ahmed Tahir** | `feature/US-01-patient-signup-login-with-phone` | Implemented |
| **US-02** | Patient Continue with Google | 8 | Irtaza Naseer | `feature/US-02-patient-continue-with-google` | Ready for teammate |
| **US-03** | Phone Number Verification Gate | 8 | Rana Muhammad Ahmad | `feature/US-03-phone-number-verification-to-activate` | Ready for teammate |
| **US-04** | Doctor Registration (CNIC, PMDC, OTP, Vault, CAPTCHA) | 13 | **Ahmed Tahir** | `feature/US-04-doctor-registration` | Implemented |
| **US-09** | Role-Based Access Control Matrix | 8 | Rana Muhammad Ahmad | `feature/US-09-rolebased-access-control` | Ready for teammate |

> **Full 42-story backlog (Sprints 1–6, 276 SP):** See [conductor/product.md](conductor/product.md).

---

## Quick Start

### Prerequisites
- Node.js `>= 20.x` (tested on Node `24.x`)
- Docker Desktop (for local PostgreSQL 17 & MongoDB 7 replica set; **optional** for unit/API tests)

### 1. Environment & Databases
```bash
git clone <YOUR_GITHUB_REPO_URL>
cd SehatLink
git checkout develop

cp server/.env.example server/.env
cp client/.env.example client/.env

docker compose up -d
```

### 2. Install, Migrate & Seed
```bash
npm run install:all
npm run db:generate
npm run db:migrate
npm run db:seed
```

### 3. Run Development Servers
```bash
npm run dev:server   # Express API on http://localhost:5000
npm run dev:client   # React + Vite on http://localhost:5173
```

### 4. Quality Gates & Tests (No Docker Required)
```bash
npm run db:validate     # Validate Prisma schema (35 tables, 20 enums)
npm run lint            # ESLint across /server and /client
npm run typecheck       # Strict TypeScript check across /server and /client
npm run test:coverage   # Jest + Supertest coverage (/server) + Vitest RTL (/client)
npm run build           # Production builds for /server and /client
```

---

## Security & OWASP Compliance Matrix

| Requirement | Implementation |
| :--- | :--- |
| **SEC-01** Passwords | Salted bcrypt (`bcryptjs`), never stored or logged in plaintext |
| **SEC-02** Sessions & Cookies | 1h JWT access token + 7d refresh token in `HttpOnly`, `Secure` (prod), `SameSite=Lax` cookies; double-submit CSRF header on authenticated mutations |
| **SEC-04** OWASP Top 10 | Helmet security headers, strict CORS allowlist, Zod input validation, parameterized Prisma queries, rate limiting, binary magic-byte upload checks |
| **SEC-06** OTP (NIST SP 800-63B) | 6-digit CSPRNG, 5-min expiry, single-use, 5 wrong attempts (15-min lock), per-OTP salted scrypt hash, max 5/number/hr & 20/IP/hr, 30s resend cooldown (max 3/15m), failed SMS not counted (`REL-07`) |
| **SEC-08** CNIC & Documents | CNIC encrypted with **AES-256-GCM** + **HMAC-SHA256** hash for duplicate detection without decryption; private encrypted file vault (never public URLs); masked display (`XXXXX-XXXXXXX-1`) |
| **PRV-03** Privacy & Logging | Structured Pino logger auto-redacts passwords, OTPs, CNICs, tokens & cookies; explicit terms/privacy consent recorded at doctor registration |
| **MNT-01 / MNT-02** | Strict ESLint + modular architecture + ≥ 70% coverage gate + OpenAPI 3.1 contract in [`docs/openapi.yaml`](docs/openapi.yaml) |

---

## Project Context Index (for Team & AI Agents)

- **Conductor Handshake:** [`conductor/index.md`](conductor/index.md)
- **Product Vision & All 42 User Stories:** [`conductor/product.md`](conductor/product.md)
- **UI/UX Guidelines & Trust Notices:** [`conductor/product-guidelines.md`](conductor/product-guidelines.md)
- **Tech Stack & DB Division:** [`conductor/tech-stack.md`](conductor/tech-stack.md)
- **Gitflow, TDD & OWASP Workflow:** [`conductor/workflow.md`](conductor/workflow.md)
- **Sprint 1 Track Spec (Ahmed Tahir):** [`conductor/tracks/sprint-1-ahmed-tahir/spec.md`](conductor/tracks/sprint-1-ahmed-tahir/spec.md)
- **Architecture Reference:** [`docs/architecture.md`](docs/architecture.md)
- **Teammate Onboarding Guide:** [`docs/CONTRIBUTING.md`](docs/CONTRIBUTING.md)
- **OpenAPI 3.1 Contract:** [`docs/openapi.yaml`](docs/openapi.yaml)

---

## GitHub Push Checklist

```bash
git remote add origin https://github.com/<your-org-or-user>/SehatLink.git
git push -u origin main
git push -u origin develop
git push -u origin feature/US-01-patient-signup-login-with-phone
git push -u origin feature/US-04-doctor-registration
```
Recommended GitHub Branch Protection Rules (for `main` and `develop`): require pull requests, require 1 approving review, require passing `SehatLink CI` checks, disable direct pushes.
