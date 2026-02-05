# SAM Auth Backend

## What This Is

Backend authentication API for SAM (Shoulder Active Motion) — a mobile app for self-guided shoulder rehabilitation at home. This API handles all auth flows: registration, email verification, login, password reset, OAuth (Google/Apple), and session management. Built with NestJS, PostgreSQL, Redis, and JWT.

## Core Value

Users can securely authenticate and maintain sessions so they can access their rehabilitation program without friction or security concerns.

## Requirements

### Validated

(None yet — ship to validate)

### Active

**Foundation:**
- [ ] NestJS project with TypeScript, ESLint, Prettier
- [ ] Docker Compose for local dev (PostgreSQL, Redis)
- [ ] Prisma ORM with migrations and seed data
- [ ] JWT service (generation, validation, refresh token rotation)
- [ ] Password service (bcrypt cost 12, strength validation)

**Core Authentication:**
- [ ] Registration endpoint with validation, rate limiting (3/hour/IP)
- [ ] Email verification with 6-digit code (15min expiry, max 5 attempts)
- [ ] Resend verification code (rate limited)
- [ ] Login endpoint with attempt tracking (5 attempts → 15min block)
- [ ] Logout with token revocation
- [ ] Refresh token rotation with reuse detection

**Password Reset:**
- [ ] Forgot password (no email enumeration, rate limited)
- [ ] Verify reset code (one-time reset token)
- [ ] Reset password (invalidate all sessions, auto-login)

**OAuth:**
- [ ] Google OAuth (registration/login)
- [ ] Apple OAuth with private relay email handling

**Infrastructure:**
- [ ] Rate limiting middleware with Redis
- [ ] Email service (SendGrid/AWS SES) with Ukrainian templates
- [ ] Global error handling with structured logging (Winston/Pino)
- [ ] Sentry integration for error reporting

**Security:**
- [ ] Helmet.js security headers
- [ ] CORS configuration
- [ ] CSRF protection
- [ ] Input sanitization (XSS protection)

**Testing & Documentation:**
- [ ] Unit tests (80%+ coverage)
- [ ] Integration tests
- [ ] Swagger/OpenAPI documentation

### Out of Scope

- Frontend/mobile app — built separately
- User profile management beyond auth
- Rehabilitation content/exercises logic
- Push notifications
- Analytics/tracking

## Context

**Product context:** SAM helps people recovering from shoulder injury/surgery do rehabilitation exercises at home. The app provides step-by-step video instructions, load control, and progress tracking. Tone is "calm supportive friend" — reassuring, not clinical.

**Technical environment:**
- Mobile app (iOS/Android) consumes this API
- NestJS (Node.js) backend
- PostgreSQL for persistent data
- Redis for rate limiting, sessions, caching
- JWT RS256 for tokens
- bcrypt (cost 12) for passwords
- SendGrid or AWS SES for transactional email

**Security requirements are strict:**
- No email enumeration on any endpoint
- Rate limiting on all auth endpoints
- Token rotation with reuse detection
- One-time password reset tokens
- Session invalidation on password change
- Timing attack protection

## Constraints

- **Language**: Backend code in English, email templates in Ukrainian
- **Stack**: NestJS, PostgreSQL, Redis, Prisma — non-negotiable
- **Security**: Must pass OWASP security checklist
- **Performance**: Login <300ms, Registration <500ms, Token refresh <100ms (p90)
- **Testing**: 80%+ code coverage required

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| NestJS over Express | Better structure, DI, decorators for this scope | — Pending |
| Prisma ORM | Type-safe, great migrations, modern | — Pending |
| 6-digit codes over links | Better mobile UX, no deep linking complexity | — Pending |
| RS256 JWT signing | Asymmetric, more secure for distributed systems | — Pending |
| bcrypt cost 12 | Balance of security (200-400ms) and UX | — Pending |

---
*Last updated: 2025-02-05 after initialization*
