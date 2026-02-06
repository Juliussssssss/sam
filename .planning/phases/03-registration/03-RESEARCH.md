# Phase 3: Registration - Research

**Researched:** 2026-02-07
**Domain:** User registration with email verification in NestJS
**Confidence:** HIGH

## Summary

Phase 3 implements a secure registration flow with email verification codes in a NestJS application. The research focused on industry-standard approaches for handling duplicate registrations, password security, verification code generation and validation, age verification at the DTO level, and rate limiting patterns.

The standard approach combines class-validator decorators for DTO validation, bcrypt for password hashing (cost factor 12 already established), Prisma P2002 error handling for unique constraint violations, crypto.randomInt() for secure 6-digit code generation, and database-stored verification state with attempt counters and expiry timestamps.

Key findings:
- Duplicate email/phone detection should return generic 409 responses to prevent enumeration attacks
- Age verification belongs in a custom class-validator decorator, not business logic
- Verification codes should be stored with expiry timestamps and attempt counters in the User table
- P2002 Prisma errors provide field-level detail via `meta.target` array
- Rate limiting already configured (strict throttler: 3/60s available)
- Email service ready with Ukrainian templates from Phase 2

**Primary recommendation:** Build registration as two endpoints (POST /auth/register for account creation without tokens, POST /auth/verify for code verification with token issuance), validate age in a custom @MinAge(18) decorator, handle P2002 errors to return 409 with generic message, use crypto.randomInt() for codes, and track verification state in User table fields that already exist from Phase 1.

## Standard Stack

The established libraries/tools for user registration in NestJS:

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| class-validator | Latest | DTO validation with decorators | De facto standard for NestJS validation, decorator-based |
| class-transformer | Latest | DTO transformation and validation pipe | Required companion to class-validator |
| @nestjs/common ValidationPipe | Built-in | Global validation middleware | NestJS official validation infrastructure |
| bcrypt | 5.x | Password hashing | Industry standard for password hashing, already in use (Phase 1) |
| crypto (Node.js) | Built-in | Secure random number generation | Node.js crypto.randomInt() is cryptographically secure |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| Prisma | 7.x | Database ORM with error handling | Already established (Phase 1), P2002 for unique constraint violations |
| @nestjs/throttler | 6.x | Rate limiting | Already configured (Phase 2), use strict throttler (3/60s) |
| BullMQ + @nestjs-modules/mailer | Latest | Async email delivery | Already configured (Phase 2), Ukrainian templates ready |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| class-validator | Joi/Zod | class-validator is NestJS default, decorators more idiomatic |
| bcrypt | argon2/pbkdf2 | bcrypt chosen in Phase 1 (cost 12), no reason to switch |
| Prisma error handling | try/catch with findUnique first | P2002 approach avoids extra query, more efficient |

**Installation:**
```bash
# Core dependencies already installed in Phase 1 and Phase 2:
# - class-validator, class-transformer (Phase 1)
# - bcrypt (Phase 1)
# - Prisma (Phase 1)
# - @nestjs/throttler (Phase 2)
# - BullMQ + @nestjs-modules/mailer (Phase 2)

# No new dependencies needed for Phase 3
```

## Architecture Patterns

### Recommended Project Structure
```
src/
├── auth/
│   ├── auth.module.ts           # Registration + verification endpoints
│   ├── auth.controller.ts       # POST /register, POST /verify
│   ├── auth.service.ts          # Registration business logic
│   ├── dto/
│   │   ├── register.dto.ts      # Registration input validation
│   │   └── verify-code.dto.ts   # Verification code input
│   └── decorators/
│       └── min-age.decorator.ts # Custom age validation
├── password/
│   └── password.service.ts      # Password hashing (already exists from Phase 1)
├── email/
│   └── email.service.ts         # Email queueing (already exists from Phase 2)
└── common/
    └── exceptions/
        └── auth.exceptions.ts   # Custom exceptions (already exists from Phase 2)
```

### Pattern 1: Two-Endpoint Registration Flow

**What:** Split registration into two endpoints: one for account creation (no tokens), one for verification (issues tokens).

**When to use:** When email verification is mandatory before issuing authentication tokens.

