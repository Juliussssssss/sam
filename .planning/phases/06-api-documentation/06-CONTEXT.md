# Phase 6: API Documentation - Context

**Gathered:** 2026-02-09
**Status:** Ready for planning

<domain>
## Phase Boundary

OpenAPI/Swagger documentation for all 10 auth endpoints built in Phases 1-5 (register, verify, resend-verification, login, refresh, logout, forgot-password, verify-reset-code, reset-password). Interactive Swagger UI accessible at /api/docs for developers to explore the API. No "try it out" functionality - read-only documentation only.

</domain>

<decisions>
## Implementation Decisions

### Documentation Depth & Style
- **Description length**: Standard (1 paragraph) - what endpoint does + key behavior notes + rate limiting
- **Examples**: All endpoints get request/response examples (success + common errors)
- **Tone**: Concise/technical - imperative, minimal. "Registers user. Sends verification code. Returns 201 on success."
- **Security documentation**: Rate limits and security notes in endpoint descriptions. "Rate limited: 3/hour per IP."
- **Anti-enumeration**: Explicit security notes - clearly explain "Returns same message whether email exists or not to prevent enumeration"
- **Email language**: Skip (internal detail) - don't mention Ukrainian emails in API docs

### Organization & Grouping
- **Grouping strategy**: By resource - Tags: Auth, Users, Tokens (traditional REST grouping)
- **Endpoint order**: Alphabetical within each tag for predictability
- **Cross-references**: Add in descriptions - "After registration, call POST /auth/verify with the code"
- **API overview**: Full overview at top - what the API does, auth requirements, rate limiting, error format

### Interactive UI Setup
- **Try-it-out**: Fully read-only - disable all "Try it out" buttons; docs are for reading only
- **Server URL**: No server URL - show endpoints as relative paths only
- **Spec download**: UI only - no downloadable JSON/YAML spec files

### Schema & Validation Details
- **DTO property detail**: Full validation rules - show all constraints (@MinLength(8), @Matches(regex), @IsEmail, required/optional)
- **Error responses**: All possible errors per endpoint - document every status code (400, 401, 409, 429, 500)
- **Error examples**: Real error messages - use actual exception text ("Invalid credentials", "Email already registered")
- **Rate limit headers**: Global note only - mention in API overview, don't repeat per endpoint

### Claude's Discretion
- Exact OpenAPI decorator syntax
- Tag descriptions and metadata
- Schema naming conventions
- Swagger UI theme/styling

</decisions>

<specifics>
## Specific Ideas

- Documentation should feel professional and complete - developers should be able to understand the entire auth flow from the docs alone
- Cross-references between related endpoints (register → verify → login flow) help developers understand the sequence
- Security notes (anti-enumeration, rate limiting) are important to document explicitly so developers understand the security design

</specifics>

<deferred>
## Deferred Ideas

None - discussion stayed within phase scope

</deferred>

---

*Phase: 06-api-documentation*
*Context gathered: 2026-02-09*
