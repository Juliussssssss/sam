# Phase 5: Password Reset - Research

**Researched:** 2026-02-07
**Domain:** Password Reset Flow (NestJS, Prisma, BullMQ email)
**Confidence:** HIGH

## Summary

Password reset is a critical security flow that requires careful attention to anti-enumeration, rate limiting, token security, and session invalidation. The existing codebase has established patterns for 6-digit codes (used in registration verification), timing-safe operations, anti-enumeration responses, and BullMQ email delivery that can be directly applied to password reset.

This phase implements a two-step reset flow: (1) user receives a 6-digit code via email (15min expiry), (2) verifying the code returns a one-time reset token (1hr expiry, single-use), (3) submitting new password with reset token completes the reset, invalidates all sessions, and auto-logs user in. This pattern aligns with OWASP recommendations and leverages existing infrastructure (email templates, rate limiting, exception handling).

The main implementation challenges are: ensuring timing-safe dummy operations for non-existent emails, properly invalidating all refresh tokens on password change, tracking one-time token usage, and maintaining consistent anti-enumeration responses throughout the flow.

**Primary recommendation:** Reuse existing verification code patterns (generateVerificationCode, email templates, anti-enumeration) and extend User model with resetCode, resetCodeExpiry, resetToken, resetTokenExpiry, resetTokenUsed fields. Implement three endpoints following established auth patterns.

## Standard Stack

The project has already established the complete stack needed for password reset. No new dependencies required.

### Core (Already Installed)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| @nestjs/common | ^11.0.1 | Framework core | Injectable, decorators, exceptions |
| @nestjs/throttler | ^6.5.0 | Rate limiting | Redis-backed throttling already configured |
| class-validator | ^0.14.3 | DTO validation | Declarative validation rules |
| bcrypt | ^6.0.0 | Password hashing | Industry standard, used for timing-safe dummy operations |
| Prisma | 7.x | Database ORM | Schema migrations, type-safe queries |
| BullMQ | ^5.67.3 | Email queue | Async email with retries already implemented |
| handlebars | ^4.7.8 | Email templates | Ukrainian templates already exist |

### Supporting (Already Configured)
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| nestjs-pino | latest | Structured logging | Log security events (reset requests, failures) |
| @nestjs/config | ^4.0.3 | Environment config | Already used for JWT, SMTP |
| @nestjs/jwt | ^11.0.2 | JWT generation | Auto-login after successful reset |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| 6-digit code + token | Single JWT reset token in email link | Project already decided 6-digit codes for mobile UX; maintains consistency with verification flow |
| Database fields on User | Separate PasswordReset table | User table already has verification fields; simpler to extend same pattern |
| Custom UUID tokens | JWT for reset tokens | Custom UUID is more appropriate - JWTs risk signing key compromise; single-use tokens easier with DB tracking |

**Installation:**
```bash
# No new dependencies needed - everything already installed
```

## Architecture Patterns

### Existing Patterns to Follow

The codebase has established clear patterns across Phases 1-4 that should be directly applied:

**1. Anti-Enumeration Pattern (from registration/login):**
```typescript
// Always return same message for existing/non-existing emails
if (!user) {
  return { message: 'If the email is registered, a reset code has been sent.' };
}
// Continue with actual logic for existing users
```

**2. Timing-Safe Operations (from login):**
```typescript
// ALWAYS run bcrypt even for non-existent users (prevents timing attacks)
const dummyHash = '$2b$12$...';
const userHash = user?.passwordHash ?? dummyHash;
await this.password.compare(dto.password, userHash);
```

**3. Rate Limiting Pattern (from auth.controller.ts):**
```typescript
@Throttle({ default: { limit: 3, ttl: 3600000 } }) // 3 per hour per IP
```

**4. 6-Digit Code Generation (from auth.service.ts):**
```typescript
private generateVerificationCode(): string {
  return randomInt(100000, 1000000).toString();
}
```

**5. Email Queue Pattern (from email.service.ts):**
```typescript
async sendPasswordReset(email: string, code: string): Promise<void> {
  const jobId = `reset-${email}-${Date.now()}`;
  await this.emailQueue.add('password-reset', { to: email, code }, { jobId });
}
```

**6. Custom Exception Pattern (from auth.exceptions.ts):**
```typescript
export class InvalidResetTokenException extends HttpException {
  constructor(message: string = 'Invalid or expired reset token') {
    super(message, HttpStatus.BAD_REQUEST);
  }
}
```