**Implementation:**
```typescript
// POST /auth/register - Returns 201 without tokens
// REG-01, REG-02, REG-03, REG-04, REG-05, REG-06, REG-07, REG-08
async register(dto: RegisterDto): Promise<{ message: string }> {
  // 1. Validate DTO (age, email, phone, password)
  // 2. Hash password with bcrypt (cost 12)
  // 3. Generate 6-digit verification code
  // 4. Create user in database (may throw P2002)
  // 5. Queue verification email (async, non-blocking)
  // 6. Return success message without tokens
  return { message: 'Registration successful. Check your email for verification code.' };
}

// POST /auth/verify - Returns access and refresh tokens
// VERIFY-01, VERIFY-02, VERIFY-03, VERIFY-04
async verify(dto: VerifyCodeDto): Promise<{ accessToken: string, refreshToken: string }> {
  // 1. Find user by email
  // 2. Check code expiry (15 minutes)
  // 3. Check attempt counter (max 5)
  // 4. Compare code
  // 5. Mark user as verified
  // 6. Issue JWT tokens
  // 7. Return tokens
}
```

**Why this pattern:**
- Prevents token issuance to unverified users
- Cleaner separation of concerns
- Easier to test each step independently
- Aligns with success criteria: "receive a 201 confirmation without tokens"

### Pattern 2: Duplicate Detection with Generic 409 Response

**What:** Handle Prisma P2002 unique constraint violations and return a generic 409 response that doesn't reveal which field (email or phone) caused the collision.

**When to use:** Always, to prevent user enumeration attacks.

**Implementation:**
```typescript
// Source: https://www.prisma.io/blog/nestjs-prisma-error-handling-7D056s1kOop2
async register(dto: RegisterDto) {
  try {
    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        phone: dto.phone,
        passwordHash: await this.password.hash(dto.password),
        birthDate: dto.birthDate,
        verificationCode: this.generateCode(),
        verificationCodeExpiry: new Date(Date.now() + 15 * 60 * 1000),
        verificationAttempts: 0,
      },
    });

    // Queue email asynchronously
    await this.email.sendVerificationCode(user.email, user.verificationCode);

    return { message: 'Registration successful' };
  } catch (error) {
    // P2002: Unique constraint violation
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      // Don't reveal which field (email or phone) caused the conflict
      throw new ConflictException('User with this information already exists');
    }
    throw error;
  }
}
```

**Why this pattern:**
- Prevents email/phone enumeration (REG-03, REG-04)
- P2002 error includes `meta.target` array showing which field(s) failed, but we don't expose it
- Single try/catch handles both email and phone duplicates
- More efficient than separate findUnique checks

### Pattern 3: Custom Age Validation Decorator

**What:** Create a custom class-validator decorator `@MinAge(18)` to validate birthdate represents a user of minimum age.

**When to use:** For age verification at the DTO level before data reaches business logic.

**Implementation:**
```typescript
// Source: https://www.ivanstepanian.com/en/blog/custom-validator-nestjs
import { registerDecorator, ValidationOptions, ValidationArguments } from 'class-validator';

export function MinAge(minAge: number, validationOptions?: ValidationOptions) {
  return function (object: Object, propertyName: string) {
    registerDecorator({
      name: 'minAge',
      target: object.constructor,
      propertyName: propertyName,
      constraints: [minAge],
      options: validationOptions,
      validator: {
        validate(value: any, args: ValidationArguments) {
          const [minAge] = args.constraints;
          if (!(value instanceof Date)) return false;

          const today = new Date();
          const birthDate = new Date(value);
          let age = today.getFullYear() - birthDate.getFullYear();
          const monthDiff = today.getMonth() - birthDate.getMonth();

          // Adjust age if birthday hasn't occurred this year
          if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
            age--;
          }

          return age >= minAge;
        },
        defaultMessage(args: ValidationArguments) {
          return `You must be at least ${args.constraints[0]} years old`;
        },
      },
    });
  };
}

// Usage in RegisterDto:
export class RegisterDto {
  @IsEmail()
  email: string;

  @IsString()
  @Matches(/^\\+380\\d{9}$/, { message: 'Phone must be in format +380XXXXXXXXX' })
  phone: string;

  @IsString()
  @MinLength(8)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[@$!%*?&#])[A-Za-z\\d@$!%*?&#]{8,}$/)
  password: string;

  @IsDate()
  @Type(() => Date) // Transform string to Date
  @MinAge(18, { message: 'You must be at least 18 years old to register' })
  birthDate: Date;
}
```

