# Phase 1: Foundation - Research

**Researched:** 2026-02-05
**Domain:** NestJS backend with Prisma ORM, PostgreSQL, Redis, JWT authentication (RS256), bcrypt password hashing
**Confidence:** HIGH

## Summary

Phase 1 establishes a production-ready NestJS foundation with type-safe database access via Prisma, containerized local development via Docker Compose, and security primitives (JWT RS256 tokens + bcrypt password hashing) ready for auth endpoints to consume.

The modern NestJS ecosystem in 2026 strongly favors:
- **Prisma ORM** over TypeORM for superior developer experience, type safety, and tooling
- **RS256 JWT signing** (asymmetric) over HS256 for microservices and distributed verification
- **bcrypt cost factor 12** as the new minimum (up from 10), targeting 200-400ms hash time
- **Docker Compose** for local PostgreSQL + Redis with zero manual setup
- **Modular/feature-based** project structure over layer-based organization

All findings verified against official documentation (Prisma, NestJS), recent 2025-2026 articles, and community consensus. The stack is production-proven in SaaS, FinTech, and enterprise applications.

**Primary recommendation:** Use NestJS CLI scaffold + Prisma ORM + Docker Compose, configure global ValidationPipe, implement PrismaService pattern, generate RS256 keys via OpenSSL, enforce password validation with class-validator, and organize code by domain feature.

## Standard Stack

The established libraries/tools for this domain:

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| **@nestjs/cli** | Latest | Project scaffolding | Official CLI, generates modules/controllers/services with proper structure |
| **@nestjs/core** | Latest | Framework core | Required dependency for NestJS applications |
| **@nestjs/common** | Latest | Decorators, pipes, guards | Provides core decorators (@Injectable, @Module, etc.) |
| **@nestjs/platform-express** | Latest | Express adapter | Default HTTP server (can swap to Fastify) |
| **@nestjs/config** | Latest | Environment variable management | First-class .env support with validation via Joi or class-validator |
| **Prisma** | v7+ | Type-safe ORM | Best-in-class DX, schema-first workflow, powerful migrations, superior to TypeORM for new projects |
| **@prisma/client** | Matches Prisma | Database client | Auto-generated from schema, fully type-safe |
| **bcrypt** | 5.x | Password hashing | Industry standard, constant-time comparison built-in |
| **@nestjs/jwt** | Latest | JWT utilities | NestJS-native JWT generation/validation |
| **@nestjs/passport** | Latest | Auth middleware | Integrates Passport.js strategies |
| **passport-jwt** | Latest | JWT strategy | Extracts/validates JWTs from bearer tokens |
| **class-validator** | Latest | DTO validation | Decorator-based validation, integrates with ValidationPipe |
| **class-transformer** | Latest | DTO transformation | Auto-transforms plain objects to class instances |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| **joi** | Latest | Schema validation | Alternative to class-validator for ConfigModule validation |
| **tsx** | Latest | TypeScript execution | Runs seed scripts (`tsx prisma/seed.ts`) |
| **@types/passport-jwt** | Latest | TypeScript types | Development dependency for passport-jwt |
| **@types/bcrypt** | Latest | TypeScript types | Development dependency for bcrypt |

### Development/DevOps

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| **Docker Compose** | v2+ | Local services orchestration | Runs PostgreSQL + Redis containers |
| **ESLint** | 8.x+ | Linting | Included by NestJS CLI, supports flat config format |
| **Prettier** | Latest | Code formatting | Included by NestJS CLI, integrated with ESLint |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Prisma | TypeORM | TypeORM offers more direct SQL control, larger ecosystem, mature enterprise support, but sacrifices DX and type safety. Choose TypeORM if you need fine-grained SQL control or have legacy Active Record patterns. |
| Prisma | Drizzle ORM | Drizzle is newer (2023+), offers lighter-weight ORM-like experience, but lacks Prisma's mature tooling and migration ecosystem. Consider for greenfield projects prioritizing minimal abstraction. |
| bcrypt | Argon2 | Argon2 is newer, won first Password Hashing Competition (2015), but bcrypt remains industry standard with broader support. Argon2 recommended for highest-security contexts (gov, finance). |
| RS256 | HS256 | HS256 is faster, simpler (symmetric key), but requires sharing secret across all services. Only use HS256 for single-service architectures under same administrative control. |

