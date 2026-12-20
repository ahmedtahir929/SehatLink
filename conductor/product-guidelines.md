# SehatLink — Product & UI/UX Guidelines

> Aligned with FYP Phase I SRS Section 4.3 (`USA-01`–`USA-09`), `LOC-01`, and Phase II SDS Table 72 & Section 7.

## Visual Identity & Color System

Color MUST always be paired with a text label or icon (never color alone) to satisfy WCAG 2.1 Level AA (`USA-04`).

| Token | Hex | Usage |
| :--- | :--- | :--- |
| Primary Teal | `#0F766E` | Primary actions, active step indicators, links, focus outlines |
| Primary Teal Hover | `#115E59` | Hover/active state for primary buttons |
| Primary Teal Soft | `#F0FDFA` | Subtle highlight surfaces |
| Confirmed Green | `#15803D` | Verified badges, Confirmed appointments, Released escrow |
| Confirmed Green Soft | `#F0FDF4` | Success alert surface |
| Waiting / Caution Amber | `#B45309` | CNIC match notices, Pending Verification, Slot hold countdown, Held escrow |
| Waiting Amber Soft | `#FFFBEB` | Caution/notice banner background |
| Error / Problem Red | `#B91C1C` | Field validation errors, Rejected/Disputed/Suspended states |
| Error Red Soft | `#FEF2F2` | Error alert surface |
| Ink Primary | `#0F172A` | Headings & primary body copy |
| Ink Secondary | `#475569` | Helper text, subtitles, metadata |
| Border Neutral | `#CBD5E1` | Input outlines, dividers, cards |
| Surface Background | `#F8FAFC` | Page canvas |
| Surface Card | `#FFFFFF` | Cards, forms, dialogs |

## Typography & Accessibility

- **English Font:** `Inter`, system-ui, sans-serif (LTR).
- **Urdu Font:** `Noto Nastaliq Urdu`, serif (RTL, implemented across all screens in `US-41`).
- **Minimum Body Font Size:** `14px` (`0.875rem`).
- **WCAG 2.1 Level AA:** Minimum 4.5:1 text contrast, visible keyboard focus indicators (`:focus-visible`), proper `<label htmlFor>`, `aria-invalid`, `aria-describedby`, `role="alert"` for errors, and full keyboard navigability.

## Responsive Layout & Navigation

- **Patient Experience (Mobile-first from `360px` upward):** Compact single-column auth card, five fixed bottom navigation items on authenticated screens (`Home`, `Search`, `Assistant`, `Records`, `Profile`), every main feature reachable within 3 clicks (`USA-06`).
- **Doctor & Administrator Experience (Desktop-first, responsive down to `360px`):** Multi-step onboarding card (`max-width: 780px`), fixed left sidebar on dashboard screens.
- **Browser Support:** Current Chrome, Edge, Firefox, Safari (`USA-02`).

## Localization Standards (`LOC-01`)

- **Currency:** Whole Pakistani Rupees formatted as `PKR 2,000`.
- **Dates:** `DD/MM/YYYY` in `Asia/Karachi` time zone (stored in UTC ISO 8601).
- **Times:** 12-hour clock (`4:00 PM`) in `Asia/Karachi`.
- **Phone Numbers:** Pre-filled `+92` prefix on mobile entry, normalized and stored in E.164 (`+923XXXXXXXXX`), displayed masked where appropriate (`+92 3•• •••• 45`).

## Voice, Tone & Trust Notices

- Direct, calm, reassuring healthcare tone. Every action gives visible feedback within 1 second (`USA-05`).
- Validation errors MUST name the specific field and exact problem (never generic "Invalid input").
- **Mandatory Trust Notices:**
  - Doctor Registration Step 1 (`AC-04.1`): `"Your full name and date of birth must exactly match your CNIC. Details that do not match will be rejected during verification."`
  - Doctor Registration Submission (`AC-04.10`): `"Application submitted. We will verify your CNIC and PMDC details within 3 working days"`
  - CNIC Display (`AC-04.12`): Always masked (`XXXXX-XXXXXXX-1`) after submission.
  - Escrow Notice (`AC-23.1`): `"Your payment is held safely and released to the doctor only after both of you confirm the consultation"`
  - Live Queue (`AC-27.5`): Wait time always labeled `"approximate"`.
  - AI Assistant (`AC-28.1`): `"This assistant does not provide a diagnosis. In an emergency call your local emergency number."`
