---
phase: 04-login-session
verified: 2026-02-07T10:30:00Z
status: passed
score: 18/18 must-haves verified
---

# Phase 4: Login & Session Verification Report

**Phase Goal:** An existing verified user can log in, keep their session alive across app restarts via token refresh, and log out cleanly -- with brute-force attempts properly throttled and no information leaked about account existence.

**Verified:** 2026-02-07T10:30:00Z
**Status:** passed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | A verified user logs in with correct email+password and receives access token, refresh token, and user info | ✓ VERIFIED | `auth.service.ts` lines 159-230: login() returns LoginResponseDto with all three fields; tokens generated via jwt.generateAccessToken() and jwt.generateRefreshToken() |
| 2 | An unverified user or a non-existent email both return the same 'Invalid credentials' error (no enumeration) | ✓ VERIFIED | `auth.service.ts` lines 172-174 (non-existent), 190-192 (unverified): both throw InvalidCredentialsException |
| 3 | bcrypt.compare() runs even when user does not exist (timing-safe via dummy hash) | ✓ VERIFIED | `auth.service.ts` lines 167-169: dummyHash used when user is null, bcrypt runs before user existence check |
| 4 | After 5 failed login attempts within 15 minutes the account is locked; error says 'Account temporarily locked' without revealing count or timing | ✓ VERIFIED | `auth.service.ts` lines 247-272: handleFailedLogin() implements sliding window (line 249-254), sets isLocked=true at 5 failures (line 256), throws AccountLockedException (line 270) |
| 5 | Failed attempt counter resets after 15-minute sliding window expires | ✓ VERIFIED | `auth.service.ts` lines 252-254: resets to 1 if lastFailedLogin is outside 15-min window |
| 6 | Successful login resets failedLoginAttempts to 0 and updates lastLoginAt | ✓ VERIFIED | `auth.service.ts` lines 202-211: updates set failedLoginAttempts=0, lastFailedLogin=null, isLocked=false, lockExpiry=null, lastLoginAt=now |
| 7 | rememberMe=true produces a refresh token with 30-day expiry; rememberMe=false/absent produces 7-day expiry | ✓ VERIFIED | `auth.service.ts` lines 215-216: passes '30d' if rememberMe, undefined otherwise; jwt.service.ts lines 38-41, 125-127: customTtl passed to calculateRefreshExpiry, defaults to 7d |
| 8 | Login endpoint is rate limited to 5 requests per minute per IP | ✓ VERIFIED | `auth.controller.ts` line 37: @Throttle({ default: { limit: 5, ttl: 60000 } }) |
| 9 | A valid refresh token yields a new access+refresh token pair | ✓ VERIFIED | `auth.service.ts` line 233: delegates to jwt.rotateTokens(); jwt.service.ts lines 55-109: returns TokenPair with new tokens |
| 10 | The old refresh token is immediately invalidated after rotation (revokedAt set) | ✓ VERIFIED | `jwt.service.ts` lines 82-85: soft-deletes old token via revokedAt before creating new token |
| 11 | Reusing an already-rotated refresh token revokes the entire token family | ✓ VERIFIED | `jwt.service.ts` lines 67-74: if revokedAt is set, revokes all tokens in familyId and throws 'Token reuse detected' |
| 12 | An expired refresh token returns 401 | ✓ VERIFIED | `jwt.service.ts` lines 77-79: checks expiresAt < now, throws UnauthorizedException |
| 13 | Logging out revokes the submitted refresh token | ✓ VERIFIED | `auth.service.ts` lines 236-245: calls jwt.revokeToken() which sets revokedAt (jwt.service.ts lines 111-116) |
| 14 | Any subsequent request using a revoked refresh token returns 401 | ✓ VERIFIED | `jwt.service.ts` lines 67-74: rotateTokens() checks revokedAt and throws UnauthorizedException |
| 15 | Refresh endpoint is rate limited to 10 per minute | ✓ VERIFIED | `auth.controller.ts` line 44: @Throttle({ default: { limit: 10, ttl: 60000 } }) |

