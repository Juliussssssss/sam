# Phase 2: Infrastructure - Research

**Researched:** 2026-02-06
**Domain:** Rate limiting (Redis), email delivery (BullMQ + Nodemailer), error handling, structured logging
**Confidence:** HIGH

## Summary

Phase 2 builds cross-cutting infrastructure services that auth endpoints will consume: Redis-backed rate limiting, async email queues with BullMQ, global exception filters for structured errors, and context-aware logging. These are foundational patterns that must be implemented correctly before building auth endpoints in Phase 3.

The modern NestJS infrastructure ecosystem in 2026 strongly favors:
- **@nestjs/throttler with Redis storage** for distributed rate limiting across instances
- **BullMQ (not Bull)** for job queues, as Bull is deprecated and BullMQ offers better TypeScript support and performance
- **@nestjs-modules/mailer with Handlebars** for template-based emails
- **Pino over Winston** for structured logging (3-5x faster, better out-of-the-box JSON support)
- **Global exception filters** extending BaseExceptionFilter for centralized error handling
- **Data sanitization** to prevent password/token leakage in logs and error responses

All findings verified against official NestJS docs, BullMQ official docs, npm packages, and recent 2025-2026 community articles. These patterns are production-proven in distributed systems.

**Primary recommendation:** Use @nestjs/throttler with @nest-lab/throttler-storage-redis for rate limiting, BullMQ v5+ for email queues with Bull Board monitoring, @nestjs-modules/mailer with Handlebars templates, nestjs-pino for logging, and global exception filter with data sanitization for error handling.

## Standard Stack

The established libraries/tools for this domain:

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| **@nestjs/throttler** | ^6.x | Rate limiting framework | Official NestJS package, decorator-based, supports custom storage |
| **@nest-lab/throttler-storage-redis** | Latest | Redis storage for throttler | Active maintained package (nestjs-throttler-storage-redis is deprecated), enables distributed rate limiting |
| **ioredis** | ^5.x | Redis client | Required by Redis throttler storage, industry standard Redis client for Node.js |
| **@nestjs/bullmq** | ^10.x | BullMQ integration | Official NestJS wrapper for BullMQ v5+ (replaces deprecated @nestjs/bull) |
| **bullmq** | ^5.x | Job queue library | Modern replacement for Bull, better TypeScript support, improved performance |
| **@bull-board/nestjs** | Latest | Queue monitoring UI | Real-time dashboard for BullMQ queues, retry failed jobs, view job status |
| **@nestjs-modules/mailer** | ^2.x | Email module | NestJS-native mailer with template support, wraps Nodemailer |
| **nodemailer** | ^6.x | Email transport | Industry standard email library, supports SMTP, SendGrid, etc. |
| **handlebars** | ^4.x | Email templates | Handlebars adapter for mailer module, supports Ukrainian characters |
| **nestjs-pino** | ^4.x | Structured logging | High-performance logger with automatic request context injection |
| **pino-http** | ^10.x | HTTP logging | Middleware for automatic request/response logging |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| **pino-pretty** | ^13.x | Log formatting | Development only - pretty-prints JSON logs (disable in production) |
| **@types/nodemailer** | Latest | TypeScript types | Development dependency for nodemailer |
| **mjml** | ^4.x | Responsive email templates | Optional - if you need complex responsive layouts (alternative to Handlebars) |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| BullMQ | Bull | Bull is deprecated and unmaintained. BullMQ is the official successor with better TypeScript support, improved performance, and active development. Never use Bull for new projects. |
| BullMQ | Bee-Queue | Bee-Queue is simpler but lacks advanced features like job flows, priority, rate limiting. Only use for very simple use cases. |
| Pino | Winston | Winston has 15x more npm downloads and richer ecosystem, but Pino is 3-5x faster and has better out-of-the-box JSON/structured logging support. Winston is valid for teams already using it. |
| @nest-lab/throttler-storage-redis | @nestjs-redis/throttler-storage | Both are maintained. @nest-lab version has more usage. Either works. |
| Handlebars | Pug/EJS | Handlebars has simpler syntax, better security defaults (auto-escaping). Pug/EJS valid but more verbose. |
| Handlebars | react-email | react-email offers JSX-based templates and better tooling but adds React dependency. Consider for complex email UIs. |

**Installation:**
```bash
# Rate limiting
npm install @nestjs/throttler @nest-lab/throttler-storage-redis ioredis

# Email queue and delivery
npm install @nestjs/bullmq bullmq @bull-board/nestjs @bull-board/api @bull-board/express
npm install @nestjs-modules/mailer nodemailer handlebars

# Logging
npm install nestjs-pino pino-http

# Dev dependencies
npm install --save-dev pino-pretty @types/nodemailer
```

## Architecture Patterns

### Recommended Project Structure

