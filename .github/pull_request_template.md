## Linked Story
- **User Story / Task ID:** `US-XX` (or `TECH-XX`)
- **Jira Key:**
- **Branch:** `feature/US-XX-...`
- **Assignee:** (Ahmed Tahir / Rana Muhammad Ahmad / Irtaza Naseer)

## Summary of Changes
-

## Definition of Done Checklist (SRS Section 5.4)
- [ ] Follows Conventional Commits with story ID (`feat(scope): US-XX ...`)
- [ ] Only modifies files within the assigned story's scope
- [ ] Unit/API/component tests added and passing locally
- [ ] Business-logic coverage ≥ 70% (target > 80%)
- [ ] Every acceptance criterion (`AC-XX.n`) verified
- [ ] ESLint, TypeScript (`tsc --noEmit`), and production build green
- [ ] `docs/openapi.yaml` updated if API endpoints changed

## OWASP Top 10 & Security Checklist (`SEC-01`–`SEC-10`, `PRV-01`–`PRV-03`)
- [ ] No secrets, API keys, or `.env` files committed
- [ ] Strict server-side input validation (Zod / magic-byte checks for uploads)
- [ ] No sensitive PII (passwords, OTPs, raw CNICs, tokens) written to logs
- [ ] Auth / CSRF / rate-limit controls enforced server-side where applicable
