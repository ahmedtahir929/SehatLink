# Contributing to SehatLink (F26SE056)

Welcome, **Rana Muhammad Ahmad** and **Irtaza Naseer**! This guide lets you pull the repo, boot the stack, and start contributing your assigned user stories without conflicts.

## 1. Local Setup

```bash
git clone <YOUR_GITHUB_REPO_URL>
cd SehatLink
git checkout develop

# Copy env template (generate strong random values for real environments)
cp server/.env.example server/.env
cp client/.env.example client/.env

# Start PostgreSQL 17 & MongoDB 7 (replica set rs0)
docker compose up -d

# Install dependencies
npm run install:all

# Generate Prisma Client, apply migrations & seed specializations
npm run db:generate
npm run db:migrate
npm run db:seed

# Start dev servers (two terminals)
npm run dev:server
npm run dev:client
```

> **Running tests offline (no Docker needed):** `npm test` uses deterministic in-memory repositories for fast Jest/Supertest & Vitest execution.

## 2. Gitflow Workflow (Strict)

1. Always branch from `develop`:
   ```bash
   git checkout develop
   git pull origin develop
   git checkout -b feature/US-<id>-<short-name>
   ```
2. Use Conventional Commits with your story ID:
   ```bash
   git commit -m "feat(auth): US-02 verify Google ID token on server"
   git commit -m "test(auth): US-02 add mocked Google token unit tests"
   ```
3. Push your branch and open a Pull Request into **`develop`**.
4. CI must be green (`lint`, `typecheck`, `prisma:validate`, `test:coverage` ≥ 70%, `build`) + **1 teammate approval** (first review within 1 working day).
5. Squash-merge into `develop` and delete the feature branch. After Sprint Review, `develop` merges into `main` and gets tagged (`v0.1.0`…`v1.0.0`).

## 3. Where Your Sprint 1 Branches Plug In

| Teammate | Story | Branch Name | Exact Hook Points |
| :--- | :--- | :--- | :--- |
| **Irtaza Naseer** | US-02 (Google Sign-In) | `feature/US-02-patient-continue-with-google` | `server/src/integrations/stubs/googleAuth.interface.ts`, `server/src/modules/auth/`, `client/src/patient/PatientLoginPage.tsx` (`TODO(US-02)` marker) |
| **Rana Muhammad Ahmad** | US-03 (Phone Verification Gate) | `feature/US-03-phone-number-verification-to-activate` | `server/src/modules/auth/` (reuse `AuthService.requestOtp` with `purpose: 'PHONE_VERIFY'`), `server/src/middleware/permissions.stub.ts` |
| **Rana Muhammad Ahmad** | US-09 (RBAC Matrix) | `feature/US-09-rolebased-access-control` | Replace/implement `server/src/middleware/permissions.stub.ts` using SDS Table 9 matrix |

## 4. Quality & Security Expectations
- Never commit `.env`, API keys, or real CNICs/phone numbers.
- Never log raw OTPs, passwords, CNICs, or tokens — always use `core/logger.ts`.
- Check every new endpoint into `docs/openapi.yaml`.