**Score:** 15/15 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/auth/dto/login.dto.ts` | LoginDto with email, password, optional rememberMe | ✓ VERIFIED | 22 lines; exports LoginDto with @IsEmail, @MinLength(8), @IsBoolean decorators |
| `src/auth/dto/login-response.dto.ts` | LoginResponseDto with accessToken, refreshToken, user object | ✓ VERIFIED | 10 lines; exports LoginResponseDto with all three fields |
| `src/auth/dto/refresh-token.dto.ts` | RefreshTokenDto with refreshToken field | ✓ VERIFIED | 7 lines; exports RefreshTokenDto with @IsString, @IsNotEmpty |
| `src/auth/auth.service.ts` | login(), refreshTokens(), logout(), handleFailedLogin() methods | ✓ VERIFIED | 273 lines; all four methods present and substantive |
| `src/auth/auth.controller.ts` | POST /auth/login, /auth/refresh, /auth/logout endpoints with Throttle | ✓ VERIFIED | 54 lines; all three endpoints present with correct @Throttle decorators |
| `src/jwt/jwt.service.ts` | generateRefreshToken() accepts optional customTtl parameter | ✓ VERIFIED | 147 lines; customTtl parameter on line 38, used in calculateRefreshExpiry (lines 41, 125-127) |

**All 6 artifacts exist, are substantive (meet minimum line thresholds), and export expected symbols.**

### Key Link Verification

| From | To | Via | Status | Details |
|------|-----|-----|--------|---------|
| auth.controller.ts | auth.service.ts | this.authService.login(dto) | ✓ WIRED | Line 39: return this.authService.login(dto); |
| auth.service.ts | password.service.ts | this.password.compare() | ✓ WIRED | Line 169: password.compare(dto.password, userHash) |
| auth.service.ts | jwt.service.ts | this.jwt.generateRefreshToken(customTtl) | ✓ WIRED | Lines 117, 216: jwt.generateRefreshToken called with rememberMe-based customTtl |
| auth.service.ts | auth.exceptions.ts | InvalidCredentialsException, AccountLockedException | ✓ WIRED | Lines 173, 178, 191, 198, 270: exceptions imported and thrown in correct contexts |
| auth.service.ts | jwt.service.ts | this.jwt.rotateTokens() | ✓ WIRED | Line 233: return this.jwt.rotateTokens(dto.refreshToken); |
| auth.service.ts | jwt.service.ts | this.jwt.revokeToken() | ✓ WIRED | Line 238: await this.jwt.revokeToken(refreshToken); |
| auth.controller.ts | auth.service.ts | refreshTokens() and logout() | ✓ WIRED | Lines 46, 52: controller calls authService.refreshTokens() and authService.logout() |

**All 7 key links verified as wired.**

### Requirements Coverage

| Requirement | Status | Evidence |
|-------------|--------|----------|
| LOGIN-01: User can login with email and password | ✓ SATISFIED | auth.service.ts login() method accepts LoginDto and returns tokens |
| LOGIN-02: Login requires email verification | ✓ SATISFIED | auth.service.ts lines 190-192: throws InvalidCredentialsException if !user.isVerified |
| LOGIN-03: Login returns user info and JWT tokens | ✓ SATISFIED | auth.service.ts lines 220-229: returns accessToken, refreshToken, and user object |
| LOGIN-04: Failed login attempts tracked (max 5 per 15 minutes) | ✓ SATISFIED | auth.service.ts handleFailedLogin() implements 15-minute sliding window counter |
| LOGIN-05: Account temporarily locked after 5 failed attempts | ✓ SATISFIED | auth.service.ts line 256: shouldLock = recentFailures >= 5; sets isLocked and lockExpiry |
| LOGIN-06: Login errors don't reveal whether email exists | ✓ SATISFIED | auth.service.ts: non-existent, unverified, and wrong password all throw InvalidCredentialsException |
| LOGIN-07: "Remember me" extends refresh token expiry | ✓ SATISFIED | auth.service.ts line 215: passes '30d' if rememberMe, undefined (7d default) otherwise |
| LOGOUT-01: User can logout (revokes refresh token) | ✓ SATISFIED | auth.service.ts logout() calls jwt.revokeToken() which sets revokedAt |
| LOGOUT-02: Revoked tokens rejected on subsequent requests | ✓ SATISFIED | jwt.service.ts rotateTokens() checks revokedAt and throws 401 if set |
| REFRESH-01: User can refresh tokens | ✓ SATISFIED | auth.service.ts refreshTokens() delegates to jwt.rotateTokens() which returns new TokenPair |
| REFRESH-02: Old refresh token invalidated after rotation | ✓ SATISFIED | jwt.service.ts lines 82-85: soft-deletes old token before creating new one |
| REFRESH-03: Expired refresh tokens return 401 | ✓ SATISFIED | jwt.service.ts lines 77-79: checks expiresAt and throws UnauthorizedException |
| REFRESH-04: Refresh endpoint rate limited (10/minute) | ✓ SATISFIED | auth.controller.ts line 44: @Throttle({ default: { limit: 10, ttl: 60000 } }) |

**All 13 Phase 4 requirements satisfied.**

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| - | - | - | - | No anti-patterns detected |

**Scanned files:**
- src/auth/dto/login.dto.ts
- src/auth/dto/login-response.dto.ts
- src/auth/dto/refresh-token.dto.ts
- src/auth/auth.service.ts
- src/auth/auth.controller.ts
- src/jwt/jwt.service.ts

**Patterns checked:**
- TODO/FIXME/XXX/HACK comments: None found
- Placeholder content: None found
- Empty implementations (return null, return {}): None found
- Console.log-only implementations: None found

**TypeScript compilation:** ✓ Passes (`npx tsc --noEmit` successful)

### Human Verification Required

#### 1. End-to-end login flow with valid credentials

**Test:**
1. Start PostgreSQL and Redis: `docker compose up -d`
2. Start the app: `npm run start:dev`
3. Register and verify a test user (or use existing verified user)
4. Send login request:
```bash
curl -X POST http://localhost:3000/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"test@test.com","password":"Test1234!"}'
```

**Expected:**
- 200 OK response
- Response body contains: `accessToken` (JWT string), `refreshToken` (UUID string), `user` object with id, email, firstName, lastName
- User should be able to use accessToken to authenticate protected routes

**Why human:** Need to verify actual HTTP response, token format, and integration with real database

#### 2. Enumeration prevention (non-existent vs unverified vs wrong password)

**Test:**
1. Login with non-existent email: `{"email":"nobody@test.com","password":"Test1234!"}`
2. Register user but don't verify, then login: `{"email":"unverified@test.com","password":"Test1234!"}`
3. Login with verified user but wrong password: `{"email":"test@test.com","password":"WrongPass1!"}`

**Expected:**
- All three return 401 Unauthorized
- All three have identical error message: "Invalid credentials"
- Response times should be similar (within ~100ms) due to dummy hash

**Why human:** Requires manual timing comparison and response inspection across multiple scenarios

#### 3. Brute-force protection and account lockout

**Test:**
1. Register and verify a test user
2. Send 5 login requests with wrong password within 1 minute
3. On the 5th attempt, observe the response
4. Try logging in with correct password
5. Wait 15 minutes
6. Try logging in again with correct password

**Expected:**
- First 4 wrong attempts: 401 "Invalid credentials"
- 5th wrong attempt: 403 "Account temporarily locked. Please try again later."
- Attempt with correct password while locked: 403 "Account temporarily locked"
- After 15 minutes: 200 OK with tokens (lock expired, counter reset)

**Why human:** Requires timing control, counting requests, and waiting for lock expiry

#### 4. Remember-me token expiry difference

**Test:**
1. Login without rememberMe: `{"email":"test@test.com","password":"Test1234!"}`
   - Check database: `SELECT token, "expiresAt" FROM "RefreshToken" WHERE token = '<returned-token>';`
   - Note the expiresAt timestamp
2. Login with rememberMe=true: `{"email":"test@test.com","password":"Test1234!","rememberMe":true}`
   - Check database again for new token's expiresAt
   - Calculate difference from current time

**Expected:**
- Without rememberMe: expiresAt ~7 days from now
- With rememberMe: expiresAt ~30 days from now
- Difference should be approximately 23 days

**Why human:** Requires database inspection and timestamp calculation

#### 5. Token refresh and rotation

**Test:**
1. Login to get initial tokens: `POST /auth/login`
2. Refresh with the refreshToken: `POST /auth/refresh {"refreshToken":"<token>"}`
   - Observe new accessToken and refreshToken in response
3. Try refreshing again with the ORIGINAL refreshToken from step 1: `POST /auth/refresh`

**Expected:**
- Step 2: 200 OK with new token pair
- Step 3: 401 "Token reuse detected" (because original token was soft-deleted in step 2)
- Database check: Original token should have revokedAt set

**Why human:** Requires multi-step flow with token tracking and database state verification

#### 6. Token reuse detection with family revocation

**Test:**
1. Login to get tokens (call this Token A)
2. Refresh Token A to get Token B
3. Refresh Token B to get Token C
4. Try to reuse Token A (which was already rotated in step 2)

**Expected:**
- Steps 2-3: Success (200 OK with new tokens)
- Step 4: 401 "Token reuse detected"
- Database check: ALL tokens in the family (A, B, C) should now have revokedAt set
- Token C should no longer work if you try to refresh it

**Why human:** Complex multi-step flow requiring token family tracking and database verification

#### 7. Logout revokes refresh token

**Test:**
1. Login to get tokens
2. Logout: `POST /auth/logout {"refreshToken":"<token>"}`
3. Try to refresh with the same token: `POST /auth/refresh {"refreshToken":"<token>"}`

**Expected:**
- Step 2: 200 OK with `{"message":"Logged out successfully"}`
- Step 3: 401 Unauthorized (token was revoked in logout)
- Database check: Token should have revokedAt set

**Why human:** Requires multi-step flow and database state verification

#### 8. Rate limiting on login and refresh endpoints

**Test:**
1. Send 6 rapid login requests to `POST /auth/login` (any credentials)
2. Send 11 rapid refresh requests to `POST /auth/refresh` (any token)

**Expected:**
- Login: First 5 succeed (or return 401 if credentials wrong), 6th returns 429 Too Many Requests
- Refresh: First 10 succeed (or return 401 if token invalid), 11th returns 429 Too Many Requests
- Rate limit headers present in response: X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset

**Why human:** Requires rapid automated requests and inspection of rate limit headers

---

_Verified: 2026-02-07T10:30:00Z_
_Verifier: Claude (gsd-verifier)_
