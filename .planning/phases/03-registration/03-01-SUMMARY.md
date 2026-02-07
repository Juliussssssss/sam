---
phase: 03-registration
plan: 01
subsystem: authentication
tags: [nestjs, registration, validation, rate-limiting, email]
requires:
  - 02-01-logging
  - 02-02-rate-limiting
  - 02-03-exception-handling
  - 02-04-email-delivery
  - 01-04-password-hashing
  - 01-03-database-schema
provides:
  - registration-endpoint
  - registration-validation
  - verification-code-generation
  - duplicate-detection
affects:
  - 03-02-verification
  - 04-01-login
tech-stack:
  added:
    - class-validator
    - class-transformer
  patterns:
    - custom-validator-decorator
    - dto-validation
    - p2002-error-handling
key-files:
  created:
    - src/auth/decorators/min-age.decorator.ts
    - src/auth/dto/register.dto.ts
    - src/auth/auth.service.ts
    - src/auth/auth.controller.ts
    - src/auth/auth.module.ts
  modified:
    - src/app.module.ts
    - nest-cli.json
decisions:
  - id: REG-01
    title: Custom @MinAge validator for age verification
    rationale: Reusable decorator with proper age calculation accounting for birthday within year
  - id: REG-02
    title: Generic 409 message for duplicates
    rationale: Prevents email/phone enumeration attacks by not revealing which field collided
  - id: REG-03
    title: 6-digit verification code with 15-minute expiry
    rationale: Balance between security (enough randomness) and UX (easy to type)
  - id: REG-04
    title: No tokens on registration
    rationale: Email must be verified before issuing tokens (2-step registration flow)
  - id: REG-05
    title: Rate limiting 3/hour per IP
    rationale: Prevents abuse while allowing legitimate retries during registration flow
  - id: REG-06
    title: Fixed nest-cli.json outDir to dist/src
    rationale: Ensures Handlebars templates are copied to correct location matching __dirname in compiled code
duration: 6
completed: 2026-02-07
---

# Phase 03 Plan 01: Registration Endpoint Summary

**One-liner:** POST /auth/register endpoint with DTO validation, @MinAge(18) decorator, P2002 duplicate detection, 6-digit verification codes, and 3/hour rate limiting.

## What Was Built

Implemented the first half of user registration flow: endpoint accepts email, phone, password, and birthDate, validates all fields including custom age requirement, detects duplicates without revealing which field collided, generates 6-digit verification code, stores in database with 15-minute expiry, and queues verification email.

### Architecture

```
POST /auth/register
         ↓
   AuthController (@Throttle 3/hour)
         ↓
   RegisterDto validation
   - @IsEmail (email)
   - @Matches /^\+380\d{9}$/ (phone)
   - @MinLength(8) + pattern (password)
   - @MinAge(18) custom decorator (birthDate)
         ↓
   AuthService.register()
   1. Hash password (PasswordService)
   2. Generate 6-digit code (randomInt)
   3. Create user in DB (PrismaService)
      - Catch P2002 → generic 409
   4. Queue email (EmailService)
         ↓
   Return { message } (no tokens)
```

### Custom @MinAge Decorator

Implemented reusable class-validator decorator with proper age calculation:
- Parses Date value
- Calculates age from year/month/day difference
- Adjusts for birthday not yet occurring this year
- Returns boolean validation result

### Registration Business Logic

**AuthService.register():**
1. Hash password with bcrypt cost 12 (from PasswordService)
2. Generate 6-digit code: randomInt(100000, 1000000)
3. Calculate expiry: Date.now() + 15 minutes
4. Create user with: email, phone, passwordHash, birthDate, verificationCode, verificationCodeExpiry, verificationAttempts=0, isVerified=false
5. Catch Prisma P2002 (unique constraint) → throw ConflictException with generic message
6. Queue verification email (non-blocking)
7. Log successful registration (userId only, no code)
8. Return success message

### Security Features

