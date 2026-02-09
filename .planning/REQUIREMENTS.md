# Requirements: SAM Auth Backend

**Defined:** 2025-02-05
**Core Value:** Users can securely authenticate and maintain sessions to access their rehabilitation program

## v1 Requirements

Requirements for initial release. Each maps to roadmap phases.

### Foundation

- [x] **FOUND-01**: NestJS project initialized with TypeScript configuration
- [x] **FOUND-02**: ESLint + Prettier configured with consistent rules
- [x] **FOUND-03**: Environment variables managed via .env with .env.example template
- [x] **FOUND-04**: Docker Compose runs PostgreSQL and Redis for local development
- [x] **FOUND-05**: Prisma ORM configured with database connection pooling
- [x] **FOUND-06**: Database migrations created for all auth tables
- [x] **FOUND-07**: Seed data available for development

### JWT Service

- [x] **JWT-01**: Access tokens generated with RS256 signing
- [x] **JWT-02**: Access tokens validated with proper error handling
- [x] **JWT-03**: Refresh tokens generated and stored in database
- [x] **JWT-04**: Refresh token rotation implemented (new pair on refresh)
- [x] **JWT-05**: Token reuse detection revokes all user tokens on suspicious activity
- [x] **JWT-06**: Auth middleware validates tokens on protected routes

### Password Service

- [x] **PWD-01**: Passwords hashed with bcrypt (cost factor 12)
- [x] **PWD-02**: Password comparison handles timing-safe comparison
- [x] **PWD-03**: Password strength validation enforced (min length, complexity)

### Registration

- [x] **REG-01**: User can register with email, phone, password, and birthdate
- [x] **REG-02**: Registration validates all input fields (DTO validation)
- [x] **REG-03**: Registration rejects duplicate email addresses (409)
- [x] **REG-04**: Registration rejects duplicate phone numbers (409)
- [x] **REG-05**: Registration enforces minimum age (18+)
- [x] **REG-06**: Registration rate limited (3/hour per IP)
- [x] **REG-07**: 6-digit verification code generated and stored on registration
- [x] **REG-08**: Verification email sent after successful registration

### Email Verification

- [x] **VERIFY-01**: User can verify email with 6-digit code
- [x] **VERIFY-02**: Verification code expires after 15 minutes
- [x] **VERIFY-03**: Verification fails after 5 incorrect attempts
- [x] **VERIFY-04**: Successful verification marks user as verified and returns JWT tokens
- [x] **VERIFY-05**: User can request new verification code (invalidates old codes)
- [x] **VERIFY-06**: Resend verification rate limited (3/hour per email, 60s between requests)

### Login

- [x] **LOGIN-01**: User can login with email and password
- [x] **LOGIN-02**: Login requires email verification
- [x] **LOGIN-03**: Login returns user info and JWT tokens
- [x] **LOGIN-04**: Failed login attempts tracked (max 5 per 15 minutes)
- [x] **LOGIN-05**: Account temporarily locked after 5 failed attempts
- [x] **LOGIN-06**: Login errors don't reveal whether email exists (generic message)
- [x] **LOGIN-07**: "Remember me" option extends refresh token expiry (30 days vs 7 days)

### Logout

- [x] **LOGOUT-01**: User can logout (revokes refresh token)
- [x] **LOGOUT-02**: Revoked tokens rejected on subsequent requests

### Token Refresh

- [x] **REFRESH-01**: User can refresh tokens with valid refresh token
- [x] **REFRESH-02**: Old refresh token invalidated after rotation
- [x] **REFRESH-03**: Expired refresh tokens return 401
- [x] **REFRESH-04**: Refresh endpoint rate limited (10/minute)

### Password Reset