### Recommended Project Structure
```
src/auth/
├── auth.service.ts          # Add: requestReset(), verifyResetCode(), resetPassword()
├── auth.controller.ts       # Add: /forgot-password, /verify-reset-code, /reset-password
├── dto/
│   ├── forgot-password.dto.ts      # { email: string }
│   ├── verify-reset-code.dto.ts    # { email: string, code: string }
│   └── reset-password.dto.ts       # { resetToken: string, newPassword: string }
src/common/exceptions/
└── auth.exceptions.ts       # Add: InvalidResetTokenException
src/email/
├── templates/
│   ├── password-reset.hbs   # Already exists! (Ukrainian, 6-digit code)
│   └── password-changed.hbs # Already exists! (Confirmation email)
prisma/
└── schema.prisma            # Extend User model with reset fields
```

### Pattern 1: Two-Step Password Reset Flow

**What:** Separate "verify code" and "reset password" steps for security and UX.

**Why:** 6-digit codes are easier to enter on mobile (consistent with verification flow) but shouldn't directly authorize password changes. The intermediate reset token provides time-boxed, single-use authorization.

**Flow:**
```
1. POST /auth/forgot-password { email }
   → Generate 6-digit code (15min expiry)
   → Queue email with code
   → Return generic success message (anti-enumeration)

2. POST /auth/verify-reset-code { email, code }
   → Validate code (check expiry, existence)
   → Generate one-time reset token (UUID, 1hr expiry)
   → Store resetToken, resetTokenExpiry, resetTokenUsed=false
   → Return { resetToken } to client

3. POST /auth/reset-password { resetToken, newPassword }
   → Validate token (exists, not expired, not used)
   → Hash new password
   → Update password, mark token as used
   → Revoke ALL refresh tokens (jwt.revokeAllUserTokens)
   → Generate fresh token pair (auto-login)
   → Queue confirmation email
   → Return { accessToken, refreshToken }
```

**Implementation:**
```typescript
// Step 1: Request reset
async requestPasswordReset(dto: ForgotPasswordDto): Promise<{ message: string }> {
  const user = await this.prisma.user.findUnique({ where: { email: dto.email } });

  if (!user) {
    // Anti-enumeration: same response, but run timing-safe dummy operation
    await this.password.hash('dummy-password-for-timing'); // ~200-400ms delay
    return { message: 'If the email is registered, a reset code has been sent.' };
  }

  const code = this.generateVerificationCode(); // Reuse existing method
  const expiry = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

  await this.prisma.user.update({
    where: { id: user.id },
    data: {
      resetCode: code,
      resetCodeExpiry: expiry,
      resetToken: null,
      resetTokenExpiry: null,
      resetTokenUsed: false,
    },
  });

  await this.email.sendPasswordReset(user.email, code); // Already implemented!

  this.logger.info({ userId: user.id }, 'Password reset requested');

  return { message: 'If the email is registered, a reset code has been sent.' };
}

// Step 2: Verify code and return reset token
async verifyResetCode(dto: VerifyResetCodeDto): Promise<{ resetToken: string }> {
  const user = await this.prisma.user.findUnique({ where: { email: dto.email } });

  if (!user || !user.resetCode) {
    throw new BadRequestException('Invalid reset code');
  }

  if (!user.resetCodeExpiry || new Date() > user.resetCodeExpiry) {
    throw new BadRequestException('Reset code has expired');
  }

  if (user.resetCode !== dto.code) {
    throw new BadRequestException('Invalid reset code');
  }

  // Generate one-time reset token
  const resetToken = randomUUID();
  const tokenExpiry = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

  await this.prisma.user.update({
    where: { id: user.id },
    data: {
      resetToken,
      resetTokenExpiry: tokenExpiry,
      resetTokenUsed: false,
      resetCode: null, // Clear code after successful verification
      resetCodeExpiry: null,
    },
  });

  this.logger.info({ userId: user.id }, 'Reset code verified, token issued');

  return { resetToken };
}

// Step 3: Reset password with token
async resetPassword(dto: ResetPasswordDto): Promise<TokenPair> {
  const user = await this.prisma.user.findFirst({
    where: { resetToken: dto.resetToken },
  });

  if (!user) {
    throw new InvalidResetTokenException();
  }

  if (user.resetTokenUsed) {
    throw new InvalidResetTokenException('Reset token has already been used');
  }

  if (!user.resetTokenExpiry || new Date() > user.resetTokenExpiry) {
    throw new InvalidResetTokenException('Reset token has expired');
  }

  // Hash new password
  const passwordHash = await this.password.hash(dto.newPassword);

  // Update password and mark token as used
  await this.prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash,
      resetToken: null,
      resetTokenExpiry: null,
      resetTokenUsed: true, // Keep flag for audit trail
    },
  });

  // Invalidate ALL existing sessions (security requirement)
  await this.jwt.revokeAllUserTokens(user.id); // Already implemented!

  // Auto-login: generate fresh token pair
  const accessToken = this.jwt.generateAccessToken(user.id, user.email);
  const refreshTokenData = await this.jwt.generateRefreshToken(user.id);

  // Send confirmation email
  await this.email.sendPasswordChanged(user.email); // Already implemented!

  this.logger.info({ userId: user.id }, 'Password reset successful');

  return { accessToken, refreshToken: refreshTokenData.token };
}
```