**Installation:**
```bash
# Install NestJS CLI globally
npm install -g @nestjs/cli

# Create new project
nest new sam --strict

# Install dependencies
npm install @nestjs/config @nestjs/jwt @nestjs/passport passport-jwt bcrypt prisma @prisma/client class-validator class-transformer

# Install dev dependencies
npm install --save-dev @types/passport-jwt @types/bcrypt tsx

# Initialize Prisma
npx prisma init
```

## Architecture Patterns

### Recommended Project Structure

```
sam/
├── prisma/
│   ├── schema.prisma          # Database schema (tables, relations)
│   ├── migrations/            # SQL migrations (auto-generated)
│   └── seed.ts                # Development seed data
├── src/
│   ├── common/                # Shared utilities
│   │   ├── decorators/        # Custom decorators
│   │   ├── guards/            # Auth guards
│   │   ├── interceptors/      # Request/response interceptors
│   │   ├── pipes/             # Validation pipes
│   │   └── filters/           # Exception filters
│   ├── config/                # Environment configuration
│   │   ├── database.config.ts
│   │   ├── jwt.config.ts
│   │   └── redis.config.ts
│   ├── auth/                  # Auth module (feature-based)
│   │   ├── dto/               # Request/response DTOs
│   │   ├── services/          # Auth business logic
│   │   ├── guards/            # JWT guard
│   │   ├── strategies/        # Passport strategies
│   │   ├── auth.controller.ts
│   │   └── auth.module.ts
│   ├── users/                 # Users module (feature-based)
│   │   ├── dto/
│   │   ├── users.service.ts
│   │   ├── users.controller.ts
│   │   └── users.module.ts
│   ├── prisma/                # Prisma module
│   │   ├── prisma.service.ts  # PrismaClient wrapper
│   │   └── prisma.module.ts
│   ├── app.module.ts          # Root module
│   └── main.ts                # Application entry point
├── docker-compose.yml         # PostgreSQL + Redis
├── .env                       # Environment variables (gitignored)
├── .env.example               # Template for .env
├── .eslintrc.js               # ESLint config
├── .prettierrc                # Prettier config
└── tsconfig.json              # TypeScript config
```

**Key principles:**
- **Feature-based modules** (auth/, users/) over layer-based (controllers/, services/)
- **Each module is self-contained** with its own controllers, services, DTOs
- **Common folder** for cross-cutting concerns
- **Config folder** for environment-specific settings
- **Prisma as injectable service** via PrismaModule

### Pattern 1: PrismaService as Injectable

**What:** Wrap PrismaClient in a NestJS service for dependency injection

**When to use:** Always - this is the standard Prisma + NestJS pattern

**Example:**
```typescript
// Source: https://www.prisma.io/docs/guides/nestjs

import { Injectable } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

@Injectable()
export class PrismaService extends PrismaClient {
  constructor() {
    const adapter = new PrismaPg({
      connectionString: process.env.DATABASE_URL as string,
    });
    super({ adapter });
  }
}
```

**Why:** Enables injecting `PrismaService` into any service, leveraging NestJS DI container. Services remain testable via mock PrismaService.

### Pattern 2: Global ValidationPipe

**What:** Automatically validate all DTOs across the application

**When to use:** Always - prevents unvalidated input from reaching controllers

**Example:**
```typescript
// Source: NestJS official docs + community best practices

// main.ts
import { ValidationPipe } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,           // Auto-transform to DTO class instances
      whitelist: true,           // Strip props not in DTO
      forbidNonWhitelisted: true, // Throw error if extra props sent
    }),
  );

  await app.listen(3000);
}
bootstrap();
```

**Why:** Enforces contract validation globally, prevents injection attacks, ensures type safety at runtime.

### Pattern 3: Environment Configuration with Validation

**What:** Load and validate environment variables at startup

**When to use:** Always - fail fast if config is invalid

**Example:**
```typescript
// Source: https://mdjamilkashemporosh.medium.com/nestjs-environment-variables-best-practices-for-validating-and-structuring-configs-a24a8e8d93c1

// app.module.ts
import { ConfigModule } from '@nestjs/config';
import * as Joi from 'joi';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: Joi.object({
        DATABASE_URL: Joi.string().required(),
        REDIS_URL: Joi.string().required(),
        JWT_PRIVATE_KEY: Joi.string().required(),
        JWT_PUBLIC_KEY: Joi.string().required(),
        JWT_ACCESS_EXPIRES: Joi.string().default('15m'),
        JWT_REFRESH_EXPIRES: Joi.string().default('7d'),
      }),
    }),
  ],
})
export class AppModule {}
```

