# SAM Auth Backend

Authentication backend for SAM — a mobile application for shoulder rehabilitation.

## Tech Stack

- **Framework**: NestJS 10.x
- **Language**: TypeScript 5.x
- **Database**: PostgreSQL 17.x (with Prisma ORM 7.x)
- **Cache**: Redis 7.x
- **Authentication**: JWT (RS256 signing)
- **Email Queue**: BullMQ
- **Logging**: Pino
- **Documentation**: Swagger/OpenAPI
- **Validation**: class-validator, class-transformer

## Prerequisites

- Node.js 20.x or higher
- Docker and Docker Compose (for PostgreSQL and Redis)
- npm or yarn

## Installation

1. **Clone the repository**
```bash
git clone <repository-url>
cd sam
```

2. **Install dependencies**
```bash
npm install
```

3. **Setup environment variables**
```bash
cp .env.example .env
```

Edit `.env` and configure:
- Database connection (`DATABASE_URL`)
- Redis connection (`REDIS_HOST`, `REDIS_PORT`)
- JWT keys (`JWT_PRIVATE_KEY`, `JWT_PUBLIC_KEY`)
- SMTP settings for email delivery
- Application port (default: 3000)

4. **Start infrastructure**
```bash
docker compose up -d
```

This starts PostgreSQL and Redis containers.

5. **Run database migrations**
```bash
npx prisma migrate dev
```

6. **Seed the database (optional)**
```bash
npm run seed
```

## Running the Application

```bash
# Development mode with hot reload
npm run start:dev

# Production mode
npm run start:prod

# Debug mode
npm run start:debug
```

The API will be available at `http://localhost:3000`

## API Documentation

### Swagger UI

Interactive API documentation is available at:

```
http://localhost:{{port}}/api/docs
```

The Swagger UI provides:
- Complete endpoint documentation with descriptions
- Request/response schemas with examples
- All possible HTTP status codes (200, 201, 400, 401, 403, 409, 429, 500)
- Security notes for anti-enumeration endpoints
- Rate limiting information for each endpoint
- Cross-references between related endpoints

**Note**: Swagger UI is configured in read-only mode — "Try it out" functionality is disabled.

## Environment Variables

Create a `.env` file based on `.env.example`:

```env
# Application
NODE_ENV=development
PORT=3000

# Database
DATABASE_URL="postgresql://user:password@localhost:5432/sam_auth?schema=public"

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379

# JWT (RS256 keys in base64)
JWT_PRIVATE_KEY=<your-private-key-base64>
JWT_PUBLIC_KEY=<your-public-key-base64>

# SMTP (Email delivery)
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=your-email@example.com
SMTP_PASSWORD=your-smtp-password
SMTP_FROM=SAM Rehabilitation <noreply@example.com>
```

**Generate RSA keys for JWT:**
```bash
# Generate private key
openssl genrsa -out private.pem 2048

# Extract public key
openssl rsa -in private.pem -outform PEM -pubout -out public.pem

# Encode to base64
cat private.pem | base64
cat public.pem | base64
```

## Development

### Database Management

```bash
# Create a new migration
npx prisma migrate dev --name migration_name

# Apply migrations
npx prisma migrate deploy

# Reset database (dev only)
npx prisma migrate reset

# Open Prisma Studio
npx prisma studio
```

### Code Quality

```bash
# Linting
npm run lint

# Format code
npm run format

# Type checking
npm run build
```

### Testing

```bash
# Unit tests
npm run test

# E2E tests
npm run test:e2e

# Test coverage
npm run test:cov

# Watch mode
npm run test:watch
```

## Project Structure

```
src/
├── auth/               # Authentication module
│   ├── dto/           # Data transfer objects
│   ├── auth.controller.ts
│   ├── auth.service.ts
│   └── auth.module.ts
├── common/            # Shared utilities
│   ├── decorators/   # Custom decorators (@MinAge)
│   ├── exceptions/   # Custom exception classes
│   ├── filters/      # Exception filters
│   ├── guards/       # Auth guards
│   └── validators/   # Custom validators
├── config/            # Configuration files
├── jwt/              # JWT service
├── password/         # Password hashing service
├── email/            # Email service with templates
├── prisma/           # Prisma client module
├── main.ts           # Application entry point
└── app.module.ts     # Root module

prisma/
├── schema.prisma     # Database schema
├── migrations/       # Database migrations
└── seed.ts          # Seed data

.planning/            # Project planning documents
├── ROADMAP.md       # Development roadmap
├── REQUIREMENTS.md  # Requirements specification
└── phases/          # Phase-by-phase documentation
```