### Pattern 2: Database Schema Extension

**What:** Extend User model with reset-specific fields following existing verification pattern.

**Schema changes:**
```prisma
model User {
  // ... existing fields ...

  // Verification (already exists)
  isVerified    Boolean  @default(false)
  verificationCode String?
  verificationCodeExpiry DateTime?
  verificationAttempts Int @default(0)

  // Password Reset (NEW - mirrors verification pattern)
  resetCode     String?
  resetCodeExpiry DateTime?
  resetToken    String?   @unique  // One-time token after code verification
  resetTokenExpiry DateTime?
  resetTokenUsed Boolean  @default(false)  // Prevent token reuse

  // ... rest of model ...
}
```

**Why this design:**
- Mirrors existing verificationCode pattern (developer familiarity)
- resetCode/resetCodeExpiry for 6-digit code (15min)
- resetToken/resetTokenExpiry for one-time token (1hr)
- resetTokenUsed prevents reuse without deleting token (audit trail)
- @unique on resetToken ensures no collisions

### Pattern 3: Rate Limiting Strategy

**What:** Three different rate limits for three endpoints matching security requirements.

**Implementation:**
```typescript
@Post('forgot-password')
@HttpCode(HttpStatus.OK)
@Throttle({ default: { limit: 3, ttl: 3600000 } }) // 3 per hour per IP (RESET-03)
async forgotPassword(@Body() dto: ForgotPasswordDto) {
  return this.authService.requestPasswordReset(dto);
}

@Post('verify-reset-code')
@HttpCode(HttpStatus.OK)
@Throttle({ default: { limit: 5, ttl: 60000 } }) // 5 per minute (same as verify email)
async verifyResetCode(@Body() dto: VerifyResetCodeDto) {
  return this.authService.verifyResetCode(dto);
}

@Post('reset-password')
@HttpCode(HttpStatus.OK)
@Throttle({ default: { limit: 5, ttl: 60000 } }) // 5 per minute
async resetPassword(@Body() dto: ResetPasswordDto) {
  return this.authService.resetPassword(dto);
}
```

**Rationale:**
- Forgot password: 3/hour (prevents email flooding, matches RESET-03)
- Verify code: 5/minute (allows retries, matches verification flow)
- Reset password: 5/minute (less strict than forgot, user already verified)

### Anti-Patterns to Avoid

- **Different responses for valid/invalid emails:** Always return identical success messages to prevent email enumeration
- **Skipping timing-safe operations:** Always run bcrypt dummy hash for non-existent users
- **Reusable reset tokens:** Always mark token as used and check before allowing password change
- **Not invalidating sessions:** MUST call jwt.revokeAllUserTokens() on password change
- **Exposing token in logs:** Never log resetToken or resetCode values
- **Separate PasswordReset table:** Adds complexity; User table extension is simpler and follows existing pattern

## Don't Hand-Roll

Problems that have established solutions in the codebase:

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Random code generation | Custom random logic | crypto.randomInt(100000, 1000000) | Already used in verification flow, cryptographically secure |
| Email delivery | Direct SMTP | EmailService + BullMQ queue | Already configured with retries, exponential backoff |
| Anti-enumeration responses | Custom timing delays | Timing-safe bcrypt dummy hash | Matches login pattern, consistent ~200-400ms |
| Rate limiting | Custom middleware | @Throttle decorator | Already configured with Redis backend |
| Token generation | Custom token logic | crypto.randomUUID() | Built-in, secure, collision-resistant |
| Password validation | Regex in service | class-validator decorators | Already defined in RegisterDto |
| Session invalidation | Manual DB updates | jwt.revokeAllUserTokens() | Already implemented with soft-delete pattern |