1. **Duplicate detection without enumeration:** P2002 errors return "An account with this information already exists" - never reveals whether email or phone collided
2. **Age verification:** @MinAge(18) prevents underage registration at DTO validation layer
3. **Password strength:** Enforced at DTO level (min 8 chars, lowercase, uppercase, number, special char)
4. **Phone format validation:** Ukrainian format only (+380XXXXXXXXX)
5. **Rate limiting:** 3 requests per hour per IP (CustomThrottlerGuard with Redis backend)
6. **No tokens on registration:** Forces email verification before authentication

## Task Commits

| Task | Description | Commit | Files |
|------|-------------|--------|-------|
| 1 | Create @MinAge decorator and RegisterDto | 453ba8a | min-age.decorator.ts, register.dto.ts |
| 2 | Implement AuthService, AuthController, AuthModule | 1baefb3 | auth.service.ts, auth.controller.ts, auth.module.ts, app.module.ts, nest-cli.json |

## Decisions Made

**REG-01: Custom @MinAge validator decorator**
- **Context:** Need to validate user is at least 18 years old based on birthDate
- **Decision:** Created custom class-validator decorator with proper age calculation logic
- **Rationale:** Reusable across DTOs, accurate age calculation accounting for birthday within current year, integrates seamlessly with NestJS ValidationPipe
- **Alternatives considered:** Manual validation in service layer (rejected: duplicates logic), @Min with year calculation (rejected: doesn't account for birthday)

**REG-02: Generic duplicate error message**
- **Context:** Email and phone must be unique, but revealing which field exists enables enumeration attacks
- **Decision:** Return "An account with this information already exists" for all P2002 errors
- **Rationale:** Prevents attackers from discovering registered emails/phones, follows security best practice of no user enumeration
- **Alternatives considered:** Specific field messages (rejected: security risk), silent success (rejected: confuses legitimate users)

**REG-03: 6-digit verification codes with 15-minute expiry**
- **Context:** Need balance between security (randomness) and UX (easy to type)
- **Decision:** Generate 6-digit codes using randomInt(100000, 1000000), expire in 15 minutes
- **Rationale:** 1 million possible codes provides sufficient randomness with rate limiting, 15 minutes is standard industry practice (enough time to check email, not so long to be security risk)
- **Alternatives considered:** 4-digit codes (rejected: too easy to brute force), magic links (rejected: worse mobile UX)

**REG-04: No tokens issued on registration**
- **Context:** User submits valid registration data
- **Decision:** Return only success message, no accessToken/refreshToken
- **Rationale:** Enforces email verification before authentication (2-step registration flow), aligns with security requirement that only verified users can login
- **Alternatives considered:** Issue tokens immediately (rejected: allows unverified users), issue access token only (rejected: inconsistent with auth flow)

**REG-05: Rate limiting at 3 requests per hour per IP**
- **Context:** Need to prevent registration abuse while allowing legitimate retries
- **Decision:** @Throttle({ default: { limit: 3, ttl: 3600000 } }) on register endpoint
- **Rationale:** 3 attempts allows user to fix validation errors, hourly window prevents bulk account creation, IP-based tracking available without user context
- **Alternatives considered:** 5/hour (rejected: too permissive), 1/hour (rejected: too strict for typo fixes), user-based (rejected: no user context yet)

**REG-06: Fixed nest-cli.json outDir from dist to dist/src**
- **Context:** Email templates not found at runtime (ENOENT error)
- **Decision:** Changed assets outDir from "dist" to "dist/src" in nest-cli.json
- **Rationale:** Compiled __dirname points to dist/src/email, templates must be copied to matching path structure
- **Impact:** Fixes template resolution for all compiled builds (dev and prod)

## Verification Results

All verification criteria passed:

1. **TypeScript compilation:** `npx tsc --noEmit` passes with no errors
2. **Valid registration:** Returns 201 with message, no tokens in response
3. **Duplicate detection:** Returns 409 with generic message for duplicate email/phone
4. **Age validation:** Returns 400 for users under 18
5. **Missing fields:** Returns 400 with all validation errors
6. **Database state:** Users created with isVerified=false, has verification code, expiry ~15min future
7. **Email queued:** BullMQ logs show verification-code job queued
8. **Rate limiting:** 4th request within hour returns 429

### Test Results

```bash
# Valid registration
curl POST /auth/register {"email":"test@example.com","phone":"+380991234567","password":"Test1234@","birthDate":"2000-01-15"}
→ 201 {"message":"Registration successful. Please check your email for the verification code."}

# Duplicate registration
curl POST /auth/register (same data)
→ 409 {"message":"An account with this information already exists"}

# Missing fields
curl POST /auth/register {"email":"bad"}
→ 400 with array of validation errors (email format, phone required, password strength, age required)

# Underage user
curl POST /auth/register {"birthDate":"2015-01-15"}
→ 400 {"message":["You must be at least 18 years old to register"]}

# Rate limiting
4 sequential requests
→ First 3: 201 success
→ 4th request: 429 Too Many Requests

# Database verification
SELECT * FROM users WHERE email='test@example.com'
→ isVerified=false, verificationCode IS NOT NULL, verificationCodeExpiry > NOW()
```

## Success Criteria Met

- [x] POST /auth/register accepts {email, phone, password, birthDate} and returns 201 with message
- [x] Duplicate email or phone returns 409 without revealing which field collided
- [x] Users under 18 are rejected at DTO validation (400)
- [x] 6-digit verification code stored in User record with 15-minute expiry
- [x] Verification email queued via EmailService (non-blocking)
- [x] Endpoint rate-limited to 3 requests per hour per IP

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] nest-cli.json assets outDir misconfiguration**
- **Found during:** Task 2 verification
- **Issue:** Email templates copied to dist/email/templates but code looks for dist/src/email/templates, causing ENOENT error at runtime
- **Root cause:** nest-cli.json had `outDir: "dist"` but TypeScript compiles to dist/src, so __dirname in compiled code points to dist/src/email
- **Fix:** Changed assets outDir from "dist" to "dist/src" in nest-cli.json
- **Files modified:** nest-cli.json
- **Commit:** Included in 1baefb3 (Task 2 commit)
- **Verification:** Templates now resolve correctly, app starts without errors

