# Doctor & Verification Module (`EP-02`)

## Implemented in Sprint 1 (Ahmed Tahir)
- **`US-04` (PB-04, 13 SP):** 4-step Doctor Registration with CNIC, PMDC, OTP, email verify link, AES-256-GCM encrypted CNIC & private document vault, IP rate limit & CAPTCHA
  - `GET /api/v1/specializations`
  - `POST /api/v1/doctors/register/validate-step`
  - `POST /api/v1/doctors/register/verify-phone`
  - `POST /api/v1/doctors/register` (multipart)
  - `POST /api/v1/doctors/email/verify`

## Reserved Hook Points for Sprint 2+
- **`US-10`** — Irtaza Naseer (`feature/US-10-doctor-verification-status-resubmission`)
- **`US-11`** — Irtaza Naseer (`feature/US-11-doctor-profile`)
- **`US-12`** — Ahmed Tahir (`feature/US-12-doctor-schedule-setup`)
- **`US-13`** — Irtaza Naseer (`feature/US-13-professional-updates`)
