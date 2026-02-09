# Roadmap: SAM Auth Backend

## Overview

The SAM Auth Backend ships in six sequential phases. Phases 1-2 lay the technical foundation: project scaffolding, core security primitives (JWT, bcrypt), and cross-cutting services (rate limiting, email, error handling). Phases 3-5 each deliver one complete user-facing auth flow -- registration with verification, login with session management, and password reset -- building on that foundation. Phase 6 closes the loop with OpenAPI/Swagger documentation, providing interactive API docs for all auth endpoints.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [x] **Phase 1: Foundation** - Project scaffolding, database, JWT service, and password service
- [x] **Phase 2: Infrastructure** - Rate limiting, email delivery, and error handling services
- [x] **Phase 3: Registration** - End-to-end signup with email verification
- [x] **Phase 4: Login & Session** - Login, token refresh, and logout flows
- [x] **Phase 5: Password Reset** - Full forgot-password flow with session invalidation
- [ ] **Phase 6: API Documentation** - OpenAPI/Swagger documentation for all auth endpoints

## Phase Details

---

### Phase 1: Foundation

**Goal:** The project builds and runs locally; the core security primitives (JWT token lifecycle, password hashing) are operational and available for auth endpoints to consume.

**Depends on:** Nothing (first phase)

**Requirements:** FOUND-01, FOUND-02, FOUND-03, FOUND-04, FOUND-05, FOUND-06, FOUND-07, JWT-01, JWT-02, JWT-03, JWT-04, JWT-05, JWT-06, PWD-01, PWD-02, PWD-03

**Success Criteria** (what must be TRUE):
  1. Project compiles and starts cleanly via standard npm scripts
  2. `docker compose up` brings PostgreSQL and Redis online and the application connects to both without manual intervention
  3. Database migrations run successfully and seed data populates dev tables
  4. Access and refresh tokens can be generated, validated, rotated, and reuse-detected programmatically via the JWT service
  5. Passwords are hashed at bcrypt cost 12, compared with timing-safe semantics, and strength rules are enforced

**Plans:** 6 plans

Plans:
- [x] 01-01-PLAN.md — Project scaffold, ESLint/Prettier, environment configuration
- [x] 01-02-PLAN.md — Docker Compose (PostgreSQL, Redis), Prisma ORM setup
- [x] 01-03-PLAN.md — Database schema, migrations, seed data
- [x] 01-04-PLAN.md — Password service (TDD: bcrypt hashing, strength validation)
- [x] 01-05-PLAN.md — JWT service + auth guard (TDD: RS256 tokens, rotation, reuse detection)
- [x] 01-06-PLAN.md — Gap closure: fix refresh token reuse detection (soft-delete rotation)

---

### Phase 2: Infrastructure

**Goal:** Cross-cutting services -- rate limiting, email delivery, and structured error handling -- are built, tested in isolation, and ready for auth endpoints to wire in.

**Depends on:** Phase 1

**Requirements:** RATE-01, RATE-02, RATE-03, EMAIL-01, EMAIL-02, EMAIL-03, EMAIL-04, EMAIL-05, EMAIL-06, EMAIL-07, ERR-01, ERR-02, ERR-03, ERR-04, ERR-05

**Success Criteria** (what must be TRUE):
  1. Any endpoint can be decorated with rate limiting; Redis enforces the configured window and count
  2. Rate-limited responses include standard headers showing remaining attempts and reset time
  3. Sending any email template completes asynchronously without blocking the HTTP response
  4. All unhandled exceptions return a consistent structured error response; passwords and tokens never appear in logs
  5. Structured logs are emitted for every error with sufficient context to diagnose without exposing sensitive data

**Plans:** 4 plans

Plans:
- [x] 02-01-PLAN.md — Structured logging with Pino (nestjs-pino, redaction, pretty-print)
- [x] 02-02-PLAN.md — Rate limiting with Redis (@nestjs/throttler, custom headers, global guard)
- [x] 02-03-PLAN.md — Error handling (global exception filters, custom auth exceptions)
- [x] 02-04-PLAN.md — Email service (BullMQ queue, Handlebars templates, SMTP delivery)

---

### Phase 3: Registration

**Goal:** A brand-new user can sign up, receive a verification code by email, enter that code, and walk away with a valid authenticated session -- the first complete end-to-end auth flow.

**Depends on:** Phase 1, Phase 2

**Requirements:** REG-01, REG-02, REG-03, REG-04, REG-05, REG-06, REG-07, REG-08, VERIFY-01, VERIFY-02, VERIFY-03, VERIFY-04, VERIFY-05, VERIFY-06

**Success Criteria** (what must be TRUE):
  1. User submits valid registration data (email, phone, password, birthdate) and receives a 201 confirmation without tokens
  2. Duplicate email or phone returns 409; no response reveals which specific field collided
  3. A 6-digit verification code arrives in a Ukrainian-language email within seconds of a successful registration
  4. Entering the correct code returns valid access and refresh tokens and marks the account as verified
  5. After 5 consecutive wrong codes the verification endpoint rejects further attempts; requesting a new code resets the counter and invalidates prior codes