**Why this pattern:**
- Validation happens before business logic (REG-05)
- Reusable decorator for any age requirement
- Follows NestJS validation conventions
- Provides clear error messages
- Prevents database writes for underage users

### Pattern 4: Secure 6-Digit Code Generation

**What:** Use Node.js crypto.randomInt() for cryptographically secure random code generation.

**When to use:** Always for verification codes, password resets, or any security-sensitive random values.

**Implementation:**
```typescript
// Source: https://dev.to/mahendra_singh_7500/generating-a-secure-6-digit-otp-in-javascript-and-nodejs-2nbo
import { randomInt } from 'crypto';

export class AuthService {
  private generateVerificationCode(): string {
    // Generate random integer between 100000 and 999999 (inclusive)
    const code = randomInt(100000, 1000000);
    return code.toString();
  }
}
```

**Why this pattern:**
- Cryptographically secure (crypto.randomInt uses OS entropy)
- No modulo bias (unlike Math.random() % 1000000)
- Zero-padded automatically by range (100000-999999)
- No external dependencies (built-in Node.js crypto module)

### Pattern 5: Verification State in Database

**What:** Store verification code, expiry timestamp, and attempt counter in User table fields.

**When to use:** For verification flows where state must persist across requests and survive app restarts.

**Database fields (already exist from Phase 1 schema):**
```prisma
model User {
  // ... other fields

  // Verification
  isVerified              Boolean   @default(false)
  verificationCode        String?
  verificationCodeExpiry  DateTime?
  verificationAttempts    Int       @default(0)
}
```

**Implementation:**
```typescript
async verifyEmail(email: string, code: string) {
  const user = await this.prisma.user.findUnique({ where: { email } });

  if (!user || !user.verificationCode) {
    throw new BadRequestException('Invalid verification request');
  }

  // VERIFY-02: Check expiry (15 minutes)
  if (new Date() > user.verificationCodeExpiry) {
    throw new BadRequestException('Verification code has expired');
  }

  // VERIFY-03: Check attempt counter (max 5)
  if (user.verificationAttempts >= 5) {
    throw new BadRequestException('Too many failed attempts. Request a new code.');
  }

  // Compare code (constant-time comparison recommended but not critical for 6-digit codes)
  if (user.verificationCode !== code) {
    // Increment attempt counter
    await this.prisma.user.update({
      where: { id: user.id },
      data: { verificationAttempts: { increment: 1 } },
    });
    throw new BadRequestException('Invalid verification code');
  }

  // VERIFY-04: Mark as verified and clear verification fields
  await this.prisma.user.update({
    where: { id: user.id },
    data: {
      isVerified: true,
      verificationCode: null,
      verificationCodeExpiry: null,
      verificationAttempts: 0,
    },
  });

  // Issue tokens (using JwtService from Phase 1)
  return this.jwt.generateTokens(user.id);
}
```

**Why this pattern:**
- Persists across app restarts (not in-memory)
- Single source of truth
- Easy to implement rate limiting (attempt counter)
- Easy to implement expiry (timestamp comparison)
- Fields already exist in schema

### Pattern 6: Resend Verification Code

**What:** Endpoint to resend verification code that invalidates old codes and resets attempt counter.

**When to use:** When users don't receive the initial code or it expires.

**Implementation:**
```typescript
// VERIFY-05: Resend invalidates old codes
// VERIFY-06: Rate limited (3/hour per email, 60s between requests)
@Throttle({ strict: { limit: 3, ttl: 60000 } }) // 3 requests per 60 seconds
async resendVerificationCode(email: string) {
  const user = await this.prisma.user.findUnique({ where: { email } });

  if (!user) {
    // Don't reveal if user exists (enumeration prevention)
    throw new BadRequestException('Invalid request');
  }

  if (user.isVerified) {
    throw new BadRequestException('Email already verified');
  }

  // Generate new code and reset state
  const newCode = this.generateVerificationCode();
  await this.prisma.user.update({
    where: { id: user.id },
    data: {
      verificationCode: newCode,
      verificationCodeExpiry: new Date(Date.now() + 15 * 60 * 1000),
      verificationAttempts: 0, // Reset counter
    },
  });

  // Queue email
  await this.email.sendVerificationCode(user.email, newCode);

  return { message: 'Verification code sent' };
}
```

