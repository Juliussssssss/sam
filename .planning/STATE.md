# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-02-05)

**Core value:** Users can securely authenticate and maintain sessions to access their rehabilitation program
**Current focus:** Phase 1 - Foundation

## Current Position

Phase: 2 of 6 (Infrastructure)
Plan: 3 of 4 in current phase
Status: In progress
Last activity: 2026-02-06 -- Completed 02-03-PLAN.md (Global Exception Handling)

Progress: [████████████░░] 9/10 plans (90%)

## Performance Metrics

**Velocity:**
- Total plans completed: 9
- Average duration: 5.6 minutes
- Total execution time: 0.84 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 01-foundation | 6 | 33 min | 5.5 min |
| 02-infrastructure | 3 | 20 min | 6.7 min |

**Recent Trend:**
- Last 6 plans: 01-04 (2m), 01-05 (10m), 01-06 (4m), 02-01 (6m), 02-02 (10m), 02-03 (4m)
- Trend: Phase 2 infrastructure plans varying (02-01: 6m, 02-02: 10m, 02-03: 4m)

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

### Pending Todos

None yet.

### Blockers/Concerns

None yet.

## Session Continuity

Last session: 2026-02-06 17:28 UTC
Stopped at: Completed 02-03-PLAN.md (Global Exception Handling) - Phase 2 progressing
Resume file: None

**Phase 1 (Foundation) Complete:**
All foundational infrastructure ready. All JWT verification criteria (JWT-01 through JWT-07) passing.

**Phase 2 (Infrastructure) Near Complete:**
Structured logging (02-01), rate limiting (02-02), and error handling (02-03) complete. One plan remaining: email service (02-04).