This was a blocking issue (Rule 3) - couldn't test registration endpoint without fixing template resolution. Fixed immediately as part of Task 2 execution.

## Dependencies Verified

**Upstream dependencies (all present):**
- PrismaService: User model with verification fields
- PasswordService: hash() method for bcrypt password hashing
- EmailService: sendVerificationCode() method for queueing emails
- CustomThrottlerGuard: Global rate limiting with Redis backend
- AllExceptionsFilter + HttpExceptionFilter: Exception handling
- PinoLogger: Structured logging

**Downstream impact:**
- Plan 03-02 (verification endpoint) will consume verificationCode/verificationCodeExpiry fields
- Plan 04-01 (login) will check isVerified flag before issuing tokens

## Next Phase Readiness

**Ready for:** Plan 03-02 (Email Verification Endpoint)

**Blockers:** None

**Notes:**
- Email delivery infrastructure working (tested in 02-04)
- Template resolution fixed for all environments
- User records created with verification codes ready for plan 03-02
- Rate limiting infrastructure proven working (3/hour registration, can be reused for 3/60s verification)

## Self-Check: PASSED

All created files exist:
- src/auth/decorators/min-age.decorator.ts ✓
- src/auth/dto/register.dto.ts ✓
- src/auth/auth.service.ts ✓
- src/auth/auth.controller.ts ✓
- src/auth/auth.module.ts ✓

All commits exist:
- 453ba8a ✓
- 1baefb3 ✓

All modified files updated:
- src/app.module.ts (AuthModule imported) ✓
- nest-cli.json (outDir fixed) ✓