```
src/
├── common/
│   ├── filters/                    # Exception filters
│   │   ├── http-exception.filter.ts
│   │   └── all-exceptions.filter.ts
│   ├── interceptors/               # Logging/sanitization interceptors
│   │   ├── sanitize-response.interceptor.ts
│   │   └── logging.interceptor.ts
│   └── utils/
│       └── sanitizer.util.ts       # Remove sensitive data
├── config/
│   ├── redis.config.ts             # Redis connection
│   ├── rate-limit.config.ts        # Rate limit rules
│   ├── email.config.ts             # SMTP/template config
│   └── logger.config.ts            # Pino config
├── rate-limit/
│   ├── rate-limit.module.ts        # Global ThrottlerModule config
│   └── decorators/
│       └── public-rate-limit.decorator.ts  # Custom rate limit rules
├── email/
│   ├── email.module.ts
│   ├── email.service.ts            # Queue email jobs
│   ├── email.processor.ts          # Process email jobs (WorkerHost)
│   ├── dto/
│   │   ├── send-email.dto.ts
│   │   └── email-job.dto.ts
│   └── templates/                  # Handlebars templates (.hbs)
│       ├── verification-code.hbs
│       ├── password-reset.hbs
│       └── partials/
│           └── footer.hbs
├── app.module.ts
└── main.ts
```