**Why:** Application won't start with missing/invalid config, preventing runtime surprises.

### Pattern 4: JWT Strategy with RS256

**What:** Passport strategy that validates RS256 JWTs

**When to use:** Always for RS256 auth

**Example:**
```typescript
// Source: https://medium.com/@camillefauchier/implementing-authentication-in-nestjs-using-passport-and-jwt-5a565aa521de

import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private configService: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_PUBLIC_KEY'),
      algorithms: ['RS256'],
    });
  }

  async validate(payload: any) {
    return { userId: payload.sub, email: payload.email };
  }
}
```

**Why:** Extracts JWT from `Authorization: Bearer <token>`, verifies signature with public key, attaches user to request.

### Pattern 5: Refresh Token Rotation with Reuse Detection

**What:** Generate new access + refresh token on refresh, detect if old refresh token reused (indicates theft)

**When to use:** Required for FOUND-04 (token rotation + reuse detection)

**Example:**
```typescript
// Source: https://dev.to/zenstok/how-to-implement-refresh-tokens-with-token-rotation-in-nestjs-1deg

async refreshTokens(userId: string, refreshToken: string) {
  // 1. Validate refresh token
  const storedToken = await this.prisma.refreshToken.findUnique({
    where: { token: refreshToken },
  });

  if (!storedToken) {
    // Token not found - possible reuse attack
    // Revoke ALL tokens for this user
    await this.prisma.refreshToken.deleteMany({
      where: { userId },
    });
    throw new UnauthorizedException('Token reuse detected');
  }

  // 2. Check if token is expired
  if (storedToken.expiresAt < new Date()) {
    throw new UnauthorizedException('Refresh token expired');
  }

  // 3. Generate new token pair
  const tokens = await this.generateTokenPair(userId);

  // 4. Delete old refresh token, store new one
  await this.prisma.refreshToken.delete({
    where: { token: refreshToken },
  });

  await this.prisma.refreshToken.create({
    data: {
      token: tokens.refreshToken,
      userId,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
    },
  });

  return tokens;
}
```

**Why:** If attacker steals refresh token and uses it, legitimate user's next refresh attempt will detect the reuse and revoke all tokens.

### Pattern 6: Password Hashing and Validation

**What:** Hash passwords with bcrypt cost 12, validate strength, compare timing-safe

**When to use:** Always for password handling

**Example:**
```typescript
// Source: Multiple sources + bcrypt best practices

import * as bcrypt from 'bcrypt';
import { IsStrongPassword } from 'class-validator';

// DTO with password strength validation
export class CreateUserDto {
  @IsStrongPassword({
    minLength: 8,
    minLowercase: 1,
    minUppercase: 1,
    minNumbers: 1,
    minSymbols: 1,
  })
  password: string;
}

// Password service
export class PasswordService {
  private readonly BCRYPT_ROUNDS = 12;

  async hash(password: string): Promise<string> {
    return bcrypt.hash(password, this.BCRYPT_ROUNDS);
  }

  async compare(password: string, hash: string): Promise<boolean> {
    // bcrypt.compare is timing-safe
    return bcrypt.compare(password, hash);
  }
}
```

**Why:** Cost 12 = 200-400ms (current 2026 minimum), timing-safe comparison prevents timing attacks, class-validator enforces strength before hashing.

### Pattern 7: Docker Compose Local Development

**What:** Single command to start PostgreSQL + Redis

**When to use:** Always for local development

**Example:**
```yaml
# Source: https://www.tomray.dev/nestjs-docker-compose-postgres

version: '3.8'

services:
  postgres:
    image: postgres:16-alpine
    container_name: sam-postgres
    environment:
      POSTGRES_USER: samuser
      POSTGRES_PASSWORD: sampass
      POSTGRES_DB: samdb
    ports:
      - '5432:5432'
    volumes:
      - postgres_data:/var/lib/postgresql/data

  redis:
    image: redis:7-alpine
    container_name: sam-redis
    ports:
      - '6379:6379'
    volumes:
      - redis_data:/data

volumes:
  postgres_data:
  redis_data:
```

**Why:** Zero-config local environment, consistent across team, matches production setup.

### Anti-Patterns to Avoid

