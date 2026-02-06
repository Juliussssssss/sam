---
phase: 02-infrastructure
plan: 04
subsystem: email
status: complete
tags: [email, bullmq, mailer, handlebars, ukrainian, async, smtp]
dependencies:
  requires: [02-01, 02-02]
  provides: [email-service, email-templates, async-delivery]
  affects: [03-registration, 03-verification, 03-password-reset]
tech-stack:
  added: [@nestjs/bullmq, bullmq, @nestjs-modules/mailer, nodemailer, handlebars]
  patterns: [async-job-queue, email-templating, retry-with-backoff]
key-files:
  created:
    - src/email/email.module.ts
    - src/email/email.service.ts
    - src/email/email.processor.ts
    - src/email/templates/verification-code.hbs
    - src/email/templates/password-reset.hbs
    - src/email/templates/welcome.hbs
    - src/email/templates/password-changed.hbs
    - src/email/templates/partials/footer.hbs
  modified:
    - src/config/app.config.ts
    - .env.example
    - nest-cli.json
    - src/app.module.ts
decisions:
  - key: async-email-delivery
    choice: BullMQ job queue with Redis
    rationale: Non-blocking email sending keeps HTTP responses fast, retries handle transient failures
  - key: email-templates
    choice: Handlebars with inline CSS
    rationale: Server-side templating with Ukrainian language support, inline CSS for email client compatibility
  - key: retry-strategy
    choice: 3 attempts with exponential backoff (2s initial delay)
    rationale: Balances delivery reliability with reasonable retry timing
  - key: smtp-defaults
    choice: Empty string defaults for SMTP credentials
    rationale: App can start without email config (jobs will fail but app won't crash)
  - key: job-cleanup
    choice: removeOnComplete=100, removeOnFail=500
    rationale: Keeps recent job history for debugging without unbounded Redis growth
  - key: template-location
    choice: src/email/templates/ copied to dist/ via nest-cli.json assets
    rationale: Templates available at runtime in dist/email/templates/
metrics:
  duration: 5 minutes
  commits: 4
  files_changed: 13
  completed: 2026-02-06
---

# Phase 2 Plan 4: Async Email Delivery Pipeline Summary

**One-liner:** BullMQ-backed async email delivery with four Ukrainian-language Handlebars templates and 3-retry exponential backoff

## What Was Built

### EmailService API
Four async queueing methods for non-blocking email delivery:
- `sendVerificationCode(email, code)` - Verification code with 15-minute validity
- `sendPasswordReset(email, code)` - Password reset code with security warning
- `sendWelcome(email)` - Welcome email after registration
- `sendPasswordChanged(email)` - Password change confirmation with timestamp

All methods return immediately after queueing to BullMQ, keeping HTTP responses fast.

### Email Infrastructure
- **BullMQ Queue:** Redis-backed job queue named `email` with 3 retries and exponential backoff (2s initial delay)
- **EmailProcessor:** Worker that processes queued jobs and sends emails via MailerService
- **MailerModule:** Configured with SMTP transport and Handlebars templating
- **Templates:** Four Ukrainian-language HTML templates with inline CSS and shared footer partial

### Ukrainian Email Templates
All templates use:
- **Language:** Ukrainian (lang="uk")
- **Encoding:** UTF-8
- **Styling:** Inline CSS for email client compatibility
- **Tone:** Calm, supportive, professional (per PROJECT.md)
- **Footer:** Shared partial with safety disclaimer

Templates created:
1. **verification-code.hbs** - "Підтвердження реєстрації" with 6-digit code display
2. **password-reset.hbs** - "Скидання пароля" with security warning box
3. **welcome.hbs** - "Ласкаво просимо до SAM!" with warm greeting and product introduction
4. **password-changed.hbs** - "Ваш пароль змінено" with timestamp and security notice

### Configuration
- **SMTP env vars:** SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM with safe defaults
- **nest-cli.json:** Assets config to copy templates to dist/email/templates/
- **.env.example:** SMTP section with Mailtrap example

## Decisions Made

**1. BullMQ for async job queue**
- **Context:** Email sending can take 1-3 seconds and may fail due to network issues
- **Decision:** Use BullMQ with Redis for reliable async delivery
- **Impact:** HTTP endpoints respond immediately, failures are retried automatically

**2. 3 retries with exponential backoff**
- **Context:** Email providers have transient failures (rate limits, network issues)
- **Decision:** 3 attempts with 2s initial delay, exponential backoff
- **Impact:** Balances reliability (handles transient failures) with timing (doesn't retry forever)

**3. Handlebars over React Email**
- **Context:** Need Ukrainian templates with dynamic content
- **Decision:** Use Handlebars (built into @nestjs-modules/mailer) over React Email
- **Impact:** Simpler setup, native NestJS integration, no additional build complexity

**4. Inline CSS in templates**
- **Context:** Email clients have limited CSS support
- **Decision:** All styles inline in template HTML
- **Impact:** Better email client compatibility, no external stylesheets

**5. Empty string defaults for SMTP**
- **Context:** Email isn't needed for unit tests or initial development
- **Decision:** SMTP vars default to empty string instead of required
- **Impact:** App starts without email config, jobs will fail but app won't crash

**6. Job cleanup strategy**
- **Context:** Redis can fill up with old job data
- **Decision:** removeOnComplete=100, removeOnFail=500
- **Impact:** Keep recent job history for debugging, prevent unbounded growth

## Task Commits

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Install email and queue dependencies | ae60e03 | package.json, package-lock.json |
| 2 | Configure SMTP env vars and email template assets | 4041dc6 | app.config.ts, .env.example, nest-cli.json |
| 3 | Create EmailModule, EmailService, and EmailProcessor | ca4e3fe | email.module.ts, email.service.ts, email.processor.ts, app.module.ts |
| 4 | Create Ukrainian-language Handlebars email templates | 07fdd75 | 4 .hbs templates + footer partial |

## Deviations from Plan

None - plan executed exactly as written.

## Technical Architecture

### Email Flow
1. **Controller calls EmailService method** (e.g., `emailService.sendVerificationCode(email, code)`)
2. **EmailService queues job to BullMQ** with job name and data
3. **Method returns immediately** (non-blocking)
4. **EmailProcessor picks up job** from Redis queue
5. **Processor renders Handlebars template** with job data
6. **MailerService sends via SMTP** to email provider
7. **On failure:** BullMQ retries up to 3 times with exponential backoff

### Redis Connection
- **Parsed from REDIS_URL env var** (format: `redis://host:port`)
- **Extracted:** hostname and port via URL parsing
- **Used by:** BullMQ queue connection config

### Template Resolution
- **Development:** `src/email/templates/*.hbs`
- **Production:** `dist/email/templates/*.hbs` (copied by nest-cli.json assets config)
- **Runtime:** `join(__dirname, 'templates')` resolves to correct location
- **Partials:** Handlebars automatically discovers `templates/partials/`

## Integration Points

### For Phase 3 Registration (03-01, 03-02, 03-03)
```typescript
// After user registration
await this.emailService.sendWelcome(user.email);
await this.emailService.sendVerificationCode(user.email, code);

// After verification success - welcome already sent
// (no additional email needed)

// For password reset request
await this.emailService.sendPasswordReset(user.email, resetCode);

// After password change
await this.emailService.sendPasswordChanged(user.email);
```

### Required SMTP Setup
For production, user needs to configure:
1. **Email provider:** SendGrid, Postmark, AWS SES, or any SMTP provider
2. **SMTP credentials:** Host, port, user, pass from provider dashboard
3. **From address:** Verified sender email (e.g., noreply@sam.app)
4. **Environment variables:** Set in .env from .env.example

For development:
- **Mailtrap.io:** Free SMTP testing (catches all emails, no delivery)
- **MailHog:** Local SMTP server (Docker: `mailhog/mailhog`)

## Verification

All verification criteria satisfied:
- ✓ `npm run build` compiles without errors
- ✓ `ls dist/email/templates/` shows all .hbs templates in build output
- ✓ Application starts without DI errors
- ✓ BullMQ connects to Redis (no connection errors)
- ✓ EmailService is injectable
- ✓ All four templates contain Ukrainian text
- ✓ All templates include footer partial
- ✓ `npm test` - existing tests still pass (40 passed)

## Success Criteria

All success criteria met:
- ✓ BullMQ email queue configured with Redis connection, 3 retries, exponential backoff
- ✓ EmailService queues jobs asynchronously (non-blocking)
- ✓ EmailProcessor sends emails via SMTP using MailerService
- ✓ Four Ukrainian-language Handlebars templates: verification-code, password-reset, welcome, password-changed
- ✓ Shared footer partial across all templates
- ✓ Templates included in build output via nest-cli.json assets
- ✓ Plain text fallback available (auto-generated by @nestjs-modules/mailer)
- ✓ Completed jobs cleaned up (removeOnComplete: 100)
- ✓ Satisfies EMAIL-01 through EMAIL-07 from project requirements

## Next Phase Readiness

**Phase 3 (Registration & Verification) - READY**

Email service is fully operational and ready for:
- Welcome emails after user registration
- Verification code delivery via email
- Password reset code delivery
- Password change confirmations

**Dependencies satisfied:**
- ✓ Structured logging (02-01) available for email job logging
- ✓ Rate limiting (02-02) can protect email-triggering endpoints
- ✓ Error handling (02-03) provides consistent error responses for email-related failures

**Blockers:** None

**Recommendations:**
1. Set up Mailtrap account for development email testing
2. Configure SMTP environment variables before Phase 3 testing
3. Consider adding email preview endpoint for development (optional)


## Self-Check: PASSED

All key files verified as created.
All commit hashes verified in git history.
