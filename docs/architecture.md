# SehatLink System Architecture

This document mirrors **FYP Phase II SDS v1.0** and serves as the day-to-day architectural guide for all three team members.

## Repository Layout

```text
SehatLink/
├── client/                  # React 18 + TypeScript + Vite (Patient, Doctor, Admin UI)
│   └── src/
│       ├── shared/          # Design tokens, accessible components, API client, validators
│       ├── patient/         # Patient screens (US-01 implemented; hooks for US-02/03/etc.)
│       ├── doctor/          # Doctor screens (US-04 implemented; hooks for US-10/11/12/etc.)
│       └── admin/           # Admin screens (placeholder for Rana & Irtaza)
├── server/                  # Node.js + Express + TypeScript modular monolith + Outbox worker
│   ├── prisma/
│   │   ├── schema.prisma    # All 35 PostgreSQL tables & 20 enums (SDS Section 5.2)
│   │   ├── migrations/      # 0001_init SQL with GiST exclusions, CHECKs & append-only triggers
│   │   └── seed.ts          # Idempotent specializations & system_settings seed
│   ├── src/
│   │   ├── core/            # config, errors, logger (PII redaction), crypto, jwt, validation
│   │   ├── middleware/      # requestId, helmet, csrf, authenticate, rateLimiter, errorHandler, permissions.stub
│   │   ├── integrations/    # Replaceable CMP-01 adapters (sms, email, storage, captcha, stubs)
│   │   ├── repositories/    # Prisma client, MongoDB 9 Mongoose schemas, in-memory test repos
│   │   ├── modules/         # auth, doctors, booking, escrow, queue, assistant, records, reviews, admin
│   │   └── worker/          # Outbox worker & timer process entry point
│   └── tests/               # Jest unit & Supertest API tests
├── docs/                    # OpenAPI 3.1 contract, architecture guide, contributor guide
├── conductor/               # Spec-Driven Development context (SRS/SDS source of truth)
├── .github/                 # GitHub Actions CI, PR template, Issue template
└── docker-compose.yml       # Local PostgreSQL 17 + MongoDB 7 replica set
```

## Dependency Direction (Dependencies Point Downwards Only)

```text
http (routes, controllers, Zod validators)
  ↓
middleware (auth, permissions, rate limit, CSRF, errors)
  ↓
modules (service business rules — calls other modules ONLY via service interfaces)
  ↓
repositories (Prisma / PostgreSQL, Mongoose / MongoDB, InMemory for unit tests)
  + integrations (SMS, Email, Storage, CAPTCHA, Google, Payment, LLM)
  ↓
core (config, errors, logger, crypto, jwt, validation)
```

## PostgreSQL vs MongoDB Ownership Rules

1. **PostgreSQL (Primary System of Record — 35 tables):** Accounts, credentials, OTP challenges, sessions, doctors, CNIC/PMDC verification, schedules, slots, appointments, escrow payments, confirmations, disputes, prescriptions, reviews, suspensions, audit logs, outbox events, system settings.
2. **MongoDB (Secondary Dynamic Data — 9 collections):** `chat_sessions`, `chat_messages`, `queue_snapshots`, `notifications`, `doctor_updates`, `application_snapshots`, `activity_events`, `rate_limits`, `lab_tests`.
3. **Never write both databases in one step:** Use `outbox_events` in the same PostgreSQL transaction; the worker updates MongoDB and dispatches notifications asynchronously.
