# Implementation Plan — Sprint 1 (Ahmed Tahir)

## Phase 1: Base Architecture & Database Schema (`main` → `develop`)
- [x] Initialize Git repository on `main` and create `conductor/` SDD context
- [x] Scaffold monorepo root (`package.json`, `docker-compose.yml`, `.github/workflows/ci.yml`, PR/issue templates, `/docs`, `README.md`)
- [x] Define complete PostgreSQL schema (35 tables, 20 enums, constraints, append-only triggers) & seed script in `server/prisma/`
- [x] Define complete MongoDB Mongoose collections (9 collections with TTL indexes) in `server/src/repositories/mongo/`
- [x] Implement server core (`config`, `errors`, `logger`, `crypto`, `jwt`, `validation`), middleware, integration adapters, and teammate stubs
- [x] Scaffold React client shared design tokens, accessible components, API client, and browser validators

## Phase 2: US-01 — Patient Sign-Up & Login with Phone Number (OTP) (`feature/US-01-patient-signup-login-with-phone`)
- [x] Implement `AuthRepository` interface + Prisma & In-Memory implementations
- [x] Implement `AuthService` (`requestOtp`, `verifyPatientLoginOtp`, `setInitialPatientName`, `getCurrentUser`) with NIST SP 800-63B rules
- [x] Implement Express routes & controllers (`/auth/otp/request`, `/auth/otp/verify`, `/auth/patient/name`, `/auth/me`)
- [x] Implement React `OtpInput`, `PatientLoginPage`, and `PatientHomePage` (SDS Figure 41)
- [x] Write & pass unit tests (`us01-phone-otp.test.ts`), API tests (`us01-patient-auth.api.test.ts`), and component tests (`PatientLoginPage.test.tsx`)
- [x] Merge `feature/US-01-patient-signup-login-with-phone` into `develop`

## Phase 3: US-04 — Doctor Registration (`feature/US-04-doctor-registration`)
- [x] Implement `DoctorRegistrationRepository` interface + Prisma & In-Memory implementations
- [x] Implement `DoctorRegistrationService` (`listSpecializations`, `validateStep`, `verifyDoctorPhoneOtp`, `registerDoctor`, `verifyDoctorEmail`)
- [x] Implement Multer v2 upload route, IP rate limiter + CAPTCHA trigger, AES-256-GCM encrypted vault storage, email verification token
- [x] Implement React `DocumentUploadField` and 4-step `DoctorRegistrationPage` (SDS Figure 47)
- [x] Write & pass unit tests (`us04-doctor-validation.test.ts`), API tests (`us04-doctor-registration.api.test.ts`), and component tests (`DoctorRegistrationPage.test.tsx`)
- [x] Merge `feature/US-04-doctor-registration` into `develop`

## Phase 4: Verification & Handoff
- [x] Verify Prisma schema, ESLint, TypeScript, Jest coverage (83.14% stmts / 83.26% lines), Vitest RTL (5/5), production builds on `develop`
- [x] Update `conductor/tracks.md` & `plan.md`; verify clean Git tree and all branches ready for GitHub push