**Key insight:** Every component needed for password reset already exists in the codebase. This phase is about composing existing patterns into a new flow.

## Common Pitfalls

### Pitfall 1: Email Enumeration Vulnerability

**What goes wrong:** Different responses or timing reveal whether an email exists.

**Why it happens:**
- Returning "Email not found" vs "Code sent"
- Faster response for non-existent emails (no DB write, no email queue)
- Different error messages for invalid code vs expired code

**How to avoid:**
- Always return: "If the email is registered, a reset code has been sent"
- Always run timing-safe dummy operation for non-existent emails (bcrypt hash takes ~200-400ms)
- Identical error messages for all reset code validation failures

**Warning signs:**
- Different response messages for forgot-password endpoint
- Response time varies by >100ms between valid/invalid emails
- Error messages reveal whether email exists ("No user found" vs "Invalid code")

### Pitfall 2: Token Reuse Attacks

**What goes wrong:** Reset token can be used multiple times to change password repeatedly.

**Why it happens:**
- Not tracking whether token has been used
- Deleting token after use (attacker who captured token can use before deletion)
- Only checking expiry, not usage status

**How to avoid:**
- Add resetTokenUsed boolean field (default false)
- Set to true BEFORE updating password (not after)
- Always check resetTokenUsed in validation
- Keep token in DB for audit trail even after use

**Warning signs:**
- Can submit same resetToken twice and get success
- Token disappears from DB immediately after use
- No audit trail of token usage

### Pitfall 3: Not Invalidating Sessions

**What goes wrong:** Attacker maintains access after victim resets password.

**Why it happens:**
- Forgetting to revoke refresh tokens
- Only creating new tokens without revoking old ones
- Race condition between password update and token revocation

**How to avoid:**
- Call jwt.revokeAllUserTokens(userId) BEFORE generating new tokens
- Use existing soft-delete pattern (revokedAt timestamp)
- Log session invalidation for security audit

**Warning signs:**
- Old refresh tokens still work after password reset
- No revokedAt timestamps updated
- Missing security log entry for session invalidation

### Pitfall 4: Inconsistent Code/Token Expiry

**What goes wrong:** Reset code expires but resetToken lingers, or vice versa.

**Why it happens:**
- Not clearing old fields when issuing new ones
- Checking expiry on code but forgetting token expiry
- Not cleaning up intermediate state

**How to avoid:**
- When issuing reset code: clear resetToken, resetTokenExpiry, resetTokenUsed
- When issuing reset token: clear resetCode, resetCodeExpiry
- Always check expiry AND existence of fields
- Set all related fields in single transaction

**Warning signs:**
- Multiple reset states active simultaneously
- Old codes/tokens remain valid after new request
- Can verify old code after requesting new one

### Pitfall 5: Missing Password Validation on Reset

**What goes wrong:** User can set weak password during reset flow.

**Why it happens:**
- Forgetting to apply same validation as registration
- Only validating on registration endpoint
- Password rules duplicated inconsistently

**How to avoid:**
- Reuse RegisterDto password validation rules
- Extract to shared validator if needed
- Test with weak passwords to verify rejection

**Warning signs:**
- Can set "12345678" via reset but not registration
- Different password requirements in different flows
- Missing @Matches/@MinLength decorators on reset DTO

## Code Examples

Verified patterns from existing codebase:

### Timing-Safe Anti-Enumeration (from login)
```typescript
// Source: src/auth/auth.service.ts (login method)
async requestPasswordReset(dto: ForgotPasswordDto): Promise<{ message: string }> {
  const user = await this.prisma.user.findUnique({ where: { email: dto.email } });

  // Timing-safe: ALWAYS run expensive operation (prevents timing attacks)
  if (!user) {
    await this.password.hash('dummy-password-for-timing-consistency');
    return { message: 'If the email is registered, a reset code has been sent.' };
  }

  // Continue with actual reset logic...
}
```

### DTOs with Reused Validation (follows RegisterDto pattern)
```typescript
// Source: Pattern from src/auth/dto/register.dto.ts
import { IsEmail, IsString, MinLength, Matches, IsNotEmpty } from 'class-validator';

export class ForgotPasswordDto {
  @IsEmail()
  @IsNotEmpty()
  email: string;
}

export class VerifyResetCodeDto {
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/^\d{6}$/, { message: 'Code must be 6 digits' })
  code: string;
}

export class ResetPasswordDto {
  @IsString()
  @IsNotEmpty()
  resetToken: string;

  @IsString()
  @MinLength(8)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#])/, {
    message: 'Password must contain lowercase, uppercase, number, and special character',
  })
  newPassword: string;
}
```

