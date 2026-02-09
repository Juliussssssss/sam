import { Controller, Post, Body, HttpCode, HttpStatus } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiTags, ApiOperation, ApiResponse, ApiBody } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { VerifyCodeDto } from './dto/verify-code.dto';
import { ResendVerificationDto } from './dto/resend-verification.dto';
import { LoginDto } from './dto/login.dto';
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

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } }) // 5 per minute per IP
  async login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } }) // 10 per minute per IP
  async refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refreshTokens(dto);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(@Body() dto: RefreshTokenDto) {
    return this.authService.logout(dto.refreshToken);
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 3, ttl: 3600000 } }) // 3 per hour per IP (RESET-03)
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.requestPasswordReset(dto);
  }

  @Post('verify-reset-code')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } }) // 5 per minute per IP
  async verifyResetCode(@Body() dto: VerifyResetCodeDto) {
    return this.authService.verifyResetCode(dto);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } }) // 5 per minute per IP
  async resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }
}