- [x] **RESET-01**: User can request password reset by email
- [x] **RESET-02**: Password reset doesn't reveal whether email exists
- [x] **RESET-03**: Password reset rate limited (3/hour per IP)
- [x] **RESET-04**: 6-digit reset code sent via email (15min expiry)
- [x] **RESET-05**: User can verify reset code and receive one-time reset token
- [x] **RESET-06**: Reset token valid for 1 hour, single use only
- [x] **RESET-07**: User can set new password with reset token
- [x] **RESET-08**: Password reset invalidates all existing sessions
- [x] **RESET-09**: Password reset auto-logs user in with new tokens
- [x] **RESET-10**: Confirmation email sent after password change

### Rate Limiting

- [x] **RATE-01**: Rate limiting middleware using Redis
- [x] **RATE-02**: Rate limit info returned in response headers
- [x] **RATE-03**: TTL-based cleanup of rate limit records

### Email Service

- [x] **EMAIL-01**: Email service configured (SendGrid or AWS SES)
- [x] **EMAIL-02**: Welcome email template (Ukrainian)
- [x] **EMAIL-03**: Verification code email template (Ukrainian)
- [x] **EMAIL-04**: Password reset code email template (Ukrainian)
- [x] **EMAIL-05**: Password changed confirmation email template (Ukrainian)
- [x] **EMAIL-06**: Emails sent asynchronously (non-blocking)
- [x] **EMAIL-07**: Plain text fallback for all email templates

### Error Handling

- [x] **ERR-01**: Global error handler catches all exceptions
- [x] **ERR-02**: Standardized error response format
- [x] **ERR-03**: Sensitive data never logged (passwords, tokens)
- [x] **ERR-04**: Structured logging (Winston or Pino)
- [x] **ERR-05**: Custom exception classes for auth errors

### API Documentation

- [x] **DOC-01**: All auth endpoints documented with OpenAPI decorators
- [x] **DOC-02**: Request DTOs documented with property descriptions and examples
- [x] **DOC-03**: Response schemas documented for all success and error cases
- [x] **DOC-04**: Interactive Swagger UI accessible at /api/docs
- [x] **DOC-05**: Authentication requirements documented (Bearer token vs public)
- [x] **DOC-06**: API documentation matches actual implementation

## v2 Requirements

Deferred to future release. Tracked but not in current roadmap.

### OAuth

- **OAUTH-01**: User can register/login via Google OAuth
- **OAUTH-02**: User can register/login via Apple OAuth
- **OAUTH-03**: Apple private relay email handled correctly
- **OAUTH-04**: OAuth connections stored and linked to users

### Security Hardening

- **SEC-01**: Helmet.js security headers configured
- **SEC-02**: CORS restricted to frontend domain only
- **SEC-03**: CSRF protection enabled
- **SEC-04**: Content Security Policy configured
- **SEC-05**: Input sanitization middleware (XSS protection)

### Testing

- **TEST-01**: Unit tests for AuthService (token generation, validation, rotation)
- **TEST-02**: Unit tests for PasswordService (hashing, comparison, validation)
- **TEST-03**: Unit tests for all auth controllers (happy paths)
- **TEST-04**: Unit tests for error cases and edge cases
- **TEST-05**: Code coverage meets 80% threshold
- **TEST-06**: Tests run in CI/CD pipeline
- **TEST-07**: Integration tests for complete auth flows
- **TEST-08**: Database transaction tests
- **TEST-09**: Sentry integration for production errors

## Out of Scope

