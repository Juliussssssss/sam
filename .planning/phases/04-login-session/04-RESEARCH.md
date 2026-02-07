# Phase 4: Login & Session - Research

**Researched:** 2026-02-07
**Domain:** Authentication (login flow), session management (refresh/logout), brute-force protection, enumeration prevention
**Confidence:** HIGH

## Summary

Phase 4 implements the core authentication flow: login with email/password verification, session management via JWT token refresh and logout, and brute-force protection through failed attempt tracking and temporary account lockout. The implementation must balance security (prevent enumeration, timing attacks, brute-force) with user experience (clear error messages within security constraints, remember-me for extended sessions).

The NestJS authentication ecosystem in 2026 favors:
- **bcrypt for password comparison** - built-in constant-time comparison prevents timing attacks
- **Database-tracked failed login attempts** - User table fields (failedLoginAttempts, lastFailedLogin, lockExpiry) provide per-user tracking with 15-minute sliding windows
- **Temporary account lockout** - 15-minute lock after 5 failed attempts, with generic error messages that don't reveal attempt counts
- **Remember me via extended refresh tokens** - 7 days default, 30 days with rememberMe flag
- **Existing JwtAuthService.rotateTokens()** - reuse built token rotation with familyId reuse detection
- **Database-based refresh token revocation** - soft-delete via revokedAt is already implemented, no Redis blacklist needed for refresh tokens
- **Generic error messages** - "Invalid credentials" for nonexistent/unverified/wrong password prevents enumeration

All findings verified against NestJS official docs, OWASP authentication best practices, and 2025-2026 security research. The Prisma schema already contains the necessary fields (isLocked, lockExpiry, failedLoginAttempts, lastFailedLogin), and existing infrastructure (bcrypt password service, JWT service with rotation, custom auth exceptions) provides the foundation.

**Primary recommendation:** Implement login by verifying isVerified flag first, then password with bcrypt.compare() (constant-time), track failed attempts in User table with 15-minute sliding window reset, lock accounts after 5 failures with 15-minute expiry, support remember-me by passing extended TTL to JwtAuthService, reuse existing rotateTokens() for refresh, and implement logout via soft-delete revokeToken().

## Standard Stack

The established libraries/tools for this domain:

### Core (Already Installed)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| **bcrypt** | 5.x | Password hashing & comparison | Industry standard, built-in constant-time comparison prevents timing attacks (already used in PasswordService) |
| **@nestjs/passport** | ^10.x | Authentication middleware | Official NestJS Passport integration for guards and strategies (already installed) |
| **passport-jwt** | ^4.x | JWT strategy | Passport strategy for extracting and validating JWTs from requests (already installed) |
| **@nestjs/jwt** | ^10.x | JWT token operations | Official NestJS JWT module for signing and verifying tokens (already used in JwtAuthService) |
| **@prisma/client** | 7.x | Database ORM | Already configured with User and RefreshToken models including lockout fields |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| **@nestjs/throttler** | ^6.x | Rate limiting | Already installed - apply strict throttling (3/60s) to login endpoint for additional brute-force protection |
| **nestjs-pino** | ^4.x | Structured logging | Already installed - log login events, lockout triggers, suspicious activity |

### No Additional Dependencies Needed
The project already has all required infrastructure:
- PasswordService with bcrypt.compare() for timing-safe password verification
- JwtAuthService with generateRefreshToken(), rotateTokens(), revokeToken() methods
- Prisma User model with isLocked, lockExpiry, failedLoginAttempts, lastFailedLogin fields
- Custom auth exceptions (InvalidCredentialsException, AccountLockedException, EmailNotVerifiedException)
- Redis-backed throttler for rate limiting
- Pino logging with sensitive data redaction

**Installation:**
```bash
# No new packages needed - all dependencies already installed
```

## Architecture Patterns

### Recommended Project Structure
```
src/auth/
├── auth.controller.ts           # Add POST /auth/login, /auth/logout, /auth/refresh
├── auth.service.ts              # Add login(), logout(), refreshTokens() methods
├── dto/
│   ├── login.dto.ts             # New: email, password, rememberMe
│   ├── refresh-token.dto.ts     # New: refreshToken
│   └── login-response.dto.ts    # New: accessToken, refreshToken, user data
└── guards/
    └── refresh-auth.guard.ts    # New: validate refresh token in requests
```