## Security Considerations

### Implemented Protections

✅ **Anti-Enumeration**
- Login, registration, and password reset endpoints return identical responses for existing/non-existing users
- Prevents account discovery attacks

✅ **Timing-Safe Operations**
- All password comparisons use bcrypt's timing-safe comparison
- Dummy operations for non-existent users maintain consistent response times

✅ **Rate Limiting**
- Redis-backed distributed rate limiting
- Per-IP and per-endpoint limits
- Automatic cleanup with TTL

✅ **Token Security**
- RS256 asymmetric signing (public key verification)
- Refresh token rotation on every use
- Token reuse detection with family revocation
- Secure token storage with soft-delete audit trail

✅ **Brute-Force Protection**
- Sliding window login attempt tracking
- Account lockout after 5 failed attempts
- 15-minute lockout period

✅ **Data Protection**
- Passwords hashed with bcrypt (cost 12)
- Sensitive data redacted from logs
- No PII in error messages

## API Response Format

### Success Response
```json
{
  "accessToken": "eyJhbGciOiJSUzI1NiIs...",
  "refreshToken": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "firstName": "John",
    "lastName": "Doe"
  }
}
```

### Error Response
```json
{
  "statusCode": 400,
  "message": "Invalid credentials",
  "timestamp": "2026-02-09T12:00:00.000Z",
  "path": "/auth/login"
}
```

### Validation Error
```json
{
  "statusCode": 400,
  "message": [
    "Email must be a valid email address",
    "Password must contain lowercase, uppercase, number, and special character"
  ],
  "timestamp": "2026-02-09T12:00:00.000Z",
  "path": "/auth/register"
}
```

## Complete Authentication Flow

### 1. User Registration
```bash
POST /auth/register
{
  "email": "user@example.com",
  "phone": "+380501234567",
  "password": "StrongP@ss1",
  "birthDate": "1990-01-15"
}
# → Sends 6-digit code to email
```

### 2. Email Verification
```bash
POST /auth/verify
{
  "email": "user@example.com",
  "code": "123456"
}
# → Returns access + refresh tokens
```

### 3. Login
```bash
POST /auth/login
{
  "email": "user@example.com",
  "password": "StrongP@ss1",
  "rememberMe": false
}
# → Returns tokens + user info
```

### 4. Token Refresh
```bash
POST /auth/refresh
{
  "refreshToken": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
# → Returns new token pair
```

### 5. Logout
```bash
POST /auth/logout
{
  "refreshToken": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
# → Revokes refresh token
```

### Password Reset Flow

```bash
# 1. Request reset code
POST /auth/forgot-password
{ "email": "user@example.com" }

# 2. Verify code
POST /auth/verify-reset-code
{ "email": "user@example.com", "code": "654321" }
# → Returns resetToken

# 3. Set new password
POST /auth/reset-password
{ "resetToken": "uuid", "newPassword": "NewStr0ng!Pass" }
# → Returns new tokens, all old sessions invalidated
```

## Deployment

### Docker Deployment

```bash
# Build image
docker build -t sam-auth .

# Run container
docker run -p 3000:3000 --env-file .env sam-auth
```

### Production Checklist

- [ ] Set `NODE_ENV=production`
- [ ] Use strong RSA keys (2048-bit minimum)
- [ ] Configure secure SMTP provider
- [ ] Enable HTTPS/TLS
- [ ] Set up log aggregation
- [ ] Configure database connection pooling
- [ ] Set up Redis persistence
- [ ] Enable CORS for frontend domain
- [ ] Configure rate limiting per business requirements
- [ ] Set up monitoring and alerting
- [ ] Regular security audits
- [ ] Database backups

## License

[MIT licensed](LICENSE)

## Support

For questions and support:
- Create an issue in the repository
- Contact the development team

---

**Built with NestJS** | **Powered by TypeScript** | **Documented with Swagger**
