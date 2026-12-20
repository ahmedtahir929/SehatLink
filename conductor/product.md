# SehatLink — Product Definition

> **Group ID:** F26SE056 | **Institution:** University of Central Punjab (BSSE Final Year Project)
> **Product Owner (Advisor):** Hafiza Maria Kiran
> **Sources of Truth:** FYP Phase I SRS v1.2 (02/12/2026) & FYP Phase II SDS v1.0 (20/12/2026)

## Vision & Problem Statement

Access to timely, reliable outpatient healthcare in Pakistan suffers from four structural gaps unresolved by existing directories (Marham, Oladoc):

1. **Static rather than conversational specialist discovery** — Marham's symptom tool is a static directory; Oladoc's AI coach (Zoya) focuses on fitness/wellness rather than clinical triage-to-booking.
2. **Absence of compound natural-language search & inline booking** — Patients cannot type `"find me a nearby pediatrician charging around PKR 2000 and available at 4 PM"` and book directly inside the chat.
3. **Zero real-time queue & wait-time transparency** — No live token position or dynamic wait-time tracking after booking (modeled after ride-hailing apps such as inDrive).
4. **Lack of verified escrow payment protection** — No dual-confirmation escrow holding advance consultation fees until both patient and doctor confirm the consultation took place.

**SehatLink** resolves all four gaps in a responsive, bilingual (English LTR / Urdu RTL) web application for Patients, Doctors, and Administrators.

## Core Objectives

- **Objective 1 (Conversational AI Discovery):** Reduce average doctor discovery and booking time to under 90 seconds via dual-mode AI assistance (symptom-to-specialist guidance & compound NL search with inline booking).
- **Objective 2 (Live Queue Transparency):** Decrease clinic waiting room congestion via real-time token tracking and dynamic estimated wait-time updates (<5s latency).
- **Objective 3 (Escrow Financial Trust & EHR Continuity):** Eliminate payment disputes through a dual-confirmation escrow state machine (`HELD`, `RELEASED`, `REFUNDED`, `DISPUTED`) while maintaining longitudinal electronic patient records under a unique Patient ID (`SL-XXXXXXX`).
- **Objective 4 (Inclusive Bilingual Accessibility):** Responsive React web interface supporting English (LTR) and Urdu (RTL) alongside Google Maps clinic navigation.

## Target Users & Primary Actors

- **Patients (aged 18–50, urban/semi-urban Pakistan — Lahore, Islamabad, Karachi, Multan):** Sign in via phone OTP (Active) or Google Sign-In (Limited until phone verified); search doctors, chat with AI, book, pay into escrow, track live queue, view continuous records, rate doctors.
- **Doctors (PMDC-registered & CNIC-verified):** Register with 4-step form (CNIC + PMDC + OTP + encrypted docs), verified by Admin before appearing publicly; manage profile, schedule, live queue, confirm consultations, write prescriptions, view treated patient history.
- **Administrators:** Verify doctor identity/license via checklist & audit-logged document viewer, manage users/suspensions, moderate reports, monitor escrow ledger & resolve disputes, view KPI dashboard.
- **External Actors (wrapped behind replaceable adapters per `CMP-01`):** SMS Gateway, Email Service, Google Identity (OAuth 2.0), Google Maps API, LLM API, Payment Gateway (sandbox).

## Team Roster & Strict Ownership Rules

| Member | Reg# | Role | Total Assigned SP |
| :--- | :--- | :--- | :---: |
| **Ahmed Tahir** | L1F23BSSE0123 | Scrum Master (Sprint 1), Backend System Architect (Node.js/Express), PostgreSQL & MongoDB Schema & Escrow Payment Workflow Lead | **95 SP** |
| **Rana Muhammad Ahmad** | L1F23BSSE0112 | Conversational AI / LLM Integration Lead & Full-Stack Developer | **92 SP** |
| **Irtaza Naseer** | L1F23BSSE0178 | Frontend Lead (React Cross-Platform Web & Mobile UI), Real-Time Queue Tracking & Google Maps API Integration | **89 SP** |

> **Strict Ownership Rule:** Automated or individual feature branches MUST only implement user stories assigned to that developer. Teammates' modules are scaffolded strictly as folder boundaries, READMEs, and type-only interface stubs.

## Epics (`EP-01` to `EP-12`)

