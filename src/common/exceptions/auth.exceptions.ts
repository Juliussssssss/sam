import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Thrown when login credentials are invalid.
 * Generic message prevents email enumeration attacks.
 */
export class InvalidCredentialsException extends HttpException {
  constructor(message: string = 'Invalid credentials') {
    super(message, HttpStatus.UNAUTHORIZED);
  }
}

/**
 * Thrown when account is temporarily locked due to failed login attempts.
 * No timing or count info to prevent timing attacks.
 */
export class AccountLockedException extends HttpException {
  constructor(
    message: string = 'Account temporarily locked. Please try again later.',
  ) {
    super(message, HttpStatus.FORBIDDEN);
  }
}

/**
 * Thrown when user attempts to login with unverified email.
 */
export class EmailNotVerifiedException extends HttpException {
  constructor(message: string = 'Email not verified') {
    super(message, HttpStatus.FORBIDDEN);
  }
}

/**
 * Thrown when JWT access token or refresh token has expired.
 */
export class TokenExpiredException extends HttpException {
  constructor(message: string = 'Token has expired') {
    super(message, HttpStatus.UNAUTHORIZED);
  }
}

/**
 * Thrown when refresh token reuse is detected (token family has been revoked).
 */
export class TokenReusedException extends HttpException {
  constructor(message: string = 'Token has been revoked') {
    super(message, HttpStatus.UNAUTHORIZED);
  }
}

/**
 * Thrown when a password reset token is invalid, expired, or already used.
 */
export class InvalidResetTokenException extends HttpException {
  constructor(message: string = 'Invalid or expired reset token') {
    super(message, HttpStatus.BAD_REQUEST);
  }
}