**Why this pattern:**
- Invalidates old codes (prevents parallel attacks)
- Resets attempt counter (gives user fresh attempts)
- Rate limited to prevent abuse
- Generic error messages prevent enumeration

### Anti-Patterns to Avoid

- **Revealing which field caused duplicate:** Never return "Email already exists" or "Phone already exists" separately. Always return a generic 409 message. This prevents attackers from enumerating registered emails/phones.

- **Storing plain text codes:** Always store codes as-is (not hashed) because they're short-lived (15 min) and need exact comparison. However, never log them.

- **Using Math.random() for codes:** Math.random() is not cryptographically secure and has distribution bias. Always use crypto.randomInt().

- **Sending tokens before verification:** Never issue JWT tokens in the registration response. Wait until email verification succeeds (VERIFY-04).

- **Unlimited verification attempts:** Always enforce attempt limits (5 max) to prevent brute-force attacks on 6-digit codes.

- **No rate limiting on resend:** Always rate-limit resend endpoints to prevent email spam and enumeration attacks.

## Don't Hand-Roll

Problems that look simple but have existing solutions:

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Age validation | Manual date math in service | Custom @MinAge() decorator | Reusable, testable, follows NestJS conventions, keeps validation in DTO layer |
| Duplicate detection | Separate findUnique checks | Catch P2002 error | More efficient (one query instead of three), handles race conditions |
| Secure random numbers | Math.random() or date-based | crypto.randomInt() | Cryptographically secure, no modulo bias, built-in Node.js |
| Password hashing | Custom hashing | bcrypt with cost 12 | Industry standard, already established in Phase 1 |
| Rate limiting | Custom middleware | @nestjs/throttler | Already configured, Redis-backed, automatic cleanup |
| Email delivery | Blocking SMTP calls | BullMQ + EmailService | Already configured, async, retries, Ukrainian templates |
| Verification state | Redis/cache | Prisma User table | Already exists, persists across restarts, single source of truth |

**Key insight:** NestJS ecosystem and Phase 1-2 infrastructure provide everything needed. No custom implementations required.

## Common Pitfalls

### Pitfall 1: Revealing Duplicate Information in Error Messages

**What goes wrong:** Returning "Email already registered" or "Phone already registered" allows attackers to enumerate registered users.

**Why it happens:** Developers want to provide helpful error messages, not realizing the security implications.

**How to avoid:**
- Always return generic 409 responses: "User with this information already exists"
- Catch P2002 errors and don't inspect `meta.target` in the response
- Never use separate checks that return different messages

**Warning signs:**
- Error messages mention "email" or "phone" explicitly
- Different error messages for email vs phone duplicates
- Using findUnique before create to provide "better" error messages

**Source:** https://www.drupal.org/project/drupal/issues/2346389 (Prevent registered email address enumeration)

### Pitfall 2: Hashing Verification Codes

**What goes wrong:** Developers hash 6-digit verification codes "for security", making comparison require bcrypt.compare() and preventing code lookups.

**Why it happens:** Misunderstanding of when hashing is appropriate. Hashing is for long-term secrets (passwords), not short-lived tokens.

**How to avoid:**
- Store 6-digit codes in plain text
- Rely on expiry (15 minutes) and attempt limits (5 max) for security
- Never log codes (not in responses, not in logs)
- Codes are effectively single-use (verified users have code cleared)

**Warning signs:**
- Calling bcrypt.hash() on verification codes
- Complex comparison logic in verify endpoint
- Performance issues with verification (bcrypt.compare is slow)

### Pitfall 3: No Rate Limiting on Verification Endpoint

**What goes wrong:** Attackers can brute-force 6-digit codes (1 million possibilities) if unlimited attempts are allowed.

**Why it happens:** Developers focus on the attempt counter (5 max) but forget IP-based rate limiting.

**How to avoid:**
- Apply @Throttle() decorator to both verify and resend endpoints
- Use strict throttler profile (3 requests per 60 seconds)
- Combine with per-user attempt counter for defense in depth
- Lock account or require resend after 5 failed attempts

**Warning signs:**
- No @Throttle() decorator on /verify endpoint
- Only per-user attempt counting, no IP-based limits
- Resend endpoint not rate limited