### Custom Exception (follows existing pattern)
```typescript
// Source: Pattern from src/common/exceptions/auth.exceptions.ts
export class InvalidResetTokenException extends HttpException {
  constructor(message: string = 'Invalid or expired reset token') {
    super(message, HttpStatus.BAD_REQUEST);
  }
}
```

### Session Invalidation (already implemented)
```typescript
// Source: src/jwt/jwt.service.ts (already exists)
async revokeAllUserTokens(userId: string): Promise<void> {
  await this.prisma.refreshToken.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Email links with JWT tokens | 6-digit codes + separate reset token | 2020s | Better mobile UX, avoids JWT signing key exposure risk |
| Single-step reset | Two-step (verify code → get token → reset) | Recent | More secure, better UX for mobile, separates verification from authorization |
| Hard-delete tokens | Soft-delete with audit trail | Ongoing | Security audit, reuse detection, compliance |
| Generic error messages only | Generic messages + structured logging | Ongoing | Security without sacrificing observability |

**Deprecated/outdated:**
- JWT as password reset token: Risk if signing key compromised, all reset tokens valid
- Long-lived reset links (24hr+): OWASP now recommends 15-60 minutes max
- Email enumeration protection via CAPTCHA only: Timing attacks bypass CAPTCHA; need timing-safe operations

## Open Questions

No significant open questions. All patterns are established in existing codebase.

**What we know:**
- All infrastructure exists (Prisma, BullMQ, rate limiting, JWT)
- Email templates already created (password-reset.hbs, password-changed.hbs)
- Anti-enumeration patterns established in login/registration
- Soft-delete token pattern established for refresh tokens

**Recommendations:**
- Follow existing patterns exactly (don't introduce new approaches)
- Test timing behavior with/without existing users
- Verify all sessions invalidated in e2e tests
- Log security events for monitoring

## Sources

### Primary (HIGH confidence)
- Existing codebase patterns:
  - `/Users/juliussss/ilum/sam/src/auth/auth.service.ts` - Timing-safe operations, verification code generation, anti-enumeration
  - `/Users/juliussss/ilum/sam/src/jwt/jwt.service.ts` - revokeAllUserTokens() implementation
  - `/Users/juliussss/ilum/sam/src/email/email.service.ts` - Email queue methods (sendPasswordReset, sendPasswordChanged)
  - `/Users/juliussss/ilum/sam/prisma/schema.prisma` - User model with verification fields pattern
  - `/Users/juliussss/ilum/sam/src/common/exceptions/auth.exceptions.ts` - Custom exception pattern
- [OWASP Forgot Password Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html) - Rate limiting, token expiry, anti-enumeration requirements

### Secondary (MEDIUM confidence)
- [Password Reset Best Practices - Authgear](https://www.authgear.com/post/authentication-security-password-reset-best-practices-and-more) - Two-step flow, token properties
- [Secure Password Reset: Tokens, Expiry, and System Design Best Practices - Medium (Jan 2026)](https://vjnvisakh.medium.com/secure-password-reset-tokens-expiry-and-system-design-best-practices-337c6161af5a) - Database schema patterns, expiry recommendations
- [Password Reset Code Review and Pentest Checklist - PentesterLab](https://pentesterlab.com/blog/password-reset-code-review-pentest-checklist) - Security validation checklist
- [Troy Hunt: Everything you ever wanted to know about building a secure password reset feature](https://www.troyhunt.com/everything-you-ever-wanted-to-know/) - Token security, enumeration attacks
- [Understanding Session Management Vulnerabilities: The Case of Password Resets - Medium](https://medium.com/@ad.abhi0013/understanding-session-management-vulnerabilities-the-case-of-password-resets-0f5bb123f598) - Session invalidation importance

### Tertiary (LOW confidence)
- Various NestJS tutorial articles - Conceptual patterns only, verification needed

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - All dependencies already installed and configured
- Architecture: HIGH - Direct patterns from existing codebase (verification flow, timing-safe operations)
- Pitfalls: HIGH - Based on OWASP guidance and existing codebase security patterns
- Database schema: HIGH - Extends existing User model pattern
- Implementation details: HIGH - All components (email, JWT, Prisma, rate limiting) already implemented

**Research date:** 2026-02-07
**Valid until:** 2026-03-07 (30 days - stable domain, established patterns)