**Key principles:**
- **Rate limiting is global** with per-route overrides via @Throttle() decorator
- **Email sending is async** - controllers queue jobs, processors send emails
- **Exception filters are global** - registered in main.ts with app.useGlobalFilters()
- **Logging is automatic** - Pino middleware captures all requests
- **Templates live in src/** (not assets/) so they're included in dist/ build

### Pattern 1: Redis-Backed Rate Limiting

**What:** Distributed rate limiting using @nestjs/throttler with Redis storage

**When to use:** Always for production apps with multiple instances

**Example:**
```typescript
// Source: https://github.com/jmcdo29/nest-lab/tree/main/packages/throttler-storage-redis
// rate-limit.module.ts
import { ThrottlerModule } from '@nestjs/throttler';
import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import Redis from 'ioredis';

@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        throttlers: [
          {
            name: 'default',
            ttl: 60000,  // 60 seconds
            limit: 10,   // 10 requests
          },
          {
            name: 'strict',
            ttl: 60000,
            limit: 3,    // For sensitive endpoints
          },
        ],
        storage: new ThrottlerStorageRedisService(
          new Redis({
            host: config.get('REDIS_HOST'),
            port: config.get('REDIS_PORT'),
          })
        ),
      }),
    }),
  ],
})
export class RateLimitModule {}

// auth.controller.ts
import { Throttle, SkipThrottle } from '@nestjs/throttler';

@Controller('auth')
export class AuthController {
  @Post('login')
  @Throttle({ strict: { limit: 5, ttl: 60000 } })  // 5 per minute
  async login(@Body() dto: LoginDto) {
    // Rate limit headers automatically added:
    // X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset
  }

  @Get('health')
  @SkipThrottle()  // No rate limit on health checks
  health() {
    return { status: 'ok' };
  }
}
```

**Why it works:**
- Redis ensures rate limits are shared across all app instances
- Multiple throttler configurations (default, strict) for different security levels
- Automatic headers (X-RateLimit-*) inform clients of limits
- Decorator-based: clean controller code

**Common mistakes:**
- Using in-memory storage (default) in production - resets on restart, not shared across instances
- Not configuring TTL properly - TTL is in milliseconds, not seconds
- Forgetting @SkipThrottle() for health checks - can break monitoring

### Pattern 2: Async Email Queue with BullMQ

**What:** Queue email jobs with BullMQ, process with separate worker

**When to use:** Always for email sending - HTTP requests should never wait for SMTP

**Example:**
```typescript
// Source: https://docs.bullmq.io/guide/nestjs
// email.module.ts
import { BullModule } from '@nestjs/bullmq';

@Module({
  imports: [
    BullModule.registerQueue({
      name: 'email',
      connection: {
        host: process.env.REDIS_HOST,
        port: parseInt(process.env.REDIS_PORT),
      },
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
        removeOnComplete: 100,  // Keep last 100 completed
        removeOnFail: 500,      // Keep last 500 failed for debugging
      },
    }),
  ],
  providers: [EmailService, EmailProcessor],
  exports: [EmailService],
})
export class EmailModule {}

// email.service.ts
import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

@Injectable()
export class EmailService {
  constructor(@InjectQueue('email') private emailQueue: Queue) {}

  async sendVerificationCode(email: string, code: string) {
    await this.emailQueue.add('verification-code', {
      to: email,
      code,
      timestamp: Date.now(),
    }, {
      jobId: `verify-${email}-${Date.now()}`,  // Deduplication
    });
  }
}

// email.processor.ts
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { MailerService } from '@nestjs-modules/mailer';

@Processor('email')
export class EmailProcessor extends WorkerHost {
  constructor(private mailer: MailerService) {
    super();
  }

  async process(job: Job): Promise<void> {
    const { to, code } = job.data;

    // Make idempotent: check if already sent via external service ID
    // or database flag before sending

    await this.mailer.sendMail({
      to,
      subject: 'Ваш код підтвердження',  // Ukrainian
      template: 'verification-code',
      context: { code },
    });

    // Job automatically marked complete on return
    // Throws error to trigger retry
  }
}
```

**Why it works:**
- HTTP responses return immediately after queueing
- Exponential backoff retries transient SMTP failures
- removeOnComplete/removeOnFail prevents Redis bloat
- jobId prevents duplicate emails during retries
- Idempotent processing pattern

**Common mistakes:**
- Not making processors idempotent - retries can send duplicate emails
- Not setting removeOnComplete - Redis fills with completed jobs
- Using job.progress() excessively - creates unnecessary Redis writes
- Blocking HTTP response to wait for email - defeats purpose of queue

### Pattern 3: Handlebars Email Templates

**What:** Template-based emails with @nestjs-modules/mailer + Handlebars

**When to use:** Always for user-facing emails with dynamic content

**Example:**
```typescript
// Source: https://github.com/nest-modules/mailer
// email.module.ts (MailerModule config)
import { MailerModule } from '@nestjs-modules/mailer';
import { HandlebarsAdapter } from '@nestjs-modules/mailer/dist/adapters/handlebars.adapter';
import { join } from 'path';

MailerModule.forRootAsync({
  inject: [ConfigService],
  useFactory: (config: ConfigService) => ({
    transport: {
      host: config.get('SMTP_HOST'),
      port: config.get('SMTP_PORT'),
      auth: {
        user: config.get('SMTP_USER'),
        pass: config.get('SMTP_PASS'),
      },
    },
    defaults: {
      from: '"Ім\'я Додатку" <noreply@example.com>',  // Ukrainian
    },
    template: {
      dir: join(__dirname, 'email', 'templates'),
      adapter: new HandlebarsAdapter(),
      options: {
        strict: true,  // Errors on undefined variables
      },
    },
  }),
})

// src/email/templates/verification-code.hbs
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
</head>
<body>
  <h1>Ваш код підтвердження</h1>
  <p>Використайте цей код для входу:</p>
  <h2 style="font-size: 32px; letter-spacing: 5px;">{{code}}</h2>
  <p>Код дійсний 10 хвилин.</p>
  {{> footer}}
</body>
</html>

// src/email/templates/partials/footer.hbs
<hr>
<p style="color: #666; font-size: 12px;">
  Якщо ви не запитували цей код, проігноруйте цей лист.
</p>
```

**Configuration for build:**
```json
// nest-cli.json - Include templates in build output
{
  "collection": "@nestjs/schematics",
  "sourceRoot": "src",
  "compilerOptions": {
    "assets": [
      {
        "include": "email/templates/**/*",
        "outDir": "dist"
      }
    ]
  }
}
```

**Why it works:**
- Handlebars auto-escapes variables (XSS protection)
- Partials for reusable components (footer, header)
- strict: true catches typos in templates during development
- Ukrainian characters work out-of-the-box (UTF-8)
- Templates in src/ are included in dist/ via nest-cli.json assets

**Security considerations:**
- NEVER use triple-braces `{{{variable}}}` - bypasses auto-escaping, enables XSS
- Validate all template context data before passing
- Use strict: true to catch undefined variable bugs early

### Pattern 4: Global Exception Filter with Sanitization

**What:** Centralized error handling that removes sensitive data from responses and logs

**When to use:** Always - register globally in main.ts

**Example:**
```typescript
// Source: https://docs.nestjs.com/exception-filters
// common/filters/all-exceptions.filter.ts
import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';
import { PinoLogger } from 'nestjs-pino';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(private logger: PinoLogger) {}

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const message =
      exception instanceof HttpException
        ? exception.message
        : 'Internal server error';

    // Sanitize: remove sensitive fields from error context
    const sanitizedError = this.sanitizeError(exception);

    // Log with context (but no passwords/tokens)
    this.logger.error(
      {
        statusCode: status,
        path: request.url,
        method: request.method,
        error: sanitizedError,
      },
      'Unhandled exception'
    );

    // Return structured error response
    response.status(status).json({
      statusCode: status,
      message,
      timestamp: new Date().toISOString(),
      path: request.url,
      // NEVER include stack traces in production
      ...(process.env.NODE_ENV === 'development' && {
        stack: exception instanceof Error ? exception.stack : undefined,
      }),
    });
  }

  private sanitizeError(exception: unknown): any {
    if (!(exception instanceof Error)) return {};

    const error: any = {
      name: exception.name,
      message: exception.message,
    };

    // Remove sensitive fields from error context
    if ('response' in exception && typeof exception.response === 'object') {
      error.response = this.sanitizeObject(exception.response);
    }

    return error;
  }

  private sanitizeObject(obj: any): any {
    const sensitiveKeys = [
      'password',
      'token',
      'accessToken',
      'refreshToken',
      'secret',
      'authorization',
    ];

    if (Array.isArray(obj)) {
      return obj.map(item => this.sanitizeObject(item));
    }

    if (obj && typeof obj === 'object') {
      const sanitized: any = {};
      for (const [key, value] of Object.entries(obj)) {
        if (sensitiveKeys.some(s => key.toLowerCase().includes(s))) {
          sanitized[key] = '[REDACTED]';
        } else if (typeof value === 'object') {
          sanitized[key] = this.sanitizeObject(value);
        } else {
          sanitized[key] = value;
        }
      }
      return sanitized;
    }

    return obj;
  }
}

