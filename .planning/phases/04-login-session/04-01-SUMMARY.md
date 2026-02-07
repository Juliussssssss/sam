---
phase: 04-login-session
plan: 01
subsystem: auth
tags: [login, jwt, bcrypt, brute-force, rate-limiting, session-management]

# Dependency graph
requires:
  - phase: 01-foundation
    provides: JWT service with token generation, password service with bcrypt, Prisma schema with User model
  - phase: 02-infrastructure
    provides: Rate limiting with throttler, custom auth exceptions for security-safe errors
  - phase: 03-registration
    provides: Verified users in database to test login flow
provides:
  - POST /auth/login endpoint with enumeration prevention
  - Brute-force protection with 15-minute sliding window and account lockout
  - Remember-me functionality with extended refresh token TTL (30 days)
  - Timing-safe password comparison with dummy hash
  - Failed login tracking with sliding window reset
affects: [04-02-refresh, 04-03-logout, protected-routes, session-management]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - Timing-safe enumeration prevention via dummy bcrypt hash
    - Sliding window rate limiting for brute-force protection
    - Generic error messages prevent email/verification enumeration
    - Remember-me via optional customTtl parameter (7d default, 30d extended)

key-files:
  created:
    - src/auth/dto/login.dto.ts
    - src/auth/dto/login-response.dto.ts
  modified:
    - src/jwt/jwt.service.ts
    - src/auth/auth.service.ts
    - src/auth/auth.controller.ts

key-decisions:
  - "Dummy bcrypt hash ($2b$12$...) prevents timing attacks revealing email existence"
  - "Unverified accounts return 'Invalid credentials' (not EmailNotVerifiedException) to prevent enumeration"
  - "Account locks after 5 failures within 15-minute sliding window"
  - "Lock check happens BEFORE verification/password checks so locked accounts get locked message"
  - "rememberMe=true extends refresh token from 7d to 30d via customTtl parameter"
  - "Rate limit 5/min per IP protects login endpoint from rapid brute-force"

patterns-established:
  - "Sliding window failure tracking: reset counter if last failure outside 15-min window"
  - "Successful login resets all failure counters (failedLoginAttempts, lastFailedLogin, isLocked, lockExpiry)"
  - "customTtl parameter pattern for optional TTL override in token generation"

# Metrics
duration: 7min
completed: 2026-02-07
---

# Phase 4 Plan 1: Login Endpoint Summary

**Login endpoint with timing-safe enumeration prevention, 15-minute sliding window brute-force protection, and remember-me support (7d/30d refresh tokens)**

## Performance

- **Duration:** 7 minutes
- **Started:** 2026-02-07T07:46:41Z
- **Completed:** 2026-02-07T07:53:40Z
- **Tasks:** 2
- **Files modified:** 5

## Accomplishments
- POST /auth/login endpoint returns access token, refresh token, and user info for verified users
- Timing-safe enumeration prevention ensures identical response time for non-existent, unverified, and wrong-password scenarios
- Brute-force protection locks account after 5 failed attempts within 15-minute sliding window
- Remember-me functionality extends refresh token expiry from 7 days to 30 days
- Failed login tracking with automatic counter reset after 15-minute window expiration
- Rate limiting (5 requests per minute per IP) prevents rapid brute-force attacks

## Task Commits

Each task was committed atomically:

1. **Task 1: Create login DTOs and extend JwtAuthService for custom TTL** - `1b97242` (feat)
2. **Task 2: Implement login service method with brute-force protection and enumeration prevention** - `211bc4d` (feat)

## Files Created/Modified
- `src/auth/dto/login.dto.ts` - LoginDto validates email (required), password (min 8), rememberMe (optional boolean)
- `src/auth/dto/login-response.dto.ts` - LoginResponseDto shapes login response with accessToken, refreshToken, and user object
- `src/jwt/jwt.service.ts` - Extended generateRefreshToken() to accept optional customTtl parameter (30d for rememberMe, default 7d)
- `src/auth/auth.service.ts` - Implemented login() with timing-safe enumeration prevention and handleFailedLogin() with sliding window brute-force protection
- `src/auth/auth.controller.ts` - Added POST /auth/login endpoint with rate limiting (5/min per IP)

## Decisions Made
- **Dummy bcrypt hash strategy:** Pre-computed valid bcrypt hash at cost 12 ensures timing-safe comparison even for non-existent users, preventing email enumeration via timing attacks
- **Generic error for unverified accounts:** Unverified users receive "Invalid credentials" (not EmailNotVerifiedException) to prevent revealing email existence
- **Lock check order:** Account lock checked BEFORE verification/password validation so locked accounts receive "Account temporarily locked" message instead of "Invalid credentials"
- **Sliding window reset:** Failed login counter resets to 1 if last failure occurred outside 15-minute window (not cumulative across days)
- **Full counter reset on success:** Successful login resets failedLoginAttempts to 0, clears lastFailedLogin, isLocked, and lockExpiry
- **Remember-me via customTtl:** Extended JwtAuthService.generateRefreshToken() signature to accept optional customTtl parameter instead of creating separate method
- **Rate limit: 5/min per IP:** Balances security (prevents rapid automated attacks) with UX (allows 5 legitimate retry attempts within a minute)

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None - all planned functionality implemented successfully. Manual testing verified:
- Non-existent email returns 401 "Invalid credentials"
- Unverified user returns 401 "Invalid credentials"
- 5 failed login attempts lock account (403 "Account temporarily locked")
- Successful login resets all failure counters and sets lastLoginAt
- rememberMe=true creates refresh token expiring in 30 days (verified in database)
- rememberMe=false/absent creates refresh token expiring in 7 days (verified in database)
- Rate limiter triggers after 5 rapid requests (429)

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

Login endpoint complete and verified. Ready for:
- **04-02: Token refresh endpoint** - Uses existing JWT rotation logic, login provides initial token pair
- **04-03: Logout endpoint** - Needs to revoke refresh tokens created by login
- **Protected routes** - Can validate access tokens generated by login endpoint
- **Session management** - Login tracks lastLoginAt, failure counters support security monitoring

**No blockers.** All login requirements (LOGIN-01 through LOGIN-07) implemented and verified:
- LOGIN-01: Verified user receives tokens + user info
- LOGIN-02: Non-existent email and unverified account return identical error
- LOGIN-03: Timing-safe bcrypt comparison with dummy hash
- LOGIN-04: Account locks after 5 failures with generic error message
- LOGIN-05: Sliding window counter resets after 15 minutes
- LOGIN-06: Successful login resets failure counters and updates lastLoginAt
- LOGIN-07: rememberMe=true produces 30-day refresh token, false/absent produces 7-day token

---
*Phase: 04-login-session*
*Completed: 2026-02-07*

## Self-Check: PASSED

All created files verified:
- src/auth/dto/login.dto.ts
- src/auth/dto/login-response.dto.ts

All commits verified:
- 1b97242 (Task 1)
- 211bc4d (Task 2)

