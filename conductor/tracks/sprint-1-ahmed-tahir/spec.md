# Track Specification — Sprint 1 (Ahmed Tahir)

**Track ID:** `sprint-1-ahmed-tahir`
**Owner:** Ahmed Tahir (`L1F23BSSE0123`)
**Sprint:** Sprint 1 (26 SP of Ahmed Tahir's assigned scope)
**Branches:**
- `feature/US-01-patient-signup-login-with-phone`
- `feature/US-04-doctor-registration`

> **Strict Boundary:** Does NOT implement `US-02` (Irtaza Naseer), `US-03` (Rana Muhammad Ahmad), or `US-09` (Rana Muhammad Ahmad).

## US-01 — Patient Sign-Up & Login with Phone Number (OTP) [PB-01, 13 SP, High]

**User Story:** As a patient (new or returning), I want to continue with my mobile number and a one-time password so that I can sign up or log in within seconds without creating or remembering a password.

### Acceptance Criteria Checklist
- `AC-01.1` [Functional]: Accept valid Pakistani mobile (`03XX-XXXXXXX`, `+92 3XX XXXXXXX`, etc.), normalize to `+923XXXXXXXXX`, send 6-digit OTP via SMS adapter, open OTP screen showing masked number (e.g., `+92 3•• •••• 45`).
- `AC-01.2` [Validation]: Invalid mobile shows `"Enter a valid Pakistani mobile number"`, highlights field, sends no SMS.
- `AC-01.3` [Functional]: Valid OTP for new number creates `PATIENT` user with `account_status: ACTIVE`, `phone_verified_at` set, unique `patient_code` (`SL-XXXXXXX`), issues session cookies, asks once for full name (2–50 letters), opens home screen.
- `AC-01.4` [Functional]: Valid OTP for existing number issues session without creating duplicate account.
- `AC-01.5` [Validation]: 6-digit numeric OTP, 5 min expiry, single-use, max 5 wrong attempts; shows `"Incorrect code. N attempts left"`; after 5th wrong attempt invalidates OTP and blocks new requests for that number for 15 minutes.
- `AC-01.6` [Validation]: Expired (>5 min) or reused OTP rejected with `"Code expired. Request a new code"`.
- `AC-01.7` [Functional]: Resend OTP disabled 30s, max 3 resends per 15 min, each new OTP invalidates previous one.
- `AC-01.8` [Security]: >5 requests/number/hour or >20 requests/IP/hour returns HTTP 429 `"Too many attempts. Try again in N minutes"`; OTP stored only as salted hash and never logged.
- `AC-01.9` [Error Handling]: SMS failure returns `"We could not send the code. Please try again"`, logs failure without OTP, does NOT count against user's rate limits (`REL-07`).
- `AC-01.10` [Security]: Suspended account denied login with HTTP 403 `"Your account is suspended. Please contact support"` and no session issued.
- `AC-01.11` [Non-functional]: OTP verification API responds within 500 ms.
- `AC-01.12` [UI/UX]: Mobile-first screen pre-fills `+92`, numeric keypad (`inputMode="numeric"`), OTP auto-advances across 6 boxes and supports pasting full 6-digit code.

## US-04 — Doctor Registration [PB-04, 13 SP, High]

**User Story:** As a doctor, I want to register with my CNIC and PMDC registration details so that my identity and medical licence can be verified and I can start accepting patients.

### Acceptance Criteria Checklist
- `AC-04.1` [UI/UX]: Highlighted notice on Step 1: `"Your full name and date of birth must exactly match your CNIC. Details that do not match will be rejected during verification."`
- `AC-04.2` [Functional]: Four steps — Personal (full name, CNIC, DOB), Professional (PMDC number, specialization, years of experience), Contact & Security (email, OTP-verified mobile, password, confirm password), Documents (CNIC front/back images, optional PMDC certificate) — plus terms & privacy consent checkbox and progress indicator.
- `AC-04.3` [Validation]: CNIC must be 13 digits (with `XXXXX-XXXXXXX-X` dashes or plain digits), stored as digits only; else `"Enter a valid 13-digit CNIC number"`.
- `AC-04.4` [Validation]: DOB must be real past date and age ≥ 22; else `"Enter a valid date of birth as shown on your CNIC"`.
- `AC-04.5` [Validation]: Full name 3–60 chars (letters, spaces, dots, hyphens, apostrophes); else `"Enter your name exactly as on your CNIC"`.
- `AC-04.6` [Validation]: PMDC registration number 3–15 alphanumeric (hyphen allowed), unique on platform.
- `AC-04.7` [Validation]: Password 8–64 chars with uppercase, lowercase, digit, special char, not common password, does not contain email or name.
- `AC-04.8` [Functional]: Mobile number verified via 6-digit OTP (5 min, single-use, max 5 attempts) before submit; email receives 24-hour single-use verification link.
- `AC-04.9` [Functional]: Only JPG, PNG, PDF ≤ 5 MB accepted (verified by MIME + binary magic bytes), preview shown, unreadable/oversized rejected with clear message.
- `AC-04.10` [Functional]: Account created with status `PENDING_VERIFICATION`, message `"Application submitted. We will verify your CNIC and PMDC details within 3 working days"`, confirmation email sent, hidden from public search.
- `AC-04.11` [Error Handling]: Duplicate CNIC/PMDC/email/phone returns HTTP 409 naming the exact duplicate field (`"This CNIC is already registered"`, etc.); UI preserves all entered data except password & confirm password.
- `AC-04.12` [Security]: Password hashed with bcrypt; CNIC encrypted with AES-256-GCM (+ HMAC-SHA256 hash for dedup); uploaded files encrypted in private storage reachable only by admins; CNIC displayed masked (`XXXXX-XXXXXXX-1`).
- `AC-04.13` [Security]: >5 registration attempts per IP per hour blocked; bot protection (CAPTCHA) shown and required after 3 failed attempts.
- `AC-04.14` [Non-functional]: Validation runs both in browser and on server; every step response returns within 500 ms.