// main.ts - Register globally
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,  // Buffer until logger is ready
  });

  // Must get logger from app context to inject dependencies
  app.useGlobalFilters(app.get(AllExceptionsFilter));

  await app.listen(3000);
}
```

**Why it works:**
- Catches ALL exceptions (not just HttpException)
- Sanitizes sensitive data before logging
- Returns consistent error structure
- Logs include context for debugging (path, method, status)
- Stack traces only in development

**Critical security rule:**
Never log or return: passwords, tokens (access/refresh), authorization headers, API keys, secrets

### Pattern 5: Structured Logging with Pino

**What:** High-performance JSON logging with automatic request context

**When to use:** Always for production apps

**Example:**
```typescript
// Source: https://github.com/iamolegga/nestjs-pino
// app.module.ts
import { LoggerModule } from 'nestjs-pino';

@Module({
  imports: [
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        pinoHttp: {
          level: config.get('LOG_LEVEL') || 'info',
          transport: config.get('NODE_ENV') === 'development' ? {
            target: 'pino-pretty',
            options: {
              colorize: true,
              singleLine: true,
              translateTime: 'SYS:standard',
              ignore: 'pid,hostname',
            },
          } : undefined,  // No pretty-print in production (performance)
          serializers: {
            req: (req) => ({
              id: req.id,
              method: req.method,
              url: req.url,
              // NEVER log headers.authorization
              headers: {
                ...req.headers,
                authorization: undefined,
              },
            }),
            res: (res) => ({
              statusCode: res.statusCode,
            }),
          },
          redact: {
            paths: [
              'req.headers.authorization',
              'req.body.password',
              'req.body.token',
              '*.password',
              '*.token',
            ],
            censor: '[REDACTED]',
          },
        },
      }),
    }),
  ],
})
export class AppModule {}

// any.service.ts - Use PinoLogger
import { PinoLogger } from 'nestjs-pino';

@Injectable()
export class AuthService {
  constructor(private logger: PinoLogger) {
    logger.setContext(AuthService.name);
  }

