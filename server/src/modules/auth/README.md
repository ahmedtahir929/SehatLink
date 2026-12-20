# Identity & Access Module (`EP-01`)

## Implemented in Sprint 1 (Ahmed Tahir)
- **`US-01` (PB-01, 13 SP):** Patient Sign-Up & Login with Phone Number (OTP)
  - `POST /api/v1/auth/otp/request`
  - `POST /api/v1/auth/otp/verify`
  - `POST /api/v1/auth/patient/name` (authenticated + CSRF)
  - `GET /api/v1/auth/me` (authenticated)

## Reserved Hook Points for Teammates
- **`US-02`** — Irtaza Naseer (`feature/US-02-patient-continue-with-google`): `POST /api/v1/auth/google`
- **`US-03`** — Rana Muhammad Ahmad (`feature/US-03-phone-number-verification-to-activate`): `POST /api/v1/auth/phone/verify`
- **`US-05`** — Rana Muhammad Ahmad (`feature/US-05-doctor-administrator-login`): `POST /api/v1/auth/staff/login`, `/staff/step-up`
- **`US-06`** — Irtaza Naseer (`feature/US-06-session-management-logout`): `POST /api/v1/auth/refresh`, `/logout`
- **`US-07`** — Rana Muhammad Ahmad (`feature/US-07-password-reset-for-doctor-administrator`): `POST /api/v1/auth/password/*`
