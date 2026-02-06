---
phase: 02-infrastructure
plan: 03
subsystem: infrastructure
requires:
  - 02-01-structured-logging
provides:
  - global-exception-handling
  - structured-error-responses
  - custom-auth-exceptions
  - sensitive-data-sanitization
affects:
  - 03-01-registration-endpoint
  - 03-02-verification-endpoint
  - 03-03-login-endpoint
  - 03-04-logout-endpoint
  - 03-05-token-refresh
tech-stack:
  added: []
  patterns:
    - exception-filters
    - custom-exceptions
    - error-sanitization
key-files:
  created:
    - src/common/exceptions/auth.exceptions.ts
    - src/common/filters/all-exceptions.filter.ts
    - src/common/filters/http-exception.filter.ts
  modified:
    - src/app.module.ts
    - src/main.ts
decisions:
  - id: ERR-01
    decision: Use NestJS exception filters for global error handling
    rationale: Exception filters provide centralized error handling with access to request/response context and DI
    date: 2026-02-06
  - id: ERR-02
    decision: Two-tier filter strategy (AllExceptionsFilter + HttpExceptionFilter)
    rationale: Catch-all filter ensures no unhandled errors leak. HttpException filter provides structured responses for expected errors
    date: 2026-02-06
  - id: ERR-03
    decision: Generic 500 message for unhandled errors
    rationale: Never expose internal error details (stack traces, sensitive data) to clients
    date: 2026-02-06
  - id: ERR-04
    decision: Custom auth exception classes with sensible defaults
    rationale: Controllers can throw semantic exceptions without constructing error details. Prevents email enumeration and timing attacks
    date: 2026-02-06
  - id: ERR-05
    decision: Recursive sanitization for error logs
    rationale: Sensitive keys (password, token, secret) must be stripped from nested objects before logging
    date: 2026-02-06
tags:
  - error-handling
  - exceptions
  - security
  - logging
  - infrastructure
duration: 4
completed: 2026-02-06
---

# Phase 02 Plan 03: Global Exception Handling Summary

**One-liner:** Implemented global exception filters with structured JSON error responses, custom auth exception classes for semantic errors, and sensitive data sanitization in logs

## What Was Built

Created a two-tier exception handling system that ensures all errors return consistent structured responses and sensitive data never leaks to logs or clients.

### Key Features

1. **AllExceptionsFilter** - Catch-all filter for unhandled exceptions
   - Always returns 500 with "Internal server error" message (no internal details exposed)
   - Logs sanitized error context via PinoLogger
   - Recursive sanitization strips sensitive keys: password, token, accessToken, refreshToken, secret, authorization, cookie
   - Stack traces included only in development mode

2. **HttpExceptionFilter** - Structured responses for HttpException subclasses
   - Preserves original status code and message
   - Handles validation errors from ValidationPipe (array of error messages)
   - Logs at WARN level (expected client errors)
   - Returns consistent format: `{ statusCode, message, timestamp, path }`

3. **Custom Auth Exception Classes** - Five semantic exception types for auth flows
   - InvalidCredentialsException (401) - generic message prevents email enumeration
   - AccountLockedException (403) - no timing/count info to prevent timing attacks
   - EmailNotVerifiedException (403) - blocks unverified users
   - TokenExpiredException (401) - for expired JWTs
   - TokenReusedException (401) - for refresh token reuse detection

4. **Global Filter Registration** - DI-enabled filters in main.ts
   - Both filters registered as providers in AppModule
   - Retrieved via `app.get()` for proper dependency injection
   - Applied in correct order: AllExceptionsFilter (catch-all), then HttpExceptionFilter (specific)

### Implementation Details

**Custom Auth Exceptions (src/common/exceptions/auth.exceptions.ts):**
- All extend HttpException from @nestjs/common
- Call `super(message, statusCode)` with sensible defaults
- Allow message override via optional constructor parameter
- Security-safe default messages (no timing info, no specifics that aid attackers)

**AllExceptionsFilter (src/common/filters/all-exceptions.filter.ts):**
- Decorated with `@Catch()` - catches everything not caught by HttpExceptionFilter
- Injects PinoLogger via constructor
- In catch method:
  - Extracts error name and message
  - Calls private `sanitizeForLog()` method to strip sensitive keys
  - Logs error with `this.logger.error()` including statusCode, path, method, errorName
  - Returns 500 with generic message
  - Conditionally includes stack trace in development (`process.env.NODE_ENV === 'development'`)
- Private `sanitizeForLog()` method:
  - Recursively traverses objects and arrays
  - Checks keys against sensitive list (password, token, accessToken, refreshToken, secret, authorization, cookie)
  - Replaces sensitive values with '[REDACTED]'
  - Returns sanitized copy (does not mutate original)

**HttpExceptionFilter (src/common/filters/http-exception.filter.ts):**
- Decorated with `@Catch(HttpException)` - catches HttpException and subclasses
- Injects PinoLogger via constructor
- In catch method:
  - Gets status via `exception.getStatus()`
  - Gets response via `exception.getResponse()` (can be string or object)
  - Extracts message (handles both string and object formats)
  - Logs at WARN level with statusCode, path, method
  - Returns structured JSON: `{ statusCode, message, timestamp, path }`

**Global Registration (src/main.ts):**
- Both filters added to AppModule providers array
- In bootstrap():
  - Retrieve filters via `app.get(AllExceptionsFilter)` and `app.get(HttpExceptionFilter)`
  - Register with `app.useGlobalFilters(allExceptionsFilter, httpExceptionFilter)`
  - Order matters: NestJS applies filters in reverse, so catch-all is first, specific is second