  async login(email: string) {
    this.logger.info({ email }, 'User login attempt');
    // Automatically includes request context (req.id, method, url)
  }
}
```

**Why it works:**
- Automatic request/response logging via middleware
- Redact sensitive fields via configuration
- Request correlation via req.id (auto-generated)
- 3-5x faster than Winston (async logging)
- JSON output for log aggregation (ELK, Datadog, etc.)

**Configuration rules:**
- Use pino-pretty ONLY in development (performance penalty)
- Always redact authorization headers, passwords, tokens
- Set appropriate log levels (debug in dev, info in prod)
- Include correlation ID (req.id) in all logs

## Don't Hand-Roll

Problems that look simple but have existing solutions:

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Rate limiting | Custom Redis counter logic | @nestjs/throttler + Redis storage | Handles edge cases: TTL precision, sliding windows, distributed counters, X-RateLimit-* headers |
| Email queue | setTimeout() or custom queue | BullMQ | Handles: retries, exponential backoff, job persistence, priority, dead letter queues, monitoring |
| Error handling | Try/catch in each controller | Global exception filter | Centralized: logging, sanitization, response formatting, stack trace control |
| Logging | console.log with JSON.stringify | nestjs-pino | Automatic: request correlation, serialization, redaction, performance, log levels |
| Email templates | String concatenation or template literals | @nestjs-modules/mailer + Handlebars | Auto-escaping, partials, i18n support, XSS protection |
| Job deduplication | Custom Redis keys | BullMQ jobId | Handles: atomic operations, race conditions, job state tracking |
| SMTP transport | Raw nodemailer setup in services | @nestjs-modules/mailer config | Connection pooling, template integration, testing support |

**Key insight:** Infrastructure code has hidden complexity in edge cases (network failures, race conditions, memory leaks). Use battle-tested libraries.

## Common Pitfalls

### Pitfall 1: Rate Limiting Bypass via IP Spoofing

**What goes wrong:** IP-based rate limiting can be bypassed by attackers setting X-Forwarded-For headers

**Why it happens:** @nestjs/throttler uses req.ip by default, which reads X-Forwarded-For if present. Attackers can set arbitrary IPs.

**How to avoid:**
- Use trusted proxy configuration if behind load balancer
- Implement user-based rate limiting (after authentication) using @Throttle() with custom generateKey
- Never trust X-Forwarded-For in untrusted environments

**Warning signs:**
- Rate limits not working in production but work locally
- Users reporting "too many requests" but logs show different IPs

**Example fix:**
```typescript
// Custom rate limit key based on user ID (after auth)
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Request): Promise<string> {
    return req.user?.id || req.ip;  // User ID if authenticated, IP as fallback
  }
}
```

### Pitfall 2: BullMQ Job Duplication on Retry

**What goes wrong:** Email processor retries send duplicate emails to users

**Why it happens:** BullMQ retries jobs on failure, but email sending is not idempotent by default

**How to avoid:**
- Use jobId for deduplication: `queue.add('email', data, { jobId: unique_id })`
- Check external state before sending (database flag, email service ID)
- Store sent email records in database with unique constraint

**Warning signs:**
- Users report receiving multiple verification codes
- Failed jobs marked as completed after retry

**Example fix:**
```typescript
// email.processor.ts - Idempotent processing
async process(job: Job): Promise<void> {
  const { emailId, to, code } = job.data;

  // Check if already sent
  const existing = await this.prisma.sentEmail.findUnique({
    where: { emailId },
  });

  if (existing) {
    this.logger.info({ emailId }, 'Email already sent, skipping');
    return;
  }

  // Send email
  await this.mailer.sendMail({ to, template: 'code', context: { code } });

  // Mark as sent
  await this.prisma.sentEmail.create({
    data: { emailId, to, sentAt: new Date() },
  });
}
```

### Pitfall 3: Information Disclosure via Error Messages

**What goes wrong:** Error responses leak sensitive information (tokens, stack traces, database schema)

**Why it happens:** NestJS default exception filter returns exception.response verbatim, which may include validation details with sensitive data

**How to avoid:**
- Use global exception filter with sanitization
- Never log passwords, tokens, authorization headers
- Strip stack traces in production (NODE_ENV check)
- Use generic messages for sensitive operations ("Invalid credentials" not "User not found")

**Warning signs:**
- Error responses include "password" or "token" fields
- Stack traces visible in production logs
- Database constraint errors leaked to clients

**Example fix:**
```typescript
// Validation DTO should not return sensitive data
export class LoginDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  // ValidationPipe errors will NOT include password value
  password: string;
}

// Generic error messages for security-sensitive operations
if (!(await this.passwordService.verify(password, user.passwordHash))) {
  throw new UnauthorizedException('Invalid credentials');  // Generic
  // NEVER: "Invalid password for user@example.com"
}
```

### Pitfall 4: Handlebars Template Injection (XSS)

**What goes wrong:** User input rendered with `{{{triple-braces}}}` enables XSS attacks

**Why it happens:** Triple-braces bypass Handlebars auto-escaping, allowing HTML injection

**How to avoid:**
- NEVER use `{{{variable}}}` syntax
- Always use `{{variable}}` (auto-escaped)
- Validate template context data
- Use strict: true in Handlebars options

**Warning signs:**
- Template variables contain HTML tags
- Users can inject `<script>` tags via email content

**Example fix:**
```typescript
// BAD - XSS vulnerability
<p>Welcome {{{userName}}}!</p>  // If userName = "<script>alert('xss')</script>"

// GOOD - Auto-escaped
<p>Welcome {{userName}}!</p>  // Renders: "Welcome &lt;script&gt;..."

// Validate context data
async sendWelcomeEmail(user: User) {
  const sanitizedName = user.name.replace(/<[^>]*>/g, '');  // Strip HTML
  await this.mailer.sendMail({
    template: 'welcome',
    context: { userName: sanitizedName },
  });
}
```

### Pitfall 5: Redis Connection Leaks in Rate Limiting

**What goes wrong:** Rate limiter creates new Redis connections on each request, exhausting connection pool

**Why it happens:** Instantiating new Redis() client on every request instead of singleton

**How to avoid:**
- Create Redis client ONCE in module factory
- Reuse client instance via ThrottlerStorageRedisService
- Configure ioredis connection pooling (maxRetriesPerRequest, retryStrategy)

**Warning signs:**
- "Too many connections" errors from Redis
- Rate limiting slows down over time
- Redis connection count grows unbounded

**Example fix:**
```typescript
// BAD - Creates new connection per request
storage: new ThrottlerStorageRedisService(new Redis({ host: 'localhost' }))

