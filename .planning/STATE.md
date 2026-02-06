# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-02-05)

**Core value:** Users can securely authenticate and maintain sessions to access their rehabilitation program
**Current focus:** Phase 1 - Foundation

## Current Position

Phase: 2 of 6 (Infrastructure)
Plan: 4 of 4 in current phase
Status: Phase verified (5/5 must-haves)
Last activity: 2026-02-06 -- Completed Phase 2 Infrastructure (all 4 plans verified)

Progress: [██████████████] 10/10 plans (100%)

## Performance Metrics

**Velocity:**
- Total plans completed: 10
- Average duration: 5.5 minutes
- Total execution time: 0.92 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 01-foundation | 6 | 33 min | 5.5 min |
| 02-infrastructure | 4 | 25 min | 6.3 min |

**Recent Trend:**
- Last 6 plans: 01-05 (10m), 01-06 (4m), 02-01 (6m), 02-02 (10m), 02-03 (4m), 02-04 (5m)
- Trend: Phase 2 complete - consistent infrastructure setup times

*Updated after each plan completion*

## Accumulated Context

### Decisions

Decisions are logged in PROJECT.md Key Decisions table.
Recent decisions affecting current work:

- RS256 JWT signing chosen for asymmetric token verification
- bcrypt cost 12 chosen as security/UX balance (200-400ms hash time)
- 6-digit codes over email links for better mobile UX
- OAuth (Google/Apple) and security hardening (Helmet, CORS, CSRF) deferred to v2
- ESLint flat config (eslint.config.mjs) adopted over legacy .eslintrc.js (NestJS CLI default, aligns with ESLint 9.x)
- Prisma 7 adapter pattern chosen over Prisma 6 to stay on latest version
- Global PrismaModule pattern for app-wide database access
- Prisma 7 seed configuration in prisma.config.ts (not package.json) (01-03)
- Upsert pattern for idempotent seed data (01-03)
- familyId field for refresh token reuse detection (01-03)
- Soft-delete via revokedAt for audit trail (01-03)
- Structured validation errors (array) for password strength instead of boolean (01-04)
- Password strength rules: min 8 chars, lowercase, uppercase, number, symbol (01-04)
- TDD workflow established: RED → GREEN → REFACTOR with atomic commits per phase (01-04)
- TDD cycle with 15 comprehensive test cases covering token lifecycle (01-05)
- RS256 asymmetric signing with existing RSA keys from environment (01-05)
- 15-minute access tokens, 7-day refresh tokens (01-05)
- Token reuse detection via familyId with full family revocation (01-05)
- Type assertions for JWT options compatibility with @nestjs/jwt (01-05)
- Soft-delete token rotation preserves tokens for reuse detection (01-06)
- Reuse detection checks revokedAt status instead of empty where clause (01-06)
- Pino chosen for structured logging over Winston (lower overhead, better NestJS integration) (02-01)
- Authorization headers excluded from request serializer entirely to prevent token leakage (02-01)
- pino-pretty only in development, raw JSON in production for log aggregation (02-01)
- skipIf on strict throttler for opt-in pattern (prevents dual enforcement) (02-02)
- Default throttler 20/60s for general endpoints, strict throttler 3/60s for auth endpoints (02-02)
- IP-based rate limiting with future extensibility to user-based tracking (02-02)
- Two-tier exception filter strategy: catch-all (AllExceptionsFilter) and specific (HttpExceptionFilter) (02-03)
- Generic 500 message for unhandled errors (never expose internal details) (02-03)
- Custom auth exception classes with security-safe defaults (prevents enumeration, timing attacks) (02-03)
- Recursive sanitization for error logs strips sensitive keys (password, token, secret) (02-03)
- BullMQ for async email delivery with 3 retries and exponential backoff (02-04)
- Handlebars templates with inline CSS for email client compatibility (02-04)
- Ukrainian-language email templates for all auth flows (02-04)
- Empty string defaults for SMTP env vars (app starts without email config) (02-04)
- Job cleanup strategy: removeOnComplete=100, removeOnFail=500 (02-04)

### Pending Todos

None yet.

### Blockers/Concerns

None yet.

## Session Continuity

Last session: 2026-02-06 19:29 UTC
Stopped at: Completed 02-04-PLAN.md (Async Email Delivery Pipeline) - Phase 2 COMPLETE
Resume file: None

**Phase 1 (Foundation) Complete:**
All foundational infrastructure ready. All JWT verification criteria (JWT-01 through JWT-07) passing.

**Phase 2 (Infrastructure) COMPLETE:**
All infrastructure plans complete:
- 02-01: Structured logging with Pino
- 02-02: Redis-backed rate limiting with BullMQ
- 02-03: Global exception handling with custom auth exceptions
- 02-04: Async email delivery with Ukrainian templates

Ready to begin Phase 3 (Registration & Verification).