| Feature | Reason |
|---------|--------|
| Frontend/mobile app | Built separately by another team |
| User profile management | Beyond auth scope |
| Rehabilitation content logic | Separate service |
| Push notifications | v2+ feature |
| Analytics/tracking | Separate concern |
| Multi-factor authentication | v2+ feature |
| Social login (Facebook, etc.) | Only Google/Apple planned for v2 |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| FOUND-01 | Phase 1 | Complete |
| FOUND-02 | Phase 1 | Complete |
| FOUND-03 | Phase 1 | Complete |
| FOUND-04 | Phase 1 | Complete |
| FOUND-05 | Phase 1 | Complete |
| FOUND-06 | Phase 1 | Complete |
| FOUND-07 | Phase 1 | Complete |
| JWT-01 | Phase 1 | Complete |
| JWT-02 | Phase 1 | Complete |
| JWT-03 | Phase 1 | Complete |
| JWT-04 | Phase 1 | Complete |
| JWT-05 | Phase 1 | Complete |
| JWT-06 | Phase 1 | Complete |
| PWD-01 | Phase 1 | Complete |
| PWD-02 | Phase 1 | Complete |
| PWD-03 | Phase 1 | Complete |
| RATE-01 | Phase 2 | Complete |
| RATE-02 | Phase 2 | Complete |
| RATE-03 | Phase 2 | Complete |
| EMAIL-01 | Phase 2 | Complete |
| EMAIL-02 | Phase 2 | Complete |
| EMAIL-03 | Phase 2 | Complete |
| EMAIL-04 | Phase 2 | Complete |
| EMAIL-05 | Phase 2 | Complete |
| EMAIL-06 | Phase 2 | Complete |
| EMAIL-07 | Phase 2 | Complete |
| ERR-01 | Phase 2 | Complete |
| ERR-02 | Phase 2 | Complete |
| ERR-03 | Phase 2 | Complete |
| ERR-04 | Phase 2 | Complete |
| ERR-05 | Phase 2 | Complete |
| REG-01 | Phase 3 | Complete |
| REG-02 | Phase 3 | Complete |
| REG-03 | Phase 3 | Complete |
| REG-04 | Phase 3 | Complete |
| REG-05 | Phase 3 | Complete |
| REG-06 | Phase 3 | Complete |
| REG-07 | Phase 3 | Complete |
| REG-08 | Phase 3 | Complete |
| VERIFY-01 | Phase 3 | Complete |
| VERIFY-02 | Phase 3 | Complete |
| VERIFY-03 | Phase 3 | Complete |
| VERIFY-04 | Phase 3 | Complete |
| VERIFY-05 | Phase 3 | Complete |
| VERIFY-06 | Phase 3 | Complete |
| LOGIN-01 | Phase 4 | Complete |
| LOGIN-02 | Phase 4 | Complete |
| LOGIN-03 | Phase 4 | Complete |
| LOGIN-04 | Phase 4 | Complete |
| LOGIN-05 | Phase 4 | Complete |
| LOGIN-06 | Phase 4 | Complete |
| LOGIN-07 | Phase 4 | Complete |
| LOGOUT-01 | Phase 4 | Complete |
| LOGOUT-02 | Phase 4 | Complete |
| REFRESH-01 | Phase 4 | Complete |
| REFRESH-02 | Phase 4 | Complete |
| REFRESH-03 | Phase 4 | Complete |
| REFRESH-04 | Phase 4 | Complete |
| RESET-01 | Phase 5 | Complete |
| RESET-02 | Phase 5 | Complete |
| RESET-03 | Phase 5 | Complete |
| RESET-04 | Phase 5 | Complete |
| RESET-05 | Phase 5 | Complete |
| RESET-06 | Phase 5 | Complete |
| RESET-07 | Phase 5 | Complete |
| RESET-08 | Phase 5 | Complete |
| RESET-09 | Phase 5 | Complete |
| RESET-10 | Phase 5 | Complete |
| DOC-01 | Phase 6 | Complete |
| DOC-02 | Phase 6 | Complete |
| DOC-03 | Phase 6 | Complete |
| DOC-04 | Phase 6 | Complete |
| DOC-05 | Phase 6 | Complete |
| DOC-06 | Phase 6 | Complete |

**Coverage:**
- v1 requirements: 74 total
- Mapped to phases: 74
- Unmapped: 0

---
*Requirements defined: 2025-02-05*
*Last updated: 2026-02-05 after roadmap creation (corrected coverage count: 74 requirements)*