**Plans:** 2 plans

Plans:
- [x] 03-01-PLAN.md — Auth module scaffold, DTOs, @MinAge decorator, registration endpoint (POST /auth/register)
- [x] 03-02-PLAN.md — Email verification endpoint (POST /auth/verify) and resend verification (POST /auth/resend-verification)

---

### Phase 4: Login & Session

**Goal:** An existing verified user can log in, keep their session alive across app restarts via token refresh, and log out cleanly -- with brute-force attempts properly throttled and no information leaked about account existence.

**Depends on:** Phase 3

**Requirements:** LOGIN-01, LOGIN-02, LOGIN-03, LOGIN-04, LOGIN-05, LOGIN-06, LOGIN-07, LOGOUT-01, LOGOUT-02, REFRESH-01, REFRESH-02, REFRESH-03, REFRESH-04

**Success Criteria** (what must be TRUE):
  1. A verified user logs in with correct email and password and receives access and refresh tokens along with user info
  2. An unverified user or a non-existent email both receive the same generic error -- no enumeration is possible
  3. After 5 failed login attempts within 15 minutes the account is temporarily locked; the error message reflects this without revealing the attempt count
  4. A valid refresh token yields a new token pair and the old refresh token is immediately invalidated; reusing the old token is rejected
  5. Logging out revokes the refresh token; any subsequent request using that token returns 401

**Plans:** 2 plans

Plans:
- [x] 04-01-PLAN.md — Login endpoint (POST /auth/login) with brute-force protection, enumeration prevention, and remember-me
- [x] 04-02-PLAN.md — Token refresh (POST /auth/refresh) and logout (POST /auth/logout) endpoints

---

### Phase 5: Password Reset

**Goal:** A user who has lost their password can recover access securely -- receiving a one-time code, setting a new password, having all prior sessions destroyed, and being automatically logged back in.

**Depends on:** Phase 3, Phase 2

**Requirements:** RESET-01, RESET-02, RESET-03, RESET-04, RESET-05, RESET-06, RESET-07, RESET-08, RESET-09, RESET-10

**Success Criteria** (what must be TRUE):
  1. Requesting a password reset returns the same success response whether or not the email exists in the system
  2. A 6-digit reset code arrives via Ukrainian-language email within seconds of the request
  3. Submitting the correct reset code returns a one-time reset token; the token is valid for one hour and single use only
  4. Setting a new password with the reset token succeeds; attempting to reuse that token fails
  5. After a successful password change all existing refresh tokens are revoked and the user is automatically logged in with a fresh token pair; a confirmation email is sent

**Plans:** 2 plans

Plans:
- [x] 05-01-PLAN.md — Prisma schema extension (reset fields), DTOs, InvalidResetTokenException
- [x] 05-02-PLAN.md — Password reset service methods and controller endpoints (forgot-password, verify-reset-code, reset-password)

---

### Phase 6: API Documentation

**Goal:** All auth endpoints are documented with OpenAPI/Swagger specifications; interactive documentation is accessible at /api/docs for developers to explore and test the API.

**Depends on:** Phases 1-5

**Requirements:** DOC-01, DOC-02, DOC-03, DOC-04, DOC-05, DOC-06

**Success Criteria** (what must be TRUE):
  1. All 10 auth endpoints have OpenAPI decorators with descriptions, summaries, and tags
  2. Request DTOs are documented with property descriptions, examples, and validation constraints
  3. Response schemas documented for success cases (200, 201) and all error cases (400, 401, 409, 429)
  4. Interactive Swagger UI accessible at /api/docs with "try it out" functionality
  5. Authentication/authorization requirements clearly documented (which endpoints need Bearer token, which are public)

**Plans:** 2 plans

Plans:
- [ ] 06-01-PLAN.md — Swagger setup (read-only UI at /api/docs) and OpenAPI decorators on all DTOs
- [ ] 06-02-PLAN.md — OpenAPI decorators on all controller endpoints (tags, descriptions, responses, security notes)

---

## Progress

**Execution Order:**
Phases execute in numeric order: 1 -> 2 -> 3 -> 4 -> 5 -> 6

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Foundation | 6/6 | ✓ Complete | 2026-02-06 |
| 2. Infrastructure | 4/4 | ✓ Complete | 2026-02-06 |
| 3. Registration | 2/2 | ✓ Complete | 2026-02-07 |
| 4. Login & Session | 2/2 | ✓ Complete | 2026-02-07 |
| 5. Password Reset | 2/2 | ✓ Complete | 2026-02-09 |
| 6. API Documentation | 2/2 | ✓ Complete | 2026-02-09 |

---

**Coverage:** 74/74 v1 requirements mapped. Zero orphans.

*Roadmap created: 2026-02-05*
