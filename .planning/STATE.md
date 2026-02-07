# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-02-05)

**Core value:** Users can securely authenticate and maintain sessions to access their rehabilitation program
**Current focus:** Phase 1 - Foundation

## Current Position

Phase: 3 of 6 (Registration & Verification)
Plan: 2 of 3 in current phase
Status: In progress
Last activity: 2026-02-07 -- Completed 03-02-PLAN.md (Email Verification Endpoint)

Progress: [████████████████] 12/12 plans (100%)

## Performance Metrics

**Velocity:**
- Total plans completed: 12
- Average duration: 5.5 minutes
- Total execution time: 1.12 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 01-foundation | 6 | 33 min | 5.5 min |
| 02-infrastructure | 4 | 25 min | 6.3 min |
| 03-registration | 2 | 12 min | 6.0 min |

**Recent Trend:**
- Last 6 plans: 02-01 (6m), 02-02 (10m), 02-03 (4m), 02-04 (5m), 03-01 (6m), 03-02 (6m)
- Trend: Phase 3 registration flow progressing - verification endpoint complete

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
- Custom @MinAge validator decorator for reusable age verification (03-01)
- Generic 409 message for duplicates prevents email/phone enumeration (03-01)
- 6-digit verification codes with 15-minute expiry (03-01)
- No tokens on registration enforces email verification flow (03-01)
- Registration rate limited to 3/hour per IP (03-01)
- nest-cli.json assets outDir must be dist/src to match __dirname in compiled code (03-01)
- Return JWT tokens immediately on successful verification for frictionless onboarding (03-02)
- 5 consecutive wrong verification attempts triggers lockout requiring resend (03-02)
- Resend verification invalidates old code and resets attempt counter (03-02)
- Resend rate limited to 3/hour, verify rate limited to 5/minute (dual rate limiting) (03-02)
- Anti-enumeration: resend returns identical response for existing/nonexistent emails (03-02)

### Pending Todos

None yet.

### Blockers/Concerns

None yet.

## Session Continuity

Last session: 2026-02-07 00:30 UTC
Stopped at: Completed 03-02-PLAN.md (Email Verification Endpoint)
Resume file: None

**Phase 1 (Foundation) Complete:**
All foundational infrastructure ready. All JWT verification criteria (JWT-01 through JWT-07) passing.

**Phase 2 (Infrastructure) Complete:**
All infrastructure plans complete:
- 02-01: Structured logging with Pino
- 02-02: Redis-backed rate limiting with BullMQ
- 02-03: Global exception handling with custom auth exceptions
- 02-04: Async email delivery with Ukrainian templates

**Phase 3 (Registration & Verification) In Progress:**
- 03-01: Registration endpoint (POST /auth/register) complete - DTO validation, @MinAge decorator, duplicate detection, verification code generation, rate limiting
- 03-02: Email verification endpoint (POST /auth/verify, POST /auth/resend-verification) complete - code validation, attempt limiting, token issuance, anti-enumeration
- Next: 03-03 Password reset flow or Phase 04 Login endpoint
