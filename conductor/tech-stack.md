# SehatLink — Technology Stack & Architecture

> Aligned with FYP Phase II SDS v1.0 (20/12/2026) — Three-Tier Layered Modular Monolith with Dual-Database Persistence.

## Architecture Style

**Three-tier client–server system** with a **layered modular monolith** backend and a separate **outbox worker** process from the same codebase:

```text
React Web Client (Vite + TS, Firebase Hosting)
   │ HTTPS / JSON (REST /api/v1) + WSS (Socket.IO)
   ▼
Node.js / Express / TypeScript API (AWS ECS)
   ├── HTTP Layer (routes, controllers, Zod validators)
   ├── Middleware (requestId, Helmet, CORS, CSRF, rate limit, auth, permissions, error handler)
   ├── Business Modules (controller → service → repository)
   │     ├── auth (Identity & Access — EP-01)
   │     ├── doctors (Doctor & Verification — EP-02)
   │     ├── booking (Search & Booking — EP-03)
   │     ├── escrow (Escrow Payment — EP-07)
   │     ├── queue (Real-Time Queue — EP-06)
   │     ├── assistant (AI Assistant — EP-04, EP-05, EP-12)
   │     ├── records (Medical Records — EP-09)
   │     ├── reviews (Reviews & Accountability — EP-08)
   │     └── admin (Administration — EP-10)
   ├── Integration Adapters (CMP-01 replaceable wrappers: SMS, Email, Storage, CAPTCHA, Google, Payment, LLM)
   ├── Outbox Worker & Timers (worker entry point)
   └── Data Access Layer
         ├── PostgreSQL 17+ (Prisma ORM) — PRIMARY System of Record (35 tables, 20 enums)
         ├── MongoDB 7+ (Mongoose ODM) — SECONDARY Dynamic Data (9 collections with TTL indexes)
         └── Private Encrypted File Storage (AES-256-GCM; local private vault in dev, Amazon S3 in prod)
```

## Database Division Rules (SDS Section 1.1.1)

1. **Every fact has one owner:** PostgreSQL owns identity, doctors, CNIC/PMDC verification, schedules, slots, appointments, escrow payments, confirmations, disputes, prescriptions, reviews, suspensions, audit logs, and outbox events.
2. **Only UUID identifiers cross databases:** MongoDB stores PostgreSQL UUIDs and re-reads authoritative data from PostgreSQL when needed.
3. **No dual-database transaction:** State changes write an event to `outbox_events` in the same PostgreSQL transaction; the worker updates MongoDB (`queue_snapshots`, `notifications`) and dispatches external notifications asynchronously.

## Technology Breakdown

| Layer | Technology | Version / Notes |
| :--- | :--- | :--- |
| Runtime | Node.js | 24.x (LTS-compatible >=20) |
| Language | TypeScript | ~6.0.3 (`strict: true`, `noUncheckedIndexedAccess: true`, `moduleResolution: NodeNext` on server, `bundler` on client) |
| Backend Framework | Express.js | 5.x REST `/api/v1`, JSON |
| Primary DB / ORM | PostgreSQL 17+ & Prisma | Prisma 7.10.1 (`prisma.config.ts` + `@prisma/adapter-pg`), 35 tables, 20 enums, GiST exclusion constraints, partial unique indexes, append-only triggers |
| Secondary DB / ODM | MongoDB 7+ & Mongoose | Mongoose 9.13.6, 9 collections, JSON schema validators, TTL indexes, Replica Set for Socket.IO adapter |
| Real-Time | Socket.IO | 4.8.x; private rooms per user/appointment; MongoDB adapter in multi-instance prod |
| Validation | Zod v4 + bespoke domain validators | Zod 4.6.x; shared rules enforced both client-side and server-side |
| Authentication & Crypto | `bcryptjs` v3, `jsonwebtoken`, Node `crypto` | bcrypt salted password hashes; scrypt per-OTP salted hashes; AES-256-GCM for CNIC & private docs; HMAC-SHA256 for CNIC deduplication; SHA-256 for refresh/email tokens; native `crypto.randomUUID()` |
| Security Middleware | `helmet` v9, `cors`, `cookie-parser`, custom CSRF double-submit, Mongo/memory rate limiter | OWASP Top 10 & NIST SP 800-63B compliant |
| Logging | `pino` v10, `pino-http` v11 | Structured JSON logs with request ID, anonymized user ID, automatic PII/secret redaction |
| Frontend Framework | React 19 + React Router v7 | Bundled with Vite 8 |
| Frontend Testing | Vitest 5 + React Testing Library + `user-event` + `jsdom` 31 | Component & interaction tests |
| Backend Testing | Jest 30 + `ts-jest` + Supertest | Unit + API tests (target ≥80% coverage, CI gate ≥70%); deterministic in-memory repositories allow offline test runs without Docker |
| Linting | ESLint v10 (flat config) + `typescript-eslint` v8 | Zero-error CI check |
| API Contract | OpenAPI 3.1 (`docs/openapi.yaml`) | Per `MNT-02` |
| Containers & CI | Docker Compose + GitHub Actions | Local PostgreSQL 17 + MongoDB 7 replica set; PR checks for lint, typecheck, prisma validate, tests, coverage, build |
| Deployment Targets | AWS ECS (API + Worker), RDS PostgreSQL, S3 (private), MongoDB Atlas, Firebase Hosting | Planned per SDS Section 11 |

## Key Design Decisions & Deviations

- **2026-12-20 — `bcryptjs` selected over native `bcrypt`:** Pure JS bcryptjs guarantees identical salted `$2a$`/`$2b$` bcrypt hash format and strength with zero native `node-gyp` build failures on Windows developer machines and Linux containers.
- **2026-12-20 — Dual repository implementation (Prisma + In-Memory):** Every module service accepts a repository interface (`AuthRepository`, `DoctorRegistrationRepository`) with a real Prisma PostgreSQL implementation for runtime and a deterministic in-memory implementation for fast offline Jest/Supertest suites (Docker daemon is optional for unit/API testing; PostgreSQL SQL migration constraints verified separately against PostgreSQL 17+ in Docker/CI).
- **2026-12-20 — Dependency security & TypeScript 6.0 upgrade:** Upgraded server & client to TypeScript ~6.0.3 (`module`/`moduleResolution: NodeNext`, removed deprecated `esModuleInterop`), Express 5, Prisma 7.10.1 (`prisma.config.ts` + `@prisma/adapter-pg`), Mongoose 9.13.6, Zod 4.6.7, Helmet 9, Pino 10, Jest 30, ESLint 10, React 19, React Router 7, Vite 8, Vitest 5, and replaced `uuid` with native `crypto.randomUUID()`. Eliminated all client vulnerabilities (0 total) and all critical/runtime app vulnerabilities on server (only remaining advisory is transitive `effect` inside the `prisma` CLI dev/config dependency).