## Task Commits

| Task | Commit  | Description                                         |
| ---- | ------- | --------------------------------------------------- |
| 1    | 7706898 | Create custom auth exception classes               |
| 2    | 58cd346 | Add global exception filters with structured errors |

## Verification Results

All verification criteria met:

1. ✅ `npm run build` - Compiled without errors
2. ✅ Normal HTTP request returns expected response (not affected by filters)
3. ✅ Unknown route returns 404 with structured JSON: `{"statusCode":404,"message":"Cannot GET /unknown-route","timestamp":"2026-02-06T17:26:47.475Z","path":"/unknown-route"}`
4. ✅ Custom auth exception (InvalidCredentialsException) returns 401 with structured format: `{"statusCode":401,"message":"Invalid credentials","timestamp":"...","path":"..."}`
5. ✅ Unhandled error returns 500 with "Internal server error" and stack trace in development mode
6. ✅ Error logs contain statusCode, path, method context (logged via PinoLogger)
7. ✅ `npm test` - All 40 existing tests passed (3 suites)

Sample error responses:

**404 HttpException:**
```json
{
  "statusCode": 404,
  "message": "Cannot GET /unknown-route",
  "timestamp": "2026-02-06T17:26:47.475Z",
  "path": "/unknown-route"
}
```

**401 Custom Auth Exception:**
```json
{
  "statusCode": 401,
  "message": "Invalid credentials",
  "timestamp": "2026-02-06T17:27:21.719Z",
  "path": "/test-exceptions/invalid-credentials"
}
```

**500 Unhandled Error (development):**
```json
{
  "statusCode": 500,
  "message": "Internal server error",
  "timestamp": "2026-02-06T17:27:23.033Z",
  "path": "/test-exceptions/unhandled-error",
  "stack": "Error: This is an unhandled error...\n    at TestExceptionsController..."
}
```

## Decisions Made

**ERR-01: Use NestJS exception filters for global error handling**
- Rationale: Exception filters provide centralized error handling with access to request/response context and dependency injection. Alternative (middleware) lacks DI support and can't access exception details.
- Implementation: @Catch decorators with ExceptionFilter interface

**ERR-02: Two-tier filter strategy (AllExceptionsFilter + HttpExceptionFilter)**
- Rationale: Catch-all filter ensures no unhandled errors leak internal details. HttpException filter provides structured responses for expected errors (validation, 404, custom auth exceptions).
- Implementation: AllExceptionsFilter catches everything, HttpExceptionFilter catches HttpException subclasses. NestJS applies in reverse order.

**ERR-03: Generic 500 message for unhandled errors**
- Rationale: Never expose internal error details (database errors, file paths, configuration issues) to clients. Stack traces only in development mode.
- Implementation: AllExceptionsFilter always returns "Internal server error"

**ERR-04: Custom auth exception classes with sensible defaults**
- Rationale: Controllers can throw semantic exceptions (InvalidCredentialsException, AccountLockedException) without constructing error details manually. Prevents email enumeration (generic "Invalid credentials") and timing attacks (no attempt count or lockout duration).
- Implementation: Five custom classes extending HttpException with security-safe defaults

**ERR-05: Recursive sanitization for error logs**
- Rationale: Sensitive keys (password, token, secret, authorization) must be stripped from nested objects before logging. Pino's redact only handles predefined paths, not dynamic error objects.
- Implementation: Private `sanitizeForLog()` method recursively traverses objects/arrays and replaces sensitive values with '[REDACTED]'

## Dependencies & Integration

**Consumed:**
- 02-01 (Structured Logging): PinoLogger injected into both filters for error logging

**Provides for downstream:**
- 03-01 (Registration Endpoint): Can throw EmailNotVerifiedException if user tries to login before verifying
- 03-02 (Verification Endpoint): Can throw TokenExpiredException for expired verification codes
- 03-03 (Login Endpoint): Can throw InvalidCredentialsException, AccountLockedException
- 03-04 (Logout Endpoint): Can throw TokenExpiredException for expired access tokens
- 03-05 (Token Refresh): Can throw TokenExpiredException, TokenReusedException

## Success Criteria Met

✅ Global AllExceptionsFilter catches all unhandled exceptions
✅ Global HttpExceptionFilter handles all HttpException subclasses
✅ Both filters produce consistent structured JSON responses (statusCode, message, timestamp, path)
✅ Error logs use PinoLogger with sensitive data sanitization
✅ Stack traces only in development mode (process.env.NODE_ENV check)
✅ Five custom auth exception classes ready for use in auth endpoints
✅ Satisfies ERR-01 (global handler), ERR-02 (standardized format), ERR-03 (no sensitive data in logs), ERR-05 (custom exceptions)

## Deviations from Plan

None - plan executed exactly as written.

## Next Phase Readiness

**Blockers:** None

**Concerns:** None

**Ready for:**
- Phase 3 (Authentication Endpoints): All auth exception classes and global error handling ready
- 02-04 (Email Service): If email sending fails, AllExceptionsFilter will catch and log sanitized errors

## Performance Notes

- Exception filters add minimal overhead (only invoked when exceptions occur)
- Recursive sanitization is efficient for typical error objects (shallow nesting)
- PinoLogger integration ensures async logging (non-blocking)
- Filters registered once at bootstrap (no per-request overhead)

## Self-Check: PASSED

All created files exist:
- ✅ src/common/exceptions/auth.exceptions.ts
- ✅ src/common/filters/all-exceptions.filter.ts
- ✅ src/common/filters/http-exception.filter.ts

All commits exist:
- ✅ 7706898
- ✅ 58cd346