**Source:** https://www.twilio.com/docs/verify/developer-best-practices ("5 attempts per minute makes chance of correct code basically zero")

### Pitfall 4: Synchronous Email Sending Blocking HTTP Response

**What goes wrong:** Calling SMTP synchronously in the registration endpoint makes responses slow (2-5 seconds) and creates failure points.

**Why it happens:** Developers unfamiliar with async job queues treat email like any other function call.

**How to avoid:**
- Always queue emails via EmailService (BullMQ)
- Never await email delivery in HTTP handlers
- Return immediately after queueing job
- BullMQ handles retries and failures

**Warning signs:**
- Registration endpoint takes >1 second to respond
- Registration fails if SMTP is down
- Timeout errors in registration tests

**Already solved:** Phase 2 EmailService uses BullMQ, returns immediately after queueing.

### Pitfall 5: Age Validation in Business Logic Instead of DTO

**What goes wrong:** Age validation in the service layer means database writes can occur before age is checked, or validation is inconsistent across endpoints.

**Why it happens:** Developers unfamiliar with custom class-validator decorators put validation in services.

**How to avoid:**
- Create @MinAge() decorator for DTO validation
- ValidationPipe rejects requests before they reach services
- No database calls for invalid data
- Consistent validation across all endpoints that accept birthdate

**Warning signs:**
- Age calculation in auth.service.ts
- Database user created then deleted when age validation fails
- Inconsistent age validation across endpoints

### Pitfall 6: Not Resetting Attempt Counter on Code Resend

**What goes wrong:** Users stuck after 5 failed attempts even after requesting a new code.

**Why it happens:** Developers forget that a new code should give fresh attempts.

**How to avoid:**
- Reset verificationAttempts to 0 when generating new code
- Invalidate old code (overwrite verificationCode field)
- Update expiry timestamp

**Warning signs:**
- Users reporting "too many attempts" error immediately after resend
- Attempt counter never resets
- Old codes still work after resend

## Code Examples

Verified patterns from official sources and research:

### Registration Endpoint with P2002 Handling

```typescript
// POST /auth/register
// REG-01 through REG-08
@Post('register')
@Throttle({ strict: { limit: 3, ttl: 3600000 } }) // 3 per hour
async register(@Body() dto: RegisterDto) {
  try {
    // Hash password (Phase 1 PasswordService, cost 12)
    const passwordHash = await this.password.hash(dto.password);

    // Generate verification code
    const code = this.generateVerificationCode();

    // Create user
    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        phone: dto.phone,
        passwordHash,
        birthDate: dto.birthDate,
        verificationCode: code,
        verificationCodeExpiry: new Date(Date.now() + 15 * 60 * 1000), // 15 min
        verificationAttempts: 0,
        isVerified: false,
      },
    });

    // Queue verification email (non-blocking)
    await this.email.sendVerificationCode(user.email, code);

    return {
      statusCode: 201,
      message: 'Registration successful. Check your email for verification code.',
    };
  } catch (error) {
    // REG-03, REG-04: Handle duplicate email or phone
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      // Don't reveal which field caused conflict
      throw new ConflictException('User with this information already exists');
    }
    throw error;
  }
}

private generateVerificationCode(): string {
  return randomInt(100000, 1000000).toString();
}
```

### Registration DTO with Custom Age Validator

```typescript
// src/auth/dto/register.dto.ts
import { IsEmail, IsString, Matches, MinLength, IsDate } from 'class-validator';
import { Type } from 'class-transformer';
import { MinAge } from '../decorators/min-age.decorator';

export class RegisterDto {
  @IsEmail()
  email: string;

  @IsString()
  @Matches(/^\+380\d{9}$/, { message: 'Phone must be in format +380XXXXXXXXX' })
  phone: string;

  @IsString()
  @MinLength(8)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#])[A-Za-z\d@$!%*?&#]{8,}$/, {
    message: 'Password must contain lowercase, uppercase, number, and symbol',
  })
  password: string;

  @IsDate()
  @Type(() => Date) // Transform string to Date
  @MinAge(18, { message: 'You must be at least 18 years old to register' })
  birthDate: Date;
}
```

### Verification Endpoint with Attempt Limiting

