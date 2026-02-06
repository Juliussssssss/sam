---
phase: 01-foundation
plan: 03
subsystem: database
tags: [prisma, postgresql, bcrypt, migrations, seed]

# Dependency graph
requires:
  - phase: 01-02
    provides: Docker Compose PostgreSQL and Prisma ORM setup
provides:
  - Prisma schema with User and RefreshToken models for JWT auth flows
  - Database migrations creating users and refresh_tokens tables
  - Development seed data with 3 test users (verified, unverified, locked)
affects: [01-04-password-service, 01-05-jwt-service, 01-06-auth-module]

# Tech tracking
tech-stack:
  added: [bcrypt@6.0.0, @types/bcrypt@6.0.0]
  patterns: [Prisma 7 adapter pattern, idempotent seed with upsert]

key-files:
  created: [prisma/schema.prisma, prisma/migrations/20260206074216_init_auth_schema/migration.sql, prisma/seed.ts, prisma/migrations/migration_lock.toml]
  modified: [prisma.config.ts, package.json]

key-decisions:
  - "Prisma 7 seed configuration in prisma.config.ts (not package.json)"
  - "Upsert pattern for idempotent seed data"
  - "familyId field for refresh token reuse detection"
  - "Soft-delete via revokedAt for audit trail"

patterns-established:
  - "Prisma 7 adapter: PrismaClient requires @prisma/adapter-pg configuration"
  - "Snake_case table names via @@map for PostgreSQL convention"
  - "Indexes on frequently queried fields (email, phone, token, userId, familyId)"

# Metrics
duration: 3min
completed: 2026-02-06
---

# Phase 01 Plan 03: Auth Schema Summary

**PostgreSQL schema with User/RefreshToken models, bcrypt-hashed seed users, and refresh token family tracking for reuse detection**

## Performance

- **Duration:** 3 min
- **Started:** 2026-02-06T07:41:23Z
- **Completed:** 2026-02-06T07:44:45Z
- **Tasks:** 3
- **Files modified:** 7

## Accomplishments
- Prisma schema defines User model with verification, account locking, and timestamps
- RefreshToken model supports token rotation with familyId for reuse detection
- PostgreSQL migration applied creating users and refresh_tokens tables with indexes
- Development seed data creates 3 test users with bcrypt-hashed passwords

## Task Commits

Each task was committed atomically:

1. **Task 1: Define auth schema in Prisma** - `6156a6a` (feat) - *completed in previous session*
2. **Task 2: Create and apply database migrations** - `f3dc5f9` (feat)
3. **Task 3: Create seed data script** - `15bc1ef` (feat)

## Files Created/Modified

### Created
- `prisma/schema.prisma` - User and RefreshToken models with verification, locking, and token rotation support
- `prisma/migrations/20260206074216_init_auth_schema/migration.sql` - SQL DDL for users and refresh_tokens tables
- `prisma/migrations/migration_lock.toml` - Prisma migration provider lock file
- `prisma/seed.ts` - Idempotent seed script using Prisma 7 adapter pattern

### Modified
- `prisma.config.ts` - Added seed command configuration (Prisma 7 pattern)
- `package.json` - Added bcrypt and @types/bcrypt dependencies

## Decisions Made

**1. Prisma 7 adapter pattern for PrismaClient**
- Prisma 7 requires explicit adapter configuration with connection pool
- Applied pattern: `new PrismaClient({ adapter: new PrismaPg(pool) })`
- Rationale: Maintains compatibility with latest Prisma version

**2. Seed configuration in prisma.config.ts**
- Prisma 7 moved seed config from package.json to prisma.config.ts
- Pattern: `migrations: { seed: "tsx prisma/seed.ts" }`
- Rationale: Aligns with Prisma 7 configuration approach

**3. Upsert pattern for seed data**
- Used `prisma.user.upsert()` instead of `create()`
- Rationale: Allows idempotent seed execution without duplicate key errors

**4. familyId field for refresh token reuse detection**
- All tokens in a rotation chain share the same familyId
- Enables detection of token theft when old token is reused
- Rationale: Security best practice for refresh token rotation

**5. Soft-delete via revokedAt field**
- RefreshToken model has nullable revokedAt timestamp
- Allows audit trail instead of hard delete
- Rationale: Security monitoring and forensics

## Deviations from Plan

None - plan executed exactly as written.

Note: Task 1 schema was already defined and committed in a previous session (commit 6156a6a). This execution validated the schema and proceeded with Tasks 2 and 3.

## Issues Encountered

**1. Prisma 7 datasource URL configuration**
- **Issue:** Added `url = env("DATABASE_URL")` to schema.prisma, but Prisma 7 validation failed
- **Resolution:** Prisma 7 moved datasource URL to prisma.config.ts, removed from schema
- **Learning:** Prisma 7 architectural change - datasource config is now in config file, not schema

**2. PrismaClient initialization in seed script**
- **Issue:** `new PrismaClient()` failed with "needs non-empty PrismaClientOptions"
- **Resolution:** Applied Prisma 7 adapter pattern with pg pool and @prisma/adapter-pg
- **Learning:** Prisma 7 requires explicit database adapter configuration

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

**Ready for next phases:**
- Schema supports all auth flows (registration, login, verification, token rotation)
- Seed data provides test users for development
- Migration applied cleanly to PostgreSQL

**Database schema supports:**
- User registration with email/phone
- Password-based authentication (passwordHash field)
- Email verification (verificationCode, verificationCodeExpiry, verificationAttempts)
- Account locking after failed login attempts (isLocked, lockExpiry, failedLoginAttempts)
- Refresh token rotation with reuse detection (familyId, revokedAt)

**No blockers or concerns.**

---
*Phase: 01-foundation*
*Plan: 03*
*Completed: 2026-02-06*

## Self-Check: PASSED

All files created and commits verified:
- prisma/schema.prisma: FOUND
- prisma/migrations/20260206074216_init_auth_schema/migration.sql: FOUND
- prisma/seed.ts: FOUND
- prisma/migrations/migration_lock.toml: FOUND

Commits:
- 6156a6a (Task 1): FOUND
- f3dc5f9 (Task 2): FOUND
- 15bc1ef (Task 3): FOUND