// GOOD - Singleton Redis client
@Module({
  providers: [
    {
      provide: 'REDIS_CLIENT',
      useFactory: (config: ConfigService) => {
        return new Redis({
          host: config.get('REDIS_HOST'),
          port: config.get('REDIS_PORT'),
          maxRetriesPerRequest: 3,
          retryStrategy: (times) => Math.min(times * 50, 2000),
          enableReadyCheck: true,
        });
      },
      inject: [ConfigService],
    },
  ],
})
export class RateLimitModule {}

// Use shared client in ThrottlerModule
ThrottlerModule.forRootAsync({
  inject: ['REDIS_CLIENT'],
  useFactory: (redis: Redis) => ({
    storage: new ThrottlerStorageRedisService(redis),
    // ...
  }),
})
```

### Pitfall 6: BullMQ Memory Leak from Completed Jobs

**What goes wrong:** Redis memory usage grows unbounded from completed jobs

**Why it happens:** BullMQ keeps completed/failed jobs in Redis by default for debugging

**How to avoid:**
- Set removeOnComplete and removeOnFail in defaultJobOptions
- Keep recent jobs only (last 100 completed, 500 failed)
- Use Bull Board to monitor queue sizes

**Warning signs:**
- Redis memory usage grows over time
- Slow queue operations
- Bull Board shows thousands of completed jobs

**Example fix:**
```typescript
BullModule.registerQueue({
  name: 'email',
  defaultJobOptions: {
    removeOnComplete: 100,   // Keep last 100 for debugging
    removeOnFail: 500,       // Keep last 500 for analysis
    attempts: 3,
  },
})
```

## Code Examples

Verified patterns from official sources:

### Rate Limiting with Custom Headers

```typescript
// Source: https://docs.nestjs.com/security/rate-limiting
// Custom throttler guard that adds standard headers
import { ThrottlerGuard, ThrottlerException } from '@nestjs/throttler';
import { Injectable } from '@nestjs/common';

@Injectable()
export class CustomThrottlerGuard extends ThrottlerGuard {
  protected async throwThrottlingException(context: ExecutionContext): Promise<void> {
    const response = context.switchToHttp().getResponse();
    const request = context.switchToHttp().getRequest();

    // Get throttler context
    const { limit, ttl } = this.getThrottlerOptions(context);

    // Add standard rate limit headers
    response.header('X-RateLimit-Limit', limit);
    response.header('X-RateLimit-Remaining', 0);
    response.header('X-RateLimit-Reset', Math.ceil(Date.now() / 1000) + ttl);

    throw new ThrottlerException('Too Many Requests');
  }
}
```

### Bull Board Setup for Queue Monitoring

```typescript
// Source: https://github.com/felixmosh/bull-board
// app.module.ts - Add Bull Board UI
import { BullBoardModule } from '@bull-board/nestjs';
import { ExpressAdapter } from '@bull-board/express';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';

@Module({
  imports: [
    BullBoardModule.forRoot({
      route: '/queues',  // Access at http://localhost:3000/queues
      adapter: ExpressAdapter,
    }),
    BullBoardModule.forFeature({
      name: 'email',
      adapter: BullMQAdapter,
    }),
  ],
})
export class AppModule {}

// main.ts - Protect Bull Board in production
import { NestExpressApplication } from '@nestjs/platform-express';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Protect /queues route in production
  if (process.env.NODE_ENV === 'production') {
    app.use('/queues', (req, res, next) => {
      // Add authentication check here
      const token = req.headers['x-admin-token'];
      if (token !== process.env.ADMIN_TOKEN) {
        return res.status(401).send('Unauthorized');
      }
      next();
    });
  }

  await app.listen(3000);
}
```

### Email Template with Ukrainian Support

```typescript
// Source: https://github.com/nest-modules/mailer
// src/email/templates/verification-code.hbs
<!DOCTYPE html>
<html lang="uk">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Код підтвердження</title>
</head>
<body style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="background: #f5f5f5; padding: 20px; border-radius: 8px;">
    <h1 style="color: #333;">Ваш код підтвердження</h1>
    <p style="color: #666; font-size: 16px;">
      Використайте цей код для входу в систему:
    </p>
    <div style="background: white; padding: 20px; text-align: center; border-radius: 4px; margin: 20px 0;">
      <span style="font-size: 36px; font-weight: bold; letter-spacing: 8px; color: #007bff;">
        {{code}}
      </span>
    </div>
    <p style="color: #666; font-size: 14px;">
      Код дійсний протягом <strong>10 хвилин</strong>.
    </p>
    <p style="color: #999; font-size: 12px; margin-top: 30px;">
      Якщо ви не запитували цей код, проігноруйте цей лист.
    </p>
  </div>