| Epic ID | Name | Summary |
| :--- | :--- | :--- |
| EP-01 | User Management & Authentication | Phone OTP login, Google Sign-In (Limited), phone-verification gate, 4-step doctor registration, staff login, sessions, password reset, patient profile, RBAC matrix |
| EP-02 | Doctor Profile & Schedule Management | Verification status/resubmission, public profile, dynamic 30-day slot generator, professional updates, past patients list |
| EP-03 | Doctor Browsing & Appointment Management | Multi-filter search, Google Maps nearby search, atomic booking with 10-min hold, reschedule/cancel, Personal Doctor shortcut, notifications |
| EP-04 | AI Symptom-to-Specialist Advisor & Medication Q&A | Streaming chat interface, symptom triage with red-flag safety filter, medication Q&A with disclaimers |
| EP-05 | Conversational Doctor Search & In-Chat Booking | Compound NL query parsing (Asia/Karachi), inline bookable doctor cards |
| EP-06 | Real-Time Queue & Wait-Time Tracking | Doctor queue controls (start/finish/no-show), live Socket.IO position & approximate wait |
| EP-07 | Verified Escrow-Style Payment | Pay & hold with idempotency, dual-confirmation release, refunds & disputes |
| EP-08 | Reviews, Ratings & Doctor Accountability | Patient-to-doctor reviews, private doctor-to-patient ratings, automatic suspension (<2.5 avg over 20 ratings) |
| EP-09 | Patient Records & Prescriptions | Consultation notes & digital prescription PDF, longitudinal patient history, 30-day treating doctor access |
| EP-10 | Administration & Doctor Verification | CNIC/PMDC verification queue & checklist, user management, escrow ledger & dispute resolution, KPI dashboard |
| EP-11 | Bilingual Interface (English & Urdu) | i18n switcher with full RTL layout mirroring |
| EP-12 | Lab Test Search & Booking (Stretch Goal) | Extend NL assistant to find nearby affordable lab tests |

## Product Backlog & Assignment Matrix (42 Stories, 276 SP)

