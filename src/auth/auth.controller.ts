import { Controller, Post, Body, HttpCode, HttpStatus } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiTags, ApiOperation, ApiResponse, ApiBody } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { VerifyCodeDto } from './dto/verify-code.dto';
import { ResendVerificationDto } from './dto/resend-verification.dto';
import { LoginDto } from './dto/login.dto';
import { LoginResponseDto } from './dto/login-response.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { VerifyResetCodeDto } from './dto/verify-reset-code.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @ApiTags('Registration')
  @ApiOperation({
    summary: 'Register new user',
    description: 'Registers a new user account. Sends a 6-digit verification code by email. Does not return authentication tokens — call POST /auth/verify with the code to complete registration and receive tokens. Rate limited: 3/hour per IP.'
  })
  @ApiBody({ type: RegisterDto })
  @ApiResponse({
    status: 201,
    description: 'Registration successful. Verification code sent to email.',
    schema: {
      type: 'object',
      properties: {
        message: { type: 'string', example: 'Registration successful. Please check your email for the verification code.' }
      }
    }
  })
  @ApiResponse({
    status: 400,
    description: 'Validation error (invalid email, weak password, underage, invalid phone format)',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 400 },
        message: {
          type: 'array',
          items: { type: 'string' },
          example: ['Password must contain lowercase, uppercase, number, and special character', 'You must be at least 18 years old to register']
        },
        timestamp: { type: 'string', example: '2026-02-09T12:00:00.000Z' },
        path: { type: 'string', example: '/auth/register' }
      }
    }
  })
  @ApiResponse({
    status: 409,
    description: 'Account with this email or phone already exists. Generic message prevents enumeration.',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 409 },
        message: { type: 'string', example: 'An account with this information already exists' },
        timestamp: { type: 'string' },
        path: { type: 'string' }
      }
    }
  })
  @ApiResponse({ status: 429, description: 'Rate limit exceeded (3/hour per IP)' })
  @ApiResponse({ status: 500, description: 'Internal server error' })
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 3, ttl: 3600000 } }) // 3 requests per hour
  async register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @ApiTags('Registration')
  @ApiOperation({
    summary: 'Verify email address',
    description: 'Verifies email with 6-digit code. Returns JWT tokens on success for immediate session start. Code expires after 15 minutes. After 5 consecutive wrong codes, verification is locked — call POST /auth/resend-verification for a new code. Rate limited: 5/min per IP.'
  })
  @ApiBody({ type: VerifyCodeDto })
  @ApiResponse({
    status: 200,
    description: 'Email verified. Returns access and refresh tokens.',
    schema: {
      type: 'object',
      properties: {
        accessToken: { type: 'string', example: 'eyJhbGciOiJSUzI1NiIs...' },
        refreshToken: { type: 'string', example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' }
      }
    }
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid code, expired code, already verified, or too many attempts',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 400 },
        message: { type: 'string', example: 'Invalid verification code' },
        timestamp: { type: 'string' },
        path: { type: 'string' }
      }
    }
  })
  @ApiResponse({ status: 429, description: 'Rate limit exceeded (5/min per IP)' })
  @ApiResponse({ status: 500, description: 'Internal server error' })
  @Post('verify')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } }) // 5 per minute per IP
  async verify(@Body() dto: VerifyCodeDto) {
    return this.authService.verifyEmail(dto);
  }

  @ApiTags('Registration')
  @ApiOperation({
    summary: 'Resend verification code',
    description: 'Sends a new 6-digit verification code and resets the attempt counter. Returns the same message whether email exists or not to prevent enumeration. Invalidates any previously sent code. Rate limited: 3/hour per IP.'
  })
  @ApiBody({ type: ResendVerificationDto })
  @ApiResponse({
    status: 200,
    description: 'Same response whether email exists or not (anti-enumeration).',
    schema: {
      type: 'object',
      properties: {
        message: { type: 'string', example: 'If the email is registered, a new verification code has been sent.' }
      }
    }
  })
  @ApiResponse({ status: 400, description: 'Email already verified' })
  @ApiResponse({ status: 429, description: 'Rate limit exceeded (3/hour per IP)' })
  @ApiResponse({ status: 500, description: 'Internal server error' })
  @Post('resend-verification')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 3, ttl: 3600000 } }) // 3 per hour per IP
  async resendVerification(@Body() dto: ResendVerificationDto) {
    return this.authService.resendVerificationCode(dto);
  }

  @ApiTags('Session')
  @ApiOperation({
    summary: 'Login',
    description: 'Authenticates user with email and password. Returns JWT tokens and user info. Uses timing-safe comparison — returns the same "Invalid credentials" error for wrong password, non-existent email, or unverified account to prevent enumeration. After 5 failed attempts within 15 minutes, account is temporarily locked. Set rememberMe: true to extend refresh token from 7 days to 30 days. Rate limited: 5/min per IP.'
  })
  @ApiBody({ type: LoginDto })
  @ApiResponse({ status: 200, description: 'Login successful. Returns tokens and user info.', type: LoginResponseDto })
  @ApiResponse({
    status: 401,
    description: 'Invalid credentials (wrong password, non-existent email, or unverified account — same message for all)',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 401 },
        message: { type: 'string', example: 'Invalid credentials' },
        timestamp: { type: 'string' },
        path: { type: 'string' }
      }
    }
  })
  @ApiResponse({
    status: 403,
    description: 'Account temporarily locked after 5 failed attempts',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 403 },
        message: { type: 'string', example: 'Account temporarily locked. Please try again later.' },
        timestamp: { type: 'string' },
        path: { type: 'string' }
      }
    }
  })
  @ApiResponse({ status: 429, description: 'Rate limit exceeded (5/min per IP)' })
  @ApiResponse({ status: 500, description: 'Internal server error' })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } }) // 5 per minute per IP
  async login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @ApiTags('Session')
  @ApiOperation({
    summary: 'Refresh tokens',
    description: 'Exchanges a valid refresh token for a new access/refresh token pair. The old refresh token is immediately invalidated (rotation). Reusing an already-rotated token triggers revocation of all tokens in that family (reuse detection). Rate limited: 10/min per IP.'
  })
  @ApiBody({ type: RefreshTokenDto })
  @ApiResponse({
    status: 200,
    description: 'New token pair issued. Old refresh token invalidated.',
    schema: {
      type: 'object',
      properties: {
        accessToken: { type: 'string', example: 'eyJhbGciOiJSUzI1NiIs...' },
        refreshToken: { type: 'string', example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' }
      }
    }
  })
  @ApiResponse({
    status: 401,
    description: 'Invalid, expired, or reused refresh token',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 401 },
        message: { type: 'string', example: 'Token has been revoked' },
        timestamp: { type: 'string' },
        path: { type: 'string' }
      }
    }
  })
  @ApiResponse({ status: 429, description: 'Rate limit exceeded (10/min per IP)' })
  @ApiResponse({ status: 500, description: 'Internal server error' })
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } }) // 10 per minute per IP
  async refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refreshTokens(dto);
  }

  @ApiTags('Session')
  @ApiOperation({
    summary: 'Logout',
    description: 'Revokes the refresh token, ending the session. Always returns success regardless of token validity to prevent enumeration. After logout, the refresh token cannot be used for token renewal.'
  })
  @ApiBody({ type: RefreshTokenDto })
  @ApiResponse({
    status: 200,
    description: 'Logged out successfully (always returns success).',
    schema: {
      type: 'object',
      properties: {
        message: { type: 'string', example: 'Logged out successfully' }
      }
    }
  })
  @ApiResponse({ status: 500, description: 'Internal server error' })
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(@Body() dto: RefreshTokenDto) {
    return this.authService.logout(dto.refreshToken);
  }

  @ApiTags('Password Reset')
  @ApiOperation({
    summary: 'Request password reset',
    description: 'Sends a 6-digit reset code to the provided email. Returns the same message whether email exists or not to prevent enumeration. Uses timing-safe dummy operation for non-existent emails to prevent timing attacks. After receiving the code, call POST /auth/verify-reset-code. Rate limited: 3/hour per IP.'
  })
  @ApiBody({ type: ForgotPasswordDto })
  @ApiResponse({
    status: 200,
    description: 'Same response whether email exists or not (anti-enumeration).',
    schema: {
      type: 'object',
      properties: {
        message: { type: 'string', example: 'If the email is registered, a reset code has been sent.' }
      }
    }
  })
  @ApiResponse({ status: 429, description: 'Rate limit exceeded (3/hour per IP)' })
  @ApiResponse({ status: 500, description: 'Internal server error' })
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 3, ttl: 3600000 } }) // 3 per hour per IP (RESET-03)
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.requestPasswordReset(dto);
  }

  @ApiTags('Password Reset')
  @ApiOperation({
    summary: 'Verify reset code',
    description: 'Verifies the 6-digit reset code and returns a one-time reset token (UUID, valid 1 hour). The reset code is consumed after successful verification. Use the returned resetToken with POST /auth/reset-password to set a new password. Rate limited: 5/min per IP.'
  })
  @ApiBody({ type: VerifyResetCodeDto })
  @ApiResponse({
    status: 200,
    description: 'Code verified. Returns one-time reset token (valid 1 hour).',
    schema: {
      type: 'object',
      properties: {
        resetToken: { type: 'string', example: 'f47ac10b-58cc-4372-a567-0e02b2c3d479' }
      }
    }
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid or expired reset code (same message for all failure modes to prevent enumeration)',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 400 },
        message: { type: 'string', example: 'Invalid or expired reset code' },
        timestamp: { type: 'string' },
        path: { type: 'string' }
      }
    }
  })
  @ApiResponse({ status: 429, description: 'Rate limit exceeded (5/min per IP)' })
  @ApiResponse({ status: 500, description: 'Internal server error' })
  @Post('verify-reset-code')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } }) // 5 per minute per IP
  async verifyResetCode(@Body() dto: VerifyResetCodeDto) {
    return this.authService.verifyResetCode(dto);
  }

  @ApiTags('Password Reset')
  @ApiOperation({
    summary: 'Set new password',
    description: 'Sets a new password using the one-time reset token from POST /auth/verify-reset-code. On success: all existing sessions are invalidated, any account lock is cleared, and fresh tokens are returned for automatic login. The reset token is consumed (single use). A confirmation email is sent. Rate limited: 5/min per IP.'
  })
  @ApiBody({ type: ResetPasswordDto })
  @ApiResponse({
    status: 200,
    description: 'Password changed. All sessions invalidated. Returns new tokens for auto-login.',
    schema: {
      type: 'object',
      properties: {
        accessToken: { type: 'string', example: 'eyJhbGciOiJSUzI1NiIs...' },
        refreshToken: { type: 'string', example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' }
      }
    }
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid, expired, or already used reset token',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 400 },
        message: { type: 'string', example: 'Invalid or expired reset token' },
        timestamp: { type: 'string' },
        path: { type: 'string' }
      }
    }
  })
  @ApiResponse({ status: 429, description: 'Rate limit exceeded (5/min per IP)' })
  @ApiResponse({ status: 500, description: 'Internal server error' })
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } }) // 5 per minute per IP
  async resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }
}