- **Business logic in controllers:** Controllers should be thin routing layers. Put business logic in services.
- **Raw objects without validation:** Always use DTOs with class-validator decorators.
- **Creating new provider instances manually:** Use dependency injection, don't `new MyService()`.
- **Circular dependencies:** Organize modules by feature to reduce cross-module coupling. Use `forwardRef()` only as last resort.
- **HS256 for distributed systems:** HS256 requires sharing secret across all services. Use RS256 for microservices.
- **Global wildcard CORS:** `cors: { origin: '*' }` is a security vulnerability. Whitelist specific origins.
- **Ignoring Prisma connection pooling:** Serverless/high-traffic apps exhaust connections quickly. Configure `connection_limit` and `pool_timeout`.

## Don't Hand-Roll

Problems that look simple but have existing solutions:

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| **JWT generation/validation** | Custom crypto logic | `@nestjs/jwt` + `passport-jwt` | RS256 requires handling RSA keys, signature verification, expiration checks. Libraries handle edge cases (clock skew, algorithm confusion attacks). |
| **Password hashing** | Custom hash function | `bcrypt` | bcrypt is timing-safe, adaptive (cost increases with hardware), salting built-in. Custom solutions miss timing attack mitigations. |
| **DTO validation** | Manual `if (typeof x !== 'string')` | `class-validator` + `ValidationPipe` | Decorators are declarative, ValidationPipe integrates globally, handles nested validation, custom validators. Manual checks become unmaintainable. |
| **Environment variable loading** | `process.env.X` everywhere | `@nestjs/config` with validation | ConfigModule supports `.env` files, validation schemas, type-safe access. Direct `process.env` has no validation, fails at runtime. |
| **Database migrations** | Hand-written SQL files | Prisma Migrate | Prisma tracks migration state, generates SQL from schema changes, handles rollbacks. Manual migrations miss edge cases (concurrent migrations, schema drift). |
| **Request ID tracking** | Custom middleware | `nestjs-pino` or `@nestjs/common` interceptors | Correlation IDs require propagating through async contexts, logging integration. Libraries handle async_hooks, distributed tracing. |
| **Rate limiting** | Custom counters | `@nestjs/throttler` | Rate limiting needs sliding windows, distributed state (Redis), DDoS protection. Custom solutions miss edge cases. |
| **Refresh token rotation** | Manual token swapping | Established pattern (see Pattern 5) | Reuse detection requires tracking token families, revoking on suspicious activity. Easy to implement incorrectly. |

**Key insight:** Auth and security domains have subtle edge cases. Trust battle-tested libraries over custom implementations.

## Common Pitfalls

### Pitfall 1: Missing Provider in Module

**What goes wrong:** `Error: Nest can't resolve dependencies of X`

**Why it happens:** NestJS relies on dependency injection. If a service isn't in a module's `providers` array, the DI container can't instantiate it.

**How to avoid:** Always add services to `providers`, controllers to `controllers`, and modules to `imports`.

**Warning signs:** Cannot inject dependency errors, "X is not a valid constructor" errors.

**Example:**
```typescript
// BAD
@Module({
  controllers: [AuthController],
  // Missing AuthService in providers!
})

// GOOD
@Module({
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, PrismaService],
})
```

### Pitfall 2: Prisma Connection Pooling in Serverless

**What goes wrong:** `Error: Can't reach database server` or `too many clients already`

**Why it happens:** Each serverless function creates a PrismaClient instance. With 200 concurrent functions, you hit PostgreSQL's connection limit (default 100).

**How to avoid:**
- Set `connection_limit=1` for serverless
- Use connection pooler (PgBouncer, Prisma Accelerate)
- Configure `pool_timeout` for queue behavior

**Warning signs:** Intermittent database connection errors under load.

**Example:**
```typescript
// Source: https://www.prisma.io/docs/orm/prisma-client/setup-and-configuration/databases-connections/connection-pool

// In Prisma schema
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

// DATABASE_URL for serverless:
// postgresql://user:pass@host:5432/db?connection_limit=1&pool_timeout=20
```

### Pitfall 3: Bcrypt Blocking Event Loop

**What goes wrong:** API becomes unresponsive during high auth traffic

**Why it happens:** bcrypt is CPU-intensive (cost 12 = 200-400ms). Synchronous `bcrypt.hashSync` blocks Node.js event loop.

**How to avoid:** Always use async `bcrypt.hash()` and `bcrypt.compare()`, never the Sync variants.

**Warning signs:** Response times spike during login/signup, other endpoints slow down.