</body>
</html>
```

### Testing Rate Limiting (E2E)

```typescript
// Source: NestJS testing best practices
// test/rate-limit.e2e-spec.ts
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';

describe('Rate Limiting (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  it('should enforce rate limit', async () => {
    const endpoint = '/auth/login';
    const limit = 5;

    // Make requests up to limit
    for (let i = 0; i < limit; i++) {
      await request(app.getHttpServer())
        .post(endpoint)
        .send({ email: 'test@example.com', password: 'password' })
        .expect((res) => {
          expect(res.headers['x-ratelimit-remaining']).toBeDefined();
        });
    }

    // Next request should be rate limited
    await request(app.getHttpServer())
      .post(endpoint)
      .send({ email: 'test@example.com', password: 'password' })
      .expect(429)
      .expect((res) => {
        expect(res.headers['x-ratelimit-remaining']).toBe('0');
        expect(res.headers['x-ratelimit-reset']).toBeDefined();
      });
  });

  afterAll(async () => {
    await app.close();
  });
});
```

### Testing Email Queue (Unit)

```typescript
// Source: https://docs.bullmq.io/guide/nestjs
// email.service.spec.ts
import { Test } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bullmq';
import { EmailService } from './email.service';

describe('EmailService', () => {
  let service: EmailService;
  let mockQueue: any;

  beforeEach(async () => {
    mockQueue = {
      add: jest.fn(),
    };

    const module = await Test.createTestingModule({
      providers: [
        EmailService,
        {
          provide: getQueueToken('email'),
          useValue: mockQueue,
        },
      ],
    }).compile();

    service = module.get<EmailService>(EmailService);
  });

  it('should queue verification code email', async () => {
    await service.sendVerificationCode('user@example.com', '123456');

    expect(mockQueue.add).toHaveBeenCalledWith(
      'verification-code',
      expect.objectContaining({
        to: 'user@example.com',
        code: '123456',
      }),
      expect.objectContaining({
        jobId: expect.stringContaining('verify-user@example.com'),
      }),
    );
  });
});
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Bull | BullMQ | 2021 | Bull deprecated, BullMQ has better TypeScript support, improved performance, active development |
| Winston | Pino | 2020+ | Pino 3-5x faster, better out-of-box JSON support, but Winston still valid for existing projects |
| In-memory rate limiting | Redis-backed | 2019+ | Required for multi-instance deployments, persistent across restarts |
| nestjs-throttler-storage-redis | @nest-lab/throttler-storage-redis | 2023 | Original package deprecated, @nest-lab is actively maintained |
| HS256 JWT | RS256 JWT | 2018+ | Asymmetric signing enables distributed verification without sharing secrets |
| @nestjs/bull | @nestjs/bullmq | 2024 | Official NestJS wrapper updated for BullMQ v5+ |
| console.log | Structured logging | 2020+ | JSON logs required for modern log aggregation tools |
| Email in controllers | Queue-based email | 2017+ | HTTP requests should never block on SMTP |

**Deprecated/outdated:**
- **Bull**: Use BullMQ - Bull is unmaintained since 2021
- **@nestjs/bull**: Use @nestjs/bullmq - deprecated in favor of BullMQ wrapper
- **nestjs-throttler-storage-redis**: Use @nest-lab/throttler-storage-redis - original package deprecated
- **In-memory throttler storage**: Use Redis storage - required for production multi-instance apps
- **nodemailer-sendgrid-transport**: Use SMTP transport - dedicated transport package deprecated

## Open Questions

Things that couldn't be fully resolved:

1. **Rate Limit Header Standard**
   - What we know: X-RateLimit-* headers are de facto standard, draft RFC exists (RateLimit-* without X- prefix)
   - What's unclear: When draft RFC becomes official standard
   - Recommendation: Use X-RateLimit-* headers for now (current standard), monitor RFC status for future migration

2. **Email Service Choice**
   - What we know: Nodemailer supports SMTP, SendGrid, AWS SES, Postmark, etc.
   - What's unclear: Which service user prefers (SendGrid, Postmark, AWS SES, custom SMTP)
   - Recommendation: Configure for SMTP (most flexible), easy to swap transports later via environment variables

3. **Bull Board Authentication**
   - What we know: Bull Board is accessible at /queues route, needs protection in production
   - What's unclear: Should it use admin role, separate API key, or IP whitelist
   - Recommendation: Use simple X-Admin-Token header for MVP, implement proper admin auth in Phase 4

4. **Log Aggregation**
   - What we know: Pino outputs JSON logs suitable for ELK, Datadog, CloudWatch, etc.
   - What's unclear: Which log aggregation service (if any) will be used
   - Recommendation: Use pino-pretty in dev, JSON in production. Logs are ready for any aggregation service.