| Story | PB | Sprint | SP | Priority | Assignee | Git Branch |
| :--- | :--- | :---: | :---: | :---: | :--- | :--- |
| US-01 | PB-01 | 1 | 13 | High | **Ahmed Tahir** | `feature/US-01-patient-signup-login-with-phone` |
| US-02 | PB-02 | 1 | 8 | High | Irtaza Naseer | `feature/US-02-patient-continue-with-google` |
| US-03 | PB-03 | 1 | 8 | High | Rana Muhammad Ahmad | `feature/US-03-phone-number-verification-to-activate` |
| US-04 | PB-04 | 1 | 13 | High | **Ahmed Tahir** | `feature/US-04-doctor-registration` |
| US-09 | PB-09 | 1 | 8 | High | Rana Muhammad Ahmad | `feature/US-09-rolebased-access-control` |
| US-05 | PB-05 | 2 | 8 | High | Rana Muhammad Ahmad | `feature/US-05-doctor-administrator-login` |
| US-06 | PB-06 | 2 | 5 | Medium | Irtaza Naseer | `feature/US-06-session-management-logout` |
| US-07 | PB-07 | 2 | 3 | Medium | Rana Muhammad Ahmad | `feature/US-07-password-reset-for-doctor-administrator` |
| US-08 | PB-08 | 2 | 3 | Medium | Irtaza Naseer | `feature/US-08-patient-profile-management` |
| US-10 | PB-10 | 2 | 3 | Medium | Irtaza Naseer | `feature/US-10-doctor-verification-status-resubmission` |
| US-11 | PB-11 | 2 | 8 | High | Irtaza Naseer | `feature/US-11-doctor-profile` |
| US-12 | PB-12 | 2 | 8 | High | **Ahmed Tahir** | `feature/US-12-doctor-schedule-setup` |
| US-13 | PB-13 | 2 | 2 | Low | Irtaza Naseer | `feature/US-13-professional-updates` |
| US-15 | PB-15 | 2 | 8 | High | Rana Muhammad Ahmad | `feature/US-15-verify-doctor-identity-licence` |
| US-16 | PB-16 | 2 | 3 | Medium | Rana Muhammad Ahmad | `feature/US-16-manage-users-suspensions` |
| US-14 | PB-14 | 3 | 3 | Medium | **Ahmed Tahir** | `feature/US-14-past-patients-list` |
| US-17 | PB-17 | 3 | 8 | High | Irtaza Naseer | `feature/US-17-browse-search-doctors` |
| US-18 | PB-18 | 3 | 3 | Medium | Irtaza Naseer | `feature/US-18-clinic-location-map` |
| US-19 | PB-19 | 3 | 13 | High | **Ahmed Tahir** | `feature/US-19-book-appointment` |
| US-20 | PB-20 | 3 | 5 | Medium | Rana Muhammad Ahmad | `feature/US-20-reschedule-cancel-appointment` |
| US-21 | PB-21 | 3 | 1 | Low | Irtaza Naseer | `feature/US-21-personal-doctor-shortcut` |
| US-22 | PB-22 | 3 | 3 | Medium | Rana Muhammad Ahmad | `feature/US-22-appointment-notifications` |
| US-23 | PB-23 | 3 | 13 | High | **Ahmed Tahir** | `feature/US-23-pay-hold-consultation-fee` |
| US-24 | PB-24 | 4 | 13 | High | **Ahmed Tahir** | `feature/US-24-dual-confirmation-payment-release` |
| US-25 | PB-25 | 4 | 5 | Medium | Rana Muhammad Ahmad | `feature/US-25-refunds-disputes` |
| US-26 | PB-26 | 4 | 8 | High | Rana Muhammad Ahmad | `feature/US-26-doctor-queue-management` |
| US-27 | PB-27 | 4 | 13 | High | Irtaza Naseer | `feature/US-27-live-queue-wait-time` |
| US-28 | PB-28 | 4 | 8 | High | Irtaza Naseer | `feature/US-28-ai-chat-interface` |
| US-36 | PB-36 | 4 | 3 | Medium | Irtaza Naseer | `feature/US-36-rate-review-doctor` |
| US-37 | PB-37 | 4 | 1 | Low | Irtaza Naseer | `feature/US-37-doctor-rates-patient` |
| US-29 | PB-29 | 5 | 13 | High | Rana Muhammad Ahmad | `feature/US-29-symptomtospecialist-advisor` |
| US-30 | PB-30 | 5 | 5 | Medium | Rana Muhammad Ahmad | `feature/US-30-medication-q-a` |
| US-31 | PB-31 | 5 | 13 | High | Rana Muhammad Ahmad | `feature/US-31-compound-query-parsing` |
| US-32 | PB-32 | 5 | 8 | High | Irtaza Naseer | `feature/US-32-inline-results-inchat-booking` |
| US-33 | PB-33 | 5 | 8 | High | **Ahmed Tahir** | `feature/US-33-digital-prescription-notes` |
| US-35 | PB-35 | 5 | 3 | Medium | **Ahmed Tahir** | `feature/US-35-doctor-views-patient-history` |
| US-34 | PB-34 | 6 | 8 | High | Irtaza Naseer | `feature/US-34-patient-medical-history` |
| US-38 | PB-38 | 6 | 3 | Medium | **Ahmed Tahir** | `feature/US-38-automatic-doctor-suspension` |
| US-39 | PB-39 | 6 | 5 | Medium | **Ahmed Tahir** | `feature/US-39-payment-dispute-monitoring` |
| US-40 | PB-40 | 6 | 2 | Low | Irtaza Naseer | `feature/US-40-kpi-dashboard` |
| US-41 | PB-41 | 6 | 5 | Medium | Irtaza Naseer | `feature/US-41-bilingual-interface` |
| US-42 | PB-42 | 6 | 2 | Low | Rana Muhammad Ahmad | `feature/US-42-lab-test-search` |

## Release Criteria (`RC-01` to `RC-11`)

- `RC-01`: All High-priority user stories accepted by Product Owner.
- `RC-02`: 100% of acceptance criteria pass final regression.
- `RC-03`: Zero open Critical/High defects.
- `RC-04`: CI unit tests pass; statement coverage of business logic ≥ 70%.
- `RC-05`: Full end-to-end patient & doctor flows verified.
- `RC-06`: NFR targets verified (page load ≤ 3s, non-AI API p95 ≤ 500ms, AI ≤ 8s, OTP SMS ≤ 30s, 100 concurrent users).
- `RC-07`: OWASP Top 10 checklist complete; no secrets in repository; RBAC & Limited-account tests pass.
- `RC-08`: Deployed to cloud staging/production with passing smoke test.
- `RC-09`: Beta test with ≥ 10 users, SUS score ≥ 70, KPIs collected.
- `RC-10`: Complete documentation & `v1.0.0` tag on `main`.
- `RC-11`: Written Product Owner sign-off.