**Example:**
```typescript
// BAD - blocks event loop
const hash = bcrypt.hashSync(password, 12);

// GOOD - async, non-blocking
const hash = await bcrypt.hash(password, 12);
```

### Pitfall 4: Circular Dependencies Between Modules

**What goes wrong:** `Error: Circular dependency between X and Y`

**Why it happens:** Module A imports Module B, Module B imports Module A. TypeScript + decorators make this a runtime error.

**How to avoid:**
- **Organize by feature, not layer** (reduces cross-module coupling)
- Use events/message bus for cross-module communication
- Only use `forwardRef()` as last resort

**Warning signs:** "Circular dependency detected" errors, modules fail to load.

### Pitfall 5: JWT Algorithm Confusion Attack

**What goes wrong:** Attacker changes JWT header from `RS256` to `HS256`, signs with public key

**Why it happens:** If server accepts algorithm from JWT header, attacker can downgrade to symmetric algorithm and sign with the public key.

**How to avoid:** **Always hardcode allowed algorithms** in JWT strategy:

```typescript
// Source: OWASP JWT best practices

super({
  algorithms: ['RS256'], // HARDCODE - don't trust JWT header
  secretOrKey: publicKey,
});
```

**Warning signs:** Authentication bypass vulnerabilities, tokens validated when they shouldn't be.

### Pitfall 6: Seeding Runs Automatically in Production

**What goes wrong:** Production database gets wiped/overwritten with dev data

**Why it happens:** Prisma v6 and earlier auto-seeded during migrations. v7 requires explicit `npx prisma db seed`.

**How to avoid:**
- Use Prisma v7+ (seeding is explicit)
- Never run `npx prisma db seed` in production
- Use separate seed files for dev vs production

**Warning signs:** Production data loss after migrations.

### Pitfall 7: Logs Swallowed on Startup Errors

**What goes wrong:** App fails to start, but error isn't visible

**Why it happens:** NestJS swallows certain module initialization errors, especially in providers.

**How to avoid:**
- Wrap `bootstrap()` in try/catch
- Log errors in main.ts
- Use `--debug` flag: `npm run start:dev --debug`

**Warning signs:** App exits silently, no error logs.

**Example:**
```typescript
async function bootstrap() {
  try {
    const app = await NestFactory.create(AppModule);
    await app.listen(3000);
  } catch (error) {
    console.error('Failed to start application:', error);
    process.exit(1);
  }
}
```

## Code Examples

Verified patterns from official sources:

### Generating RS256 Key Pair

```bash
# Source: https://gist.github.com/ygotthilf/baa58da5c3dd1f69fae9

# Generate private key (2048-bit RSA)
openssl genrsa -out jwtRSA256-private.pem 2048

# Extract public key
openssl rsa -in jwtRSA256-private.pem -pubout -outform PEM -out jwtRSA256-public.pem

# Store in .env as base64 or raw PEM
JWT_PRIVATE_KEY="$(cat jwtRSA256-private.pem)"
JWT_PUBLIC_KEY="$(cat jwtRSA256-public.pem)"
```

### JWT Service with RS256

```typescript
// Source: NestJS JWT documentation + RS256 best practices

import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class TokenService {
  constructor(
    private jwtService: JwtService,
    private configService: ConfigService,
  ) {}

  generateAccessToken(userId: string, email: string): string {
    return this.jwtService.sign(
      { sub: userId, email },
      {
        privateKey: this.configService.get<string>('JWT_PRIVATE_KEY'),
        algorithm: 'RS256',
        expiresIn: '15m',
      },
    );
  }

  validateAccessToken(token: string): any {
    return this.jwtService.verify(token, {
      publicKey: this.configService.get<string>('JWT_PUBLIC_KEY'),
      algorithms: ['RS256'], // Hardcode to prevent algorithm confusion
    });
  }
}
```

### Prisma Seed Script

```typescript
// Source: https://www.prisma.io/docs/orm/prisma-migrate/workflows/seeding

// prisma/seed.ts
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // Upsert ensures idempotency
  await prisma.user.upsert({
    where: { email: 'admin@example.com' },
    update: {},
    create: {
      email: 'admin@example.com',
      passwordHash: '$2b$12$...', // Pre-hashed password
      name: 'Admin User',
    },
  });

  console.log('Seeding complete');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
```

### Database Migration Workflow

