# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-02-05)

**Core value:** Users can securely authenticate and maintain sessions to access their rehabilitation program
**Current focus:** Phase 1 - Foundation

## Current Position

Phase: 6 of 6 (API Documentation)
Plan: 2 of 2 in current phase
Status: Phase complete
Last activity: 2026-02-09 -- Completed 06-02-PLAN.md

Progress: [█████████████████████] 18/18 plans (100%)

## Performance Metrics

**Velocity:**
- Total plans completed: 18
- Average duration: 4.7 minutes
- Total execution time: 1.5 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 01-foundation | 6 | 33 min | 5.5 min |
| 02-infrastructure | 4 | 25 min | 6.3 min |
| 03-registration | 2 | 12 min | 6.0 min |
| 04-login-session | 2 | 12 min | 6.0 min |
| 05-password-reset | 2 | 4 min | 2.2 min |
| 06-api-documentation | 2 | 7 min | 3.5 min |

**Recent Trend:**
- Last 6 plans: 04-01 (7m), 04-02 (5m), 05-01 (2m), 05-02 (2m), 06-01 (3m), 06-02 (4m)
- Trend: Documentation plans fast due to decorator additions only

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
- Timing-safe enumeration prevention via dummy bcrypt hash for non-existent users (04-01)
- Unverified accounts return 'Invalid credentials' (not EmailNotVerifiedException) to prevent enumeration (04-01)
- Sliding window brute-force protection: 5 failures within 15 minutes locks account for 15 minutes (04-01)
- Lock check happens BEFORE verification/password checks (locked accounts get locked message) (04-01)
- Remember-me extends refresh token from 7d to 30d via customTtl parameter in generateRefreshToken() (04-01)
- Login rate limited to 5/min per IP for brute-force protection (04-01)
- Successful login resets all failure counters (failedLoginAttempts, lastFailedLogin, isLocked, lockExpiry) (04-01)
- Refresh endpoint delegates directly to jwt.rotateTokens() with no additional logic (thin service layer) (04-02)
- Logout wraps jwt.revokeToken() in try/catch for graceful handling of invalid/revoked tokens (04-02)
- Logout always returns success message regardless of token validity (prevents enumeration) (04-02)
- Refresh rate limited to 10/min per IP (more permissive than login for automated client refresh) (04-02)
- Reset code mirrors verification code pattern: 6-digit numeric with 15-minute expiry (05-01)
- Reset token is unique UUID with 1-hour expiry window (05-01)
- resetTokenUsed flag prevents token reuse while keeping audit trail (05-01)
- InvalidResetTokenException uses 400 BAD_REQUEST (not 401) since reset tokens are not auth tokens (05-01)
- Password validation in ResetPasswordDto matches RegisterDto exactly (05-01)
- Timing-safe dummy hash prevents timing attacks on forgot-password endpoint (05-02)
- Identical error messages for verifyResetCode prevent email enumeration (05-02)
- Session invalidation happens BEFORE token generation for security (05-02)
- Account lock cleared on password reset (user proved identity via email) (05-02)
- Password reset rate limiting: 3/hr forgot-password, 5/min verify/reset (05-02)
- Read-only Swagger UI chosen to prevent interactive testing via docs (06-01)
- Inline API description in DocumentBuilder keeps all config in main.ts (06-01)
- Explicit @ApiProperty decorators for full control over schema presentation (06-01)
- Per-endpoint @ApiTags for fine-grained grouping control (06-02)
- Comprehensive error response schemas with inline definitions (06-02)
- Explicit security notes in operation descriptions for anti-enumeration endpoints (06-02)

### Pending Todos

None yet.

### Blockers/Concerns

None yet.

## Session Continuity

Last session: 2026-02-09
Stopped at: Completed 06-02-PLAN.md (Phase 6 complete)
Resume file: None

**Phase 1 (Foundation) Complete:**
All foundational infrastructure ready. All JWT verification criteria (JWT-01 through JWT-07) passing.

**Phase 2 (Infrastructure) Complete:**
All infrastructure plans complete:
- 02-01: Structured logging with Pino
- 02-02: Redis-backed rate limiting with BullMQ
- 02-03: Global exception handling with custom auth exceptions
- 02-04: Async email delivery with Ukrainian templates

**Phase 3 (Registration) Complete:**
End-to-end registration flow verified (5/5 must-haves):
- 03-01: Registration endpoint (POST /auth/register) with @MinAge decorator, P2002 handling, 6-digit codes
- 03-02: Verification endpoints (POST /auth/verify, POST /auth/resend-verification) with attempt limiting, JWT issuance

**Phase 4 (Login & Session) Complete:**
Complete session management lifecycle verified (15/15 must-haves):
- 04-01: Login endpoint (POST /auth/login) with timing-safe enumeration prevention, brute-force protection, remember-me
- 04-02: Token refresh and logout endpoints with rotation, reuse detection, graceful revocation

**Phase 5 (Password Reset) Complete:**
Three-step password reset flow with anti-enumeration and session security:
- 05-01: Password reset schema & DTOs (Prisma fields, validation DTOs, custom exception)
- 05-02: Password reset service & endpoints (timing-safe anti-enumeration, session invalidation, auto-login)

**Phase 6 (API Documentation) Complete:**
Comprehensive OpenAPI documentation with Swagger UI:
- 06-01: Swagger setup & DTO documentation (read-only UI at /api/docs, @ApiProperty decorators on all DTOs) ✅
- 06-02: Endpoint documentation (all 9 endpoints with @ApiOperation, @ApiResponse, security notes, cross-references) ✅

**All Phases Complete!** Ready for milestone audit and deployment.