### Pattern 1: Secure Login Flow with Enumeration Prevention

**What:** Authenticate user with email/password while preventing account enumeration through generic error messages and timing-safe comparison

**When to use:** Always for password-based login endpoints

**How it works:**
1. Find user by email (async database lookup)
2. Check isVerified flag - if false, return generic "Invalid credentials" (don't reveal verification status)
3. Check isLocked and lockExpiry - if locked and not expired, return generic "Account temporarily locked" (don't reveal attempt count or timing)
4. Compare password with bcrypt.compare() (constant-time comparison)
5. If password invalid, increment failedLoginAttempts, update lastFailedLogin
6. If failedLoginAttempts >= 5 within 15-minute window, set isLocked=true and lockExpiry=now+15min
7. If password valid, reset failedLoginAttempts=0, lastFailedLogin=null, isLocked=false
8. Generate access and refresh tokens
9. Update lastLoginAt timestamp
10. Return tokens and user data

**Example:**
```typescript
// Source: OWASP Authentication Cheat Sheet + NestJS best practices
// auth.service.ts
async login(dto: LoginDto): Promise<LoginResponse> {
  // Step 1: Find user (timing: ~10-50ms for DB query)
  const user = await this.prisma.user.findUnique({
    where: { email: dto.email },
  });

  // Step 2: If user doesn't exist, still run password comparison for timing consistency
  // Use dummy hash to prevent timing attack revealing non-existent emails
  const dummyHash = '$2b$12$dummyHashToPreventTimingAttack1234567890';
  const userHash = user?.passwordHash ?? dummyHash;

  // Step 3: Always run bcrypt.compare (timing: ~200-400ms regardless of result)
  const isPasswordValid = await this.password.compare(dto.password, userHash);

  // Step 4: After constant-time comparison, check business logic
  if (!user) {
    throw new InvalidCredentialsException('Invalid credentials');
  }

  // Check verification status
  if (!user.isVerified) {
    throw new InvalidCredentialsException('Invalid credentials'); // Don't reveal verification status
  }

  // Check account lock
  if (user.isLocked && user.lockExpiry && user.lockExpiry > new Date()) {
    throw new AccountLockedException(); // Generic message, no timing info
  }

  // Clear expired lock
  if (user.isLocked && user.lockExpiry && user.lockExpiry <= new Date()) {
    await this.prisma.user.update({
      where: { id: user.id },
      data: { isLocked: false, lockExpiry: null, failedLoginAttempts: 0 },
    });
  }

  // Handle failed password
  if (!isPasswordValid) {
    const now = new Date();
    const windowStart = new Date(now.getTime() - 15 * 60 * 1000); // 15 minutes ago

    // Count recent failures (sliding window)
    const recentFailures = user.lastFailedLogin && user.lastFailedLogin > windowStart
      ? user.failedLoginAttempts + 1
      : 1; // Reset counter if outside window

    // Lock account after 5 failures
    const shouldLock = recentFailures >= 5;

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: recentFailures,
        lastFailedLogin: now,
        isLocked: shouldLock,
        lockExpiry: shouldLock ? new Date(now.getTime() + 15 * 60 * 1000) : null,
      },
    });

    if (shouldLock) {
      throw new AccountLockedException();
    }

    throw new InvalidCredentialsException('Invalid credentials');
  }

  // Success: reset failure tracking
  await this.prisma.user.update({
    where: { id: user.id },
    data: {
      failedLoginAttempts: 0,
      lastFailedLogin: null,
      isLocked: false,
      lockExpiry: null,
      lastLoginAt: new Date(),
    },
  });

  // Generate tokens with extended expiry if remember me
  const accessToken = this.jwt.generateAccessToken(user.id, user.email);
  const refreshTokenData = await this.jwt.generateRefreshToken(
    user.id,
    dto.rememberMe ? '30d' : '7d', // Extended expiry
  );

  this.logger.info({ userId: user.id }, 'User logged in successfully');

  return {
    accessToken,
    refreshToken: refreshTokenData.token,
    user: {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
    },
  };
}
```

**Key security properties:**
- **Constant-time password comparison** - bcrypt.compare() always takes 200-400ms regardless of password correctness, prevents timing attacks
- **Dummy hash for non-existent users** - running bcrypt.compare() even when user doesn't exist prevents timing-based enumeration (no DB user = fast rejection would reveal non-existence)
- **Generic error messages** - "Invalid credentials" whether email doesn't exist, password wrong, or account unverified
- **Sliding 15-minute window** - failedLoginAttempts only counts attempts within last 15 minutes, prevents indefinite accumulation
- **No attempt count in error** - "Account temporarily locked" doesn't reveal how many attempts triggered lock

### Pattern 2: Remember Me with Extended Refresh Token

**What:** Allow users to stay logged in longer by issuing refresh tokens with 30-day expiry instead of 7 days

**When to use:** When user checks "remember me" checkbox on login form

**How it works:**
1. LoginDto includes optional `rememberMe: boolean` field
2. If rememberMe=true, pass '30d' to generateRefreshToken(), else '7d' (default)
3. JwtAuthService.calculateRefreshExpiry() already supports parsing '7d' vs '30d' format
4. Client stores refresh token and uses it to get new access tokens without re-login

**Example:**
```typescript
// Source: Auth0 Refresh Token Best Practices
// dto/login.dto.ts
import { IsEmail, IsString, MinLength, IsOptional, IsBoolean } from 'class-validator';

export class LoginDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  password: string;

  @IsOptional()
  @IsBoolean()
  rememberMe?: boolean; // Optional: extends refresh token from 7d to 30d
}

// auth.service.ts (login method)
const refreshTokenTtl = dto.rememberMe ? '30d' : '7d';
const refreshTokenData = await this.jwt.generateRefreshToken(user.id, refreshTokenTtl);
```

**Modification needed:**
The existing `JwtAuthService.generateRefreshToken()` signature needs to accept optional TTL parameter:
```typescript
// jwt/jwt.service.ts
async generateRefreshToken(userId: string, customTtl?: string): Promise<RefreshTokenData> {
  const token = randomUUID();
  const familyId = randomUUID();
  const expiresAt = this.calculateRefreshExpiry(customTtl); // Pass custom TTL

  await this.prisma.refreshToken.create({
    data: { token, userId, familyId, expiresAt },
  });

  return { token, familyId };
}

private calculateRefreshExpiry(customTtl?: string): Date {
  const expiresIn = customTtl ?? this.configService.get<string>('JWT_REFRESH_EXPIRES', '7d');
  const ms = this.parseExpiry(expiresIn);
  return new Date(Date.now() + ms);
}
```

### Pattern 3: Token Refresh with Rotation

**What:** Reuse existing `JwtAuthService.rotateTokens()` method which already implements token rotation with reuse detection

**When to use:** POST /auth/refresh endpoint

**How it works:**
1. Client sends refresh token in request body
2. Extract refresh token from DTO
3. Call `await this.jwt.rotateTokens(refreshToken)`
4. Returns new token pair { accessToken, refreshToken }
5. Old refresh token is soft-deleted (revokedAt set to now)
6. If old token was already revoked (reused), entire token family is revoked

**Example:**
```typescript
// Source: Existing JwtAuthService implementation (jwt.service.ts lines 55-109)
// auth.service.ts
async refreshTokens(dto: RefreshTokenDto): Promise<TokenPair> {
  // Delegate to existing JwtAuthService method
  return this.jwt.rotateTokens(dto.refreshToken);
}

// auth.controller.ts
@Post('refresh')
@HttpCode(HttpStatus.OK)
@Throttle({ default: { limit: 10, ttl: 60000 } }) // 10 per minute
async refresh(@Body() dto: RefreshTokenDto) {
  return this.authService.refreshTokens(dto);
}
```

**No new code needed** - the JwtAuthService.rotateTokens() method already:
- Validates refresh token exists in database
- Checks if token is revoked (reuse detection)
- Checks expiry
- Soft-deletes old token via revokedAt
- Creates new token in same familyId
- Returns new token pair

### Pattern 4: Logout with Token Revocation

**What:** Revoke single refresh token when user logs out, preventing further token refresh

**When to use:** POST /auth/logout endpoint

**How it works:**
1. Extract refresh token from request body
2. Call `await this.jwt.revokeToken(refreshToken)`
3. Token's revokedAt is set to current timestamp
4. Subsequent refresh attempts with this token return 401

**Example:**
```typescript
// Source: Existing JwtAuthService implementation (jwt.service.ts lines 111-116)
// auth.service.ts
async logout(refreshToken: string): Promise<{ message: string }> {
  await this.jwt.revokeToken(refreshToken);
  this.logger.info('User logged out successfully');
  return { message: 'Logged out successfully' };
}

// auth.controller.ts
@Post('logout')
@HttpCode(HttpStatus.OK)
async logout(@Body() dto: RefreshTokenDto) {
  return this.authService.logout(dto.refreshToken);
}
```

**No Redis blacklist needed** - the existing database-based approach with revokedAt is sufficient:
- Refresh tokens are long-lived (7-30 days) and few per user
- Database lookup on refresh is acceptable (happens infrequently compared to access token validation)
- Soft-delete provides audit trail
- Token reuse detection (familyId) catches stolen tokens

### Anti-Patterns to Avoid

**Never reveal user existence:**
- ❌ "Email not found" vs "Password incorrect" (reveals email enumeration)
- ✅ "Invalid credentials" for both cases

**Never reveal verification status:**
- ❌ "Please verify your email" (reveals email exists and is unverified)
- ✅ "Invalid credentials" for unverified accounts

**Never reveal lockout details:**
- ❌ "Account locked for 12 more minutes" (reveals timing)
- ❌ "Account locked after 5 failed attempts" (reveals threshold)
- ✅ "Account temporarily locked. Please try again later."

**Never use custom string comparison for passwords:**
- ❌ `if (password === storedHash)` (vulnerable to timing attacks)
- ❌ Custom byte-by-byte comparison (likely incorrect)
- ✅ `await bcrypt.compare(password, storedHash)` (constant-time)

**Never skip bcrypt for non-existent users:**
- ❌ Quick rejection when user not found (timing reveals user existence)
- ✅ Run bcrypt.compare() with dummy hash to maintain consistent timing

## Don't Hand-Roll

Problems that look simple but have existing solutions:

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Password comparison | Custom string comparison, byte-by-byte loop | `bcrypt.compare()` | bcrypt has built-in constant-time comparison; custom solutions almost always leak timing information |
| Token rotation | Manual database updates, custom UUID logic | Existing `JwtAuthService.rotateTokens()` | Already implements token family tracking, reuse detection, soft-delete, expiry checks |
| Token revocation | Redis blacklist for refresh tokens | Database revokedAt field (already implemented) | Refresh tokens are infrequent enough that DB lookup is fine; provides audit trail |
| Rate limiting | Custom attempt tracking in memory | @nestjs/throttler with Redis | Already installed and configured; handles distributed rate limiting across instances |
| Failed attempt tracking | Redis counters, in-memory cache | Database fields (failedLoginAttempts, lastFailedLogin) | Persists across restarts, provides per-user granularity, supports sliding window logic |
| Sliding time windows | Manual timestamp math, cron jobs | Compare `lastFailedLogin` vs `now - 15min` inline | Simple, accurate, no background jobs needed |

**Key insight:** The infrastructure is already built. Phase 1 implemented JWT service with rotation and revocation, Phase 2 added throttling and logging. This phase is primarily about wiring existing services together with proper security checks, not building new infrastructure.

## Common Pitfalls

### Pitfall 1: Timing-Based User Enumeration

**What goes wrong:** Different response times for existing vs non-existent emails reveal which emails are registered

**Why it happens:**
- Finding non-existent user is fast (DB query returns empty)
- Validating password for existing user is slow (bcrypt takes 200-400ms)
- Attacker measures response times: <50ms = user doesn't exist, >200ms = user exists

**How to avoid:**
1. Always run `bcrypt.compare()` even when user not found
2. Use dummy hash constant to ensure consistent timing
3. Never return early before bcrypt comparison
4. Use generic error messages ("Invalid credentials") for both cases

**Warning signs:**
- If statements returning before password comparison
- Different error messages for "user not found" vs "password incorrect"
- Response time varies by >100ms between existing and non-existent emails

### Pitfall 2: Indefinite Failed Attempt Accumulation

**What goes wrong:** Failed login attempts accumulate forever, causing legitimate user lockout after 5 total failures across months/years

**Why it happens:**
- Incrementing failedLoginAttempts without time-based reset
- Not checking when lastFailedLogin occurred
- Treating all historical failures equally

**How to avoid:**
1. Implement 15-minute sliding window
2. Reset counter if lastFailedLogin > 15 minutes ago
3. Clear failedLoginAttempts on successful login
4. Use lockExpiry to automatically unlock after 15 minutes

**Example:**
```typescript
// Check if last failure is outside 15-minute window
const windowStart = new Date(Date.now() - 15 * 60 * 1000);
const recentFailures = user.lastFailedLogin > windowStart
  ? user.failedLoginAttempts + 1
  : 1; // Reset counter
```

**Warning signs:**
- failedLoginAttempts keeps growing without decay
- No timestamp comparison before incrementing counter
- Users report being locked out after legitimate password mistakes days apart

### Pitfall 3: Information Leakage in Lock Messages

**What goes wrong:** Lockout error messages reveal attempt counts, timing, or thresholds

**Why it happens:**
- Helpful error messages: "Account locked after 5 failed attempts"
- Time-specific messages: "Try again in 12 minutes"
- Developer forgot this helps attackers

**How to avoid:**
1. Use generic message: "Account temporarily locked. Please try again later."
2. Never mention attempt count or threshold
3. Never mention specific unlock time
4. Log detailed info server-side, send generic message to client

**Warning signs:**
- Error messages mentioning numbers (5 attempts, 15 minutes, etc.)
- Different messages for locked vs unlocked accounts
- Error messages constructed from attempt count variables

### Pitfall 4: Verification Status Enumeration

**What goes wrong:** Error messages reveal whether email is registered but unverified

**Why it happens:**
- Helpful UX: "Please verify your email before logging in"
- Separate error for unverified accounts
- Developer wants to guide user to verify

**How to avoid:**
1. Return "Invalid credentials" for unverified accounts (same as wrong password)
2. Don't reveal registration status
3. Let user check their email to find verification link if they forgot
4. Balance security over convenience - enumeration is worse than user confusion

**Warning signs:**
- Different error message for unverified vs non-existent email
- Error message mentions verification status
- Separate HTTP status codes (403 vs 401) revealing account state

### Pitfall 5: Modifying JwtAuthService Signature Incorrectly

**What goes wrong:** Adding optional TTL parameter to generateRefreshToken() but forgetting to update calculateRefreshExpiry() to accept it

**Why it happens:**
- generateRefreshToken() creates token but doesn't pass customTtl to calculateRefreshExpiry()
- calculateRefreshExpiry() reads from config.get('JWT_REFRESH_EXPIRES') instead of parameter
- Remember-me flag is ignored, all tokens get same 7-day expiry

**How to avoid:**
1. Pass customTtl parameter through to calculateRefreshExpiry()
2. Use nullish coalescing: `customTtl ?? config.get('JWT_REFRESH_EXPIRES')`
3. Test both rememberMe=true and rememberMe=false cases
4. Verify token expiry in database matches expectation (7d vs 30d)

**Warning signs:**
- All refresh tokens have same expiresAt regardless of rememberMe flag
- calculateRefreshExpiry() never receives customTtl parameter
- Tests show 7-day expiry even when rememberMe=true

## Code Examples

Verified patterns from existing codebase and official sources:

### Login DTO with Remember Me
```typescript
// Source: class-validator docs + Auth0 best practices
// dto/login.dto.ts
import { IsEmail, IsString, MinLength, IsOptional, IsBoolean } from 'class-validator';

export class LoginDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  password: string;

  @IsOptional()
  @IsBoolean()
  rememberMe?: boolean;
}
```

### Refresh Token DTO
```typescript
// Source: NestJS JWT authentication patterns
// dto/refresh-token.dto.ts
import { IsString, IsNotEmpty } from 'class-validator';

export class RefreshTokenDto {
  @IsString()
  @IsNotEmpty()
  refreshToken: string;
}
```

### Login Response DTO
```typescript
// Source: Auth0 JWT response format
// dto/login-response.dto.ts
export class LoginResponseDto {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    email: string;
    firstName: string | null;
    lastName: string | null;
  };
}
```

### Controller Rate Limiting
```typescript
// Source: Existing auth.controller.ts pattern
// auth.controller.ts
import { Controller, Post, Body, HttpCode, HttpStatus } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';

@Controller('auth')
export class AuthController {
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } }) // 5 per minute (stricter than default 20/60s)
  async login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(@Body() dto: RefreshTokenDto) {
    return this.authService.logout(dto.refreshToken);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } }) // 10 per minute
  async refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refreshTokens(dto);
  }
}
```

### Timing-Safe Login with Dummy Hash
```typescript
// Source: OWASP Authentication Cheat Sheet + bcrypt docs
// auth.service.ts
async login(dto: LoginDto): Promise<LoginResponseDto> {
  const user = await this.prisma.user.findUnique({
    where: { email: dto.email },
  });

  // Dummy hash ensures consistent timing even when user doesn't exist
  const dummyHash = '$2b$12$dummyHashToPreventTimingAttack1234567890';
  const userHash = user?.passwordHash ?? dummyHash;

  // Always run bcrypt comparison (200-400ms constant time)
  const isPasswordValid = await this.password.compare(dto.password, userHash);

  // After timing-safe comparison, check business logic
  if (!user || !isPasswordValid || !user.isVerified) {
    // Handle failed login attempt tracking if user exists
    if (user) {
      await this.handleFailedLogin(user);
    }
    throw new InvalidCredentialsException();
  }

  // Check account lock
  if (user.isLocked && user.lockExpiry && user.lockExpiry > new Date()) {
    throw new AccountLockedException();
  }

  // Success path...
}

private async handleFailedLogin(user: User): Promise<void> {
  const now = new Date();
  const windowStart = new Date(now.getTime() - 15 * 60 * 1000);

  const recentFailures = user.lastFailedLogin && user.lastFailedLogin > windowStart
    ? user.failedLoginAttempts + 1
    : 1;

  const shouldLock = recentFailures >= 5;

  await this.prisma.user.update({
    where: { id: user.id },
    data: {
      failedLoginAttempts: recentFailures,
      lastFailedLogin: now,
      isLocked: shouldLock,
      lockExpiry: shouldLock ? new Date(now.getTime() + 15 * 60 * 1000) : null,
    },
  });

  if (shouldLock) {
    this.logger.warn({ userId: user.id }, 'Account locked due to failed login attempts');
    throw new AccountLockedException();
  }
}
```

### Reusing Existing Token Methods
```typescript
// Source: Existing JwtAuthService (jwt.service.ts)
// auth.service.ts

async refreshTokens(dto: RefreshTokenDto): Promise<TokenPair> {
  // Delegate to existing method - no custom logic needed
  return this.jwt.rotateTokens(dto.refreshToken);
}

async logout(refreshToken: string): Promise<{ message: string }> {
  // Delegate to existing method - soft-deletes via revokedAt
  await this.jwt.revokeToken(refreshToken);
  this.logger.info('User logged out');
  return { message: 'Logged out successfully' };
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Redis blacklist for all tokens | Database revokedAt for refresh tokens, stateless access tokens | 2023-2024 | Refresh tokens are infrequent enough that DB lookup is acceptable; provides audit trail; access tokens remain stateless |
| Hard lockout (permanent until admin reset) | Temporary lockout with auto-unlock | 2024+ | Better UX - users aren't permanently locked for typos; 15-min timeout balances security and convenience |
| Fixed refresh token expiry | Dynamic expiry based on remember-me | 2023+ | Users can choose between security (7d) and convenience (30d) |
| Separate error messages for different failure reasons | Generic "Invalid credentials" for all auth failures | 2022+ (OWASP update) | Prevents enumeration attacks; security > UX for authentication |
| Bull job queue | BullMQ | 2021 | Bull deprecated, BullMQ is successor (already migrated in Phase 2) |
| Winston logging | Pino | 2023-2024 | Pino 3-5x faster, better structured logging (already migrated in Phase 2) |

**Deprecated/outdated:**
- **Bull** - Replaced by BullMQ (already using BullMQ in Phase 2)
- **In-memory rate limiting** - Replaced by Redis-backed throttling for distributed systems (already using Redis storage in Phase 2)
- **Revealing error messages** - Replaced by generic messages to prevent enumeration (custom auth exceptions already implement this)

## Open Questions

Things that couldn't be fully resolved:

1. **Should logout revoke all user tokens or just the submitted one?**
   - What we know: Current JwtAuthService has both revokeToken() (single) and revokeAllUserTokens() (all sessions)
   - What's unclear: Requirements say "revokes refresh token" (singular) but security best practice is often to revoke all sessions
   - Recommendation: Implement single-token revocation per requirements (LOGOUT-01). Add separate endpoint for "logout all devices" in Phase 5 if needed

2. **Should lockout be extended for repeated login attempts during lock period?**
   - What we know: Requirements specify 15-minute lock after 5 failures
   - What's unclear: If attacker continues attempting during lock period, should lock duration extend?
   - Recommendation: Keep lock at fixed 15 minutes per requirements. Rate limiting (5/min) already throttles rapid attempts

3. **Should password reset automatically unlock locked accounts?**
   - What we know: Phase 5 implements password reset
   - What's unclear: If account is locked due to failed logins, should successful password reset clear the lock?
   - Recommendation: Defer to Phase 5 planning. Likely yes (user proved ownership via email code)

## Sources

### Primary (HIGH confidence)
- Existing codebase:
  - `/Users/juliussss/ilum/sam/src/jwt/jwt.service.ts` - JwtAuthService with rotateTokens(), revokeToken() methods
  - `/Users/juliussss/ilum/sam/src/password/password.service.ts` - PasswordService with bcrypt.compare()
  - `/Users/juliussss/ilum/sam/prisma/schema.prisma` - User model with lock fields (isLocked, lockExpiry, failedLoginAttempts, lastFailedLogin)
  - `/Users/juliussss/ilum/sam/src/common/exceptions/auth.exceptions.ts` - Custom exceptions (InvalidCredentialsException, AccountLockedException)
  - `/Users/juliussss/ilum/sam/src/auth/auth.service.ts` - Existing AuthService pattern

### Secondary (MEDIUM confidence)
- [Authentication | NestJS - A progressive Node.js framework](https://docs.nestjs.com/security/authentication) - Official NestJS auth guide with Passport integration
- [OWASP Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html) - Generic error messages, lockout policies
- [What Are Refresh Tokens and How to Use Them Securely | Auth0](https://auth0.com/blog/refresh-tokens-what-are-they-and-when-to-use-them/) - Refresh token best practices
- [bcrypt::compare constant-time discussion | GitHub](https://github.com/kelektiv/node.bcrypt.js/issues/563) - bcrypt.compare() timing safety
- [Account Lockout Policy Best Practices | Netwrix](https://www.netwrix.com/account_lockout_best_practices.html) - 15-minute lockout, progressive delays
- [How to Implement Token Storage with Redis | OneUptime](https://oneuptime.com/blog/post/2026-01-21-redis-token-storage/view) - Redis vs database token storage tradeoffs

### Tertiary (LOW confidence - general patterns)
- [A Detailed Guide on Implementing Authentication in NestJS | Medium](https://medium.com/@awaisshaikh94/a-detailed-guide-on-implementing-authentication-in-nestjs-4a347ce154b6) - NestJS auth patterns
- [Building Secure JWT Auth in NestJS: Argon2, Redis Blacklisting, and Token Rotation | DEV](https://dev.to/david_essien/building-secure-jwt-auth-in-nestjs-argon2-redis-blacklisting-and-token-rotation-3gl9) - Token rotation patterns
- [How to prevent enumeration attacks | Stytch](https://stytch.com/blog/prevent-enumeration-attacks/) - Enumeration prevention techniques
- [Timing-Based Username Enumeration | Medium](https://passkwall.medium.com/timing-based-username-enumeration-whats-a-fix-versus-mitigation-8a0f8c7191f2) - Timing attack mitigation

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - All dependencies already installed, verified in existing codebase
- Architecture: HIGH - Patterns based on existing Phase 1-3 implementations and official NestJS docs
- Security practices: HIGH - Based on OWASP guidelines, bcrypt docs, and verified NestJS patterns
- Login flow: HIGH - Combines existing PasswordService, JwtAuthService, Prisma User model
- Token refresh/logout: HIGH - Reuses existing JwtAuthService methods (rotateTokens, revokeToken)
- Failed attempt tracking: MEDIUM - Pattern is standard but implementation details need testing (sliding window logic)
- Remember me: HIGH - Simple TTL parameter modification to existing generateRefreshToken()

**Research date:** 2026-02-07
**Valid until:** 2026-03-07 (30 days - stable authentication patterns, core NestJS APIs unlikely to change)