```typescript
// POST /auth/verify
// VERIFY-01 through VERIFY-04
@Post('verify')
@Throttle({ strict: { limit: 3, ttl: 60000 } }) // 3 per 60 seconds
async verify(@Body() dto: VerifyCodeDto) {
  const user = await this.prisma.user.findUnique({
    where: { email: dto.email },
  });

  if (!user || !user.verificationCode) {
    throw new BadRequestException('Invalid verification request');
  }

  // VERIFY-02: Check expiry
  if (new Date() > user.verificationCodeExpiry) {
    throw new BadRequestException('Verification code has expired. Request a new code.');
  }

  // VERIFY-03: Check attempts
  if (user.verificationAttempts >= 5) {
    throw new BadRequestException('Too many failed attempts. Request a new code.');
  }

  // Compare code
  if (user.verificationCode !== dto.code) {
    await this.prisma.user.update({
      where: { id: user.id },
      data: { verificationAttempts: { increment: 1 } },
    });
    throw new BadRequestException('Invalid verification code');
  }

  // VERIFY-04: Mark as verified
  await this.prisma.user.update({
    where: { id: user.id },
    data: {
      isVerified: true,
      verificationCode: null,
      verificationCodeExpiry: null,
      verificationAttempts: 0,
    },
  });

  // Issue tokens (Phase 1 JwtService)
  const tokens = await this.jwt.generateTokens(user.id);

  return {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
  };
}
```

### Resend Verification Code Endpoint

```typescript
// POST /auth/resend-verification
// VERIFY-05, VERIFY-06
@Post('resend-verification')
@Throttle({ strict: { limit: 3, ttl: 3600000 } }) // 3 per hour
async resendVerification(@Body() dto: ResendVerificationDto) {
  const user = await this.prisma.user.findUnique({
    where: { email: dto.email },
  });

  if (!user) {
    // Don't reveal if user exists
    return { message: 'If the email exists, a verification code has been sent' };
  }

  if (user.isVerified) {
    throw new BadRequestException('Email already verified');
  }

  // VERIFY-05: Generate new code (invalidates old)
  const newCode = this.generateVerificationCode();

  // VERIFY-06: Reset attempts and update expiry
  await this.prisma.user.update({
    where: { id: user.id },
    data: {
      verificationCode: newCode,
      verificationCodeExpiry: new Date(Date.now() + 15 * 60 * 1000),
      verificationAttempts: 0,
    },
  });

  // Queue email (non-blocking)
  await this.email.sendVerificationCode(user.email, newCode);

  return { message: 'Verification code sent' };
}
```

### Custom @MinAge() Decorator