```bash
# Source: Prisma documentation

# 1. Edit schema.prisma
# 2. Create migration
npx prisma migrate dev --name add_user_table

# 3. Migration auto-applied to dev database
# 4. Prisma Client auto-regenerated

# For production:
npx prisma migrate deploy
```

### ConfigModule with Joi Validation

```typescript
// Source: https://egghead.io/lessons/node-js-configure-a-nestjs-api-with-environment-variables-using-configmodule-and-joi

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import * as Joi from 'joi';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
      validationSchema: Joi.object({
        NODE_ENV: Joi.string().valid('development', 'production', 'test').default('development'),
        DATABASE_URL: Joi.string().required(),
        REDIS_URL: Joi.string().required(),
        JWT_PRIVATE_KEY: Joi.string().required(),
        JWT_PUBLIC_KEY: Joi.string().required(),
      }),
    }),
  ],
})
export class AppModule {}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| **TypeORM** | **Prisma ORM** | 2020-2021 | Prisma offers superior DX, type safety, schema-first workflow. TypeORM still viable for legacy/enterprise. |
| **bcrypt cost 10** | **bcrypt cost 12** | 2025 | Hardware improvements made cost 10 too weak. 12 is new minimum (200-400ms). |
| **HS256 JWT** | **RS256 JWT** | 2018-2019 | Microservices adoption drove need for asymmetric signing. RS256 is now default for distributed systems. |
| **Manual .env parsing** | **@nestjs/config** | NestJS v7 (2020) | ConfigModule is now first-class, Joi validation built-in. |
| **Prisma auto-seeding** | **Explicit seeding** | Prisma v7 (2024) | Auto-seeding caused production data loss. Now must run `npx prisma db seed` explicitly. |
| **CommonJS** | **ESM (type: module)** | 2023-2024 | Node.js + TypeScript ecosystem shifting to ESM. Prisma v7 requires ESM for driver adapters. |
| **ESLint + Prettier separate** | **Integrated eslint-plugin-prettier** | 2022-2023 | Prettier now runs as ESLint rule, single command for lint + format. |
| **Connection limit = default** | **Connection limit tuning** | 2023-2024 | Serverless explosion exposed connection exhaustion. Now must configure `connection_limit` per deployment. |

**Deprecated/outdated:**
- **passport-local**: Still works, but modern apps use JWT or OAuth. Local sessions don't scale horizontally.
- **TypeORM Active Record pattern**: Data Mapper pattern is now preferred for testability.
- **Prisma 1.x**: Deprecated, migrated to Prisma 2+ (2020). Prisma 1 was GraphQL-focused, Prisma 2+ is ORM.
- **bcrypt.hashSync/compareSync**: Blocks event loop. Always use async variants.

## Open Questions

Things that couldn't be fully resolved:

1. **Redis caching strategy for JWTs**
   - What we know: Redis can cache user sessions, blacklist revoked tokens
   - What's unclear: Whether to cache JWT validation results (trades security for performance)
   - Recommendation: Don't cache JWT validation (stateless design). Use Redis for refresh token storage only.

2. **Connection pooler choice (PgBouncer vs Prisma Accelerate)**
   - What we know: Both solve connection exhaustion, PgBouncer is self-hosted, Accelerate is managed
   - What's unclear: Cost/performance tradeoffs for this project scale
   - Recommendation: Start without pooler (local dev), add PgBouncer if hitting connection limits in production.

3. **Argon2 vs bcrypt for new projects**
   - What we know: Argon2 won Password Hashing Competition, bcrypt is more mature
   - What's unclear: Whether ecosystem support has caught up to make Argon2 default
   - Recommendation: Stick with bcrypt (per STATE.md decision), revisit Argon2 in v2 if high-security requirements emerge.

4. **Prisma connection pooling in Prisma v7**
   - What we know: v7 uses driver adapters (pg package), connection pooling now handled by driver
   - What's unclear: Whether connection_limit param works the same as v6
   - Recommendation: Test connection pooling behavior in staging, monitor connection counts.

## Sources

### Primary (HIGH confidence)

- **Prisma Official Docs** - [How to use Prisma ORM and Prisma Postgres with NestJS](https://www.prisma.io/docs/guides/nestjs) - PrismaService pattern, module setup
- **Prisma Seeding Docs** - [Seeding | Prisma Documentation](https://www.prisma.io/docs/orm/prisma-migrate/workflows/seeding) - v7 seeding behavior
- **Prisma Connection Pooling** - [Connection pool | Prisma Documentation](https://www.prisma.io/docs/orm/prisma-client/setup-and-configuration/databases-connections/connection-pool) - connection_limit configuration
- **NestJS Official Docs** - [Documentation | NestJS](https://docs.nestjs.com/first-steps) - Project setup, modules
- **Auth0 RS256 vs HS256** - [RS256 vs HS256: What's the difference?](https://auth0.com/blog/rs256-vs-hs256-whats-the-difference/) - Algorithm comparison
- **OWASP Password Storage** - [Password Storage - OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) - bcrypt recommendations
- **OpenSSL Key Generation** - [How to generate JWT RS256 key · GitHub](https://gist.github.ygotthilf/baa58da5c3dd1f69fae9) - RS256 key pair generation

### Secondary (MEDIUM confidence)

- **Redis with NestJS, Prisma, and PostgreSQL** - [Medium article by Nagesh Adhav, Dec 2025](https://medium.com/@nageshadhavbncoe/redis-with-nestjs-prisma-and-postgresql-a-production-ready-backend-example-134abe1e167e) - Production architecture
- **NestJS Refresh Token Rotation** - [How to Implement Refresh Tokens with Token Rotation in NestJS - DEV Community](https://dev.to/zenstok/how-to-implement-refresh-tokens-with-token-rotation-in-nestjs-1deg) - Token rotation pattern
- **NestJS Environment Variables Best Practices** - [Medium article by Porosh](https://mdjamilkashemporosh.medium.com/nestjs-environment-variables-best-practices-for-validating-and-structuring-configs-a24a8e8d93c1) - ConfigModule validation
- **JWT Authentication with Passport** - [Medium article by Camille Fauchier](https://medium.com/@camillefauchier/implementing-authentication-in-nestjs-using-passport-and-jwt-5a565aa521de) - JWT strategy setup
- **Prisma vs TypeORM 2026** - [Medium article by Nexumo, Jan 2026](https://medium.com/@Nexumo_/prisma-or-typeorm-in-2026-the-nestjs-data-layer-call-ae47b5cfdd73) - ORM comparison
- **NestJS Project Structure Best Practices** - [Medium article by @rnab](https://arnab-k.medium.com/best-practices-for-structuring-a-nestjs-application-b3f627548220) - Folder organization
- **NestJS Docker Compose** - [NestJS + Redis + Postgres Local Development With Docker Compose](https://www.tomray.dev/nestjs-docker-compose-postgres) - Docker setup
- **bcrypt Cost Factor 2025-2026** - [npm bcrypt in 2026 – TheLinuxCode](https://thelinuxcode.com/npm-bcrypt-in-2026-password-hashing-that-fails-closed-and-how-to-ship-it-safely/) - Cost 12 recommendations

### Tertiary (LOW confidence, marked for validation)

- **NestJS Common Mistakes** - [10 Common mistakes to avoid when using Nest.js | Medium](https://medium.com/@enguerrandpp/10-common-mistakes-to-avoid-when-using-nest-js-ea96f5f460b0) - Pitfalls (community article)
- **Password Validation with class-validator** - [How to Add Validation with class-validator in NestJS](https://oneuptime.com/blog/post/2026-02-02-nestjs-class-validator/view) - class-validator patterns (recent)

## Metadata

**Confidence breakdown:**
- **Standard stack:** HIGH - All libraries verified against official docs, Prisma/NestJS documentation confirmed
- **Architecture:** HIGH - Prisma PrismaService pattern is official, JWT strategy from Auth0 + NestJS docs, project structure from multiple consistent sources
- **Pitfalls:** MEDIUM-HIGH - Circular dependencies, connection pooling, algorithm confusion from official docs + GitHub issues. bcrypt timing-safety has open issues but compare() is generally accepted as timing-safe.

**Research date:** 2026-02-05
**Valid until:** ~30 days (stable stack, minimal churn expected)

**Notes:**
- All library versions are "latest" because ecosystem moves quickly. Pin exact versions in package.json after installation.
- RS256 key generation verified with OpenSSL docs, multiple sources confirm 2048-bit minimum.
- bcrypt cost 12 is current 2026 minimum per multiple security articles + OWASP guidance (targeting <1s per hash).
- Prisma v7 changes (ESM, explicit seeding, driver adapters) confirmed via official Prisma docs.
- Docker Compose patterns verified across multiple NestJS starter repos and tutorial articles.