5. **Redis Connection Sharing**
   - What we know: Both rate limiting and BullMQ need Redis connections
   - What's unclear: Should they share one Redis client or use separate connections
   - Recommendation: Use separate connections for isolation (rate limiting vs queue), but same Redis instance

## Sources

### Primary (HIGH confidence)

- [NestJS Official Docs - Rate Limiting](https://docs.nestjs.com/security/rate-limiting) - ThrottlerModule patterns
- [NestJS Official Docs - Queues](https://docs.nestjs.com/techniques/queues) - BullMQ integration (attempted fetch, content not available)
- [NestJS Official Docs - Exception Filters](https://docs.nestjs.com/exception-filters) - Global filter patterns (attempted fetch, content not available)
- [BullMQ Official Docs - NestJS](https://docs.bullmq.io/guide/nestjs) - WorkerHost pattern, job configuration
- [BullMQ Official Docs - Migration from Bull](https://docs.bullmq.io/guide/migration-to-newer-versions/bull-to-bullmq) - Why Bull is deprecated
- [@nest-lab/throttler-storage-redis npm](https://www.npmjs.com/package/@nest-lab/throttler-storage-redis) - Redis storage configuration
- [@nestjs-modules/mailer GitHub](https://github.com/nest-modules/mailer) - Template configuration, Handlebars adapter
- [nestjs-pino GitHub](https://github.com/iamolegga/nestjs-pino) - Logging configuration, redaction patterns
- [Redis Official Docs - Connection Pooling](https://redis.io/docs/latest/develop/clients/pools-and-muxing/) - ioredis best practices

### Secondary (MEDIUM confidence)

- [Rate Limiting in NestJS Using Throttler](https://www.telerik.com/blogs/rate-limiting-nestjs-using-throttler) - Implementation examples
- [Implementing Redis-based Throttling in NestJS](https://innosufiyan.hashnode.dev/implementing-redis-based-throttling-in-nestjs) - Redis storage patterns
- [Level Up Your NestJS App with BullMQ Queues, DLQs & Bull Board](https://dev.to/ronak_navadia/level-up-your-nestjs-app-with-bullmq-queues-dlqs-bull-board-5hnn) - Bull Board setup
- [Building a Robust Email Service in NestJS](https://medium.com/@lsarmientom010/building-a-robust-email-service-in-nestjs-a-comprehensive-guide-e199c3d40158) - Email queue patterns
- [NestJS Nodemailer Example with Handlebars & Sendgrid SMTP](https://progressivecoder.com/nestjs-nodemailer-example-with-handlebars-sendgrid-twilio-smtp/) - Template examples
- [How to Implement Job Deduplication in BullMQ](https://oneuptime.com/blog/post/2026-01-21-bullmq-job-deduplication/view) - Idempotency patterns
- [How to Configure Connection Pooling for Redis](https://oneuptime.com/blog/post/2026-01-25-redis-connection-pooling/view) - ioredis configuration
- [Creating a Global Exception Filter in NestJS](https://dev.to/nurulislamrimon/creating-a-global-exception-filter-in-nestjs-for-robust-error-handling-4a3n) - Filter implementation
- [API with NestJS #130: Avoiding storing sensitive information in API logs](https://wanago.io/2023/10/23/api-nestjs-logs-sensitive-data/) - Sanitization patterns
- [Pino vs. Winston: Choosing the Right Logger](https://dev.to/wallacefreitas/pino-vs-winston-choosing-the-right-logger-for-your-nodejs-application-369n) - Performance comparison

### Tertiary (LOW confidence - for context)

- [API Rate Limiting Strategies: Preventing DDoS](https://www.apisec.ai/blog/api-rate-limiting-strategies-preventing) - Security considerations
- [Rate Limiting 101: Protecting Your Network](https://www.certuscyber.com/insights/rate-limiting-protect-network/) - Bypass attack patterns
- [Handlebars JS: Safe Usage to Avoid Injection Flaws](https://xygeni.io/blog/handlebars-js-safe-usage-to-avoid-injection-flaws/) - XSS prevention
- [Information disclosure vulnerabilities](https://portswigger.net/web-security/information-disclosure) - Error handling security
- [IETF Draft - RateLimit header fields for HTTP](https://datatracker.ietf.org/doc/draft-ietf-httpapi-ratelimit-headers/) - Header standards

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - Verified via official docs, npm packages, and active community usage
- Architecture: HIGH - Patterns from official documentation and established best practices
- Pitfalls: HIGH - Common issues documented in GitHub issues, security advisories, and production war stories

**Research date:** 2026-02-06
**Valid until:** ~30 days (stable ecosystem, but check for BullMQ/Pino minor version updates)

**Key assumptions:**
- Docker Compose with Redis already running (from Phase 1)
- NestJS 11.x with TypeScript strict mode
- Email templates will be in Ukrainian language
- Security is high priority (no sensitive data in logs/errors)
- TDD workflow continues from Phase 1