```typescript
// src/auth/decorators/min-age.decorator.ts
import {
  registerDecorator,
  ValidationOptions,
  ValidationArguments,
} from 'class-validator';

export function MinAge(minAge: number, validationOptions?: ValidationOptions) {
  return function (object: Object, propertyName: string) {
    registerDecorator({
      name: 'minAge',
      target: object.constructor,
      propertyName: propertyName,
      constraints: [minAge],
      options: validationOptions,
      validator: {
        validate(value: any, args: ValidationArguments) {
          const [minAge] = args.constraints;

          if (!(value instanceof Date)) {
            return false;
          }

          const today = new Date();
          const birthDate = new Date(value);

          // Calculate age
          let age = today.getFullYear() - birthDate.getFullYear();
          const monthDiff = today.getMonth() - birthDate.getMonth();

          // Adjust if birthday hasn't occurred this year
          if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
            age--;
          }

          return age >= minAge;
        },
        defaultMessage(args: ValidationArguments) {
          return `You must be at least ${args.constraints[0]} years old`;
        },
      },
    });
  };
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Email verification links | 6-digit codes | ~2020 | Better mobile UX, codes can be auto-filled, less friction |
| Separate validation library (Joi) | class-validator decorators | NestJS v5+ | Decorator-based validation is more idiomatic in NestJS |
| Math.random() for codes | crypto.randomInt() | Node.js v14.10.0 (2020) | Cryptographically secure, no modulo bias |
| In-memory verification state | Database-backed | Always preferred | Survives restarts, works across instances, single source of truth |
| Separate attempt tracking systems | Database counter fields | Modern best practice | Simpler, no external dependencies, atomic operations |

**Deprecated/outdated:**
- **Email verification links with tokens:** Still valid but 6-digit codes chosen in PROJECT.md for better mobile UX
- **Math.random() for security-sensitive values:** Never use, crypto.randomInt() is the standard
- **Revealing duplicate field in errors:** Was common, now considered security vulnerability (enumeration attack)

## Open Questions

Things that couldn't be fully resolved:

1. **Should verification codes be rate-limited per-email or per-IP?**
   - What we know: Requirements specify "3/hour per email" (VERIFY-06), IP-based rate limiting already configured
   - What's unclear: Whether both should be enforced simultaneously
   - Recommendation: Use @Throttle() for IP-based (3/60s strict) and add custom email-based tracking if needed. Start with IP-based only (simpler), add email-based if abuse occurs.

2. **Should resend endpoint use different rate limits for resend vs initial verification?**
   - What we know: VERIFY-06 specifies "3/hour per email, 60s between requests"
   - What's unclear: Whether "60s between requests" means 1 per 60s (stricter) or just minimum delay
   - Recommendation: Interpret as "minimum 60s between requests" = 1 per 60s, but allow burst of 3 within an hour. Use @Throttle({ strict: { limit: 3, ttl: 3600000 } }) and rely on Redis TTL.

3. **Should verification codes be case-sensitive?**
   - What we know: 6-digit codes are numeric (100000-999999)
   - What's unclear: N/A, codes are numeric
   - Recommendation: No issue, numeric codes have no case sensitivity.

## Sources

### Primary (HIGH confidence)
- [Prisma Error Reference](https://www.prisma.io/docs/orm/reference/error-reference) - P2002 unique constraint violations
- [Prisma Exception Handling Guide](https://www.prisma.io/docs/orm/prisma-client/debugging-and-troubleshooting/handling-exceptions-and-errors) - Error handling patterns
- [Building a REST API with NestJS and Prisma: Error Handling](https://www.prisma.io/blog/nestjs-prisma-error-handling-7D056s1kOop2) - Exception filter patterns for P2002
- [Node.js crypto module](https://nodejs.org/api/crypto.html) - crypto.randomInt() for secure random generation

### Secondary (MEDIUM confidence)
- [Custom DTO validators in NestJS using class-validator](https://www.ivanstepanian.com/en/blog/custom-validator-nestjs) - Custom @MinAge() decorator pattern
- [Generating a Secure 6-Digit OTP in JavaScript and Node.js](https://dev.to/mahendra_singh_7500/generating-a-secure-6-digit-otp-in-javascript-and-nodejs-2nbo) - crypto.randomInt() implementation
- [Twilio Verify Best Practices](https://www.twilio.com/docs/verify/developer-best-practices) - Rate limiting recommendations (5 attempts/min)
- [Mastering Data Validation in NestJS](https://medium.com/@ahureinebenezer/mastering-data-validation-in-nestjs-a-complete-guide-with-class-validator-and-class-transformer-02a029db6ecf) - class-validator patterns
- [How to Add Validation with class-validator in NestJS](https://oneuptime.com/blog/post/2026-02-02-nestjs-class-validator/view) - DTO validation guide
- [Encrypting Passwords in NestJS with bcrypt](https://medium.com/@awaisshaikh94/encrypting-passwords-in-nestjs-with-the-robust-hashing-mechanism-of-bcrypt-e052c7a499a3) - bcrypt best practices

### Tertiary (LOW confidence)
- [NestJS Authentication Series: User Registration](https://pietrzakadrian.com/blog/nestjs-authentication-series/user-registration/) - General patterns (not verified with official docs)
- [409 Conflict Error - HTTP Status Code Explained](https://www.resultfirst.com/blog/http-status-code/409-status-code/) - When to use 409 status
- [Prevent registered email address enumeration](https://www.drupal.org/project/drupal/issues/2346389) - Security discussion on enumeration
- [Comparing OTP Verification Methods](https://dev.to/yash_soni_11a2ffd3d4a25d6/comparing-otp-verification-methods-database-cache-and-jwt-based-approaches-338n) - OTP storage patterns

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - All libraries already in use from Phase 1 and Phase 2, verified in official docs
- Architecture: HIGH - Patterns verified with Prisma and NestJS official documentation and blog posts
- Pitfalls: HIGH - Based on security best practices (enumeration prevention, rate limiting) and research findings

**Research date:** 2026-02-07
**Valid until:** 2026-03-07 (30 days - stable domain with established patterns)
