import { Injectable, ConflictException, BadRequestException } from '@nestjs/common';
import { randomInt } from 'crypto';
import { Prisma, User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PasswordService } from '../password/password.service';
import { EmailService } from '../email/email.service';
import { JwtAuthService } from '../jwt/jwt.service';
import { PinoLogger } from 'nestjs-pino';
import { RegisterDto } from './dto/register.dto';
import { VerifyCodeDto } from './dto/verify-code.dto';
import { ResendVerificationDto } from './dto/resend-verification.dto';
import { LoginDto } from './dto/login.dto';
import { LoginResponseDto } from './dto/login-response.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { TokenPair } from '../jwt/dto/token-payload.dto';
import {
  InvalidCredentialsException,
  AccountLockedException,
} from '../common/exceptions/auth.exceptions';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly password: PasswordService,
    private readonly email: EmailService,
    private readonly jwt: JwtAuthService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AuthService.name);
  }

  private generateVerificationCode(): string {
    return randomInt(100000, 1000000).toString();
  }

  async register(dto: RegisterDto): Promise<{ message: string }> {
    const passwordHash = await this.password.hash(dto.password);
    const code = this.generateVerificationCode();
    const expiry = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

    try {
      const user = await this.prisma.user.create({
        data: {
          email: dto.email,
          phone: dto.phone,
          passwordHash,
          birthDate: dto.birthDate,
          verificationCode: code,
          verificationCodeExpiry: expiry,
          verificationAttempts: 0,
          isVerified: false,
        },
      });

      await this.email.sendVerificationCode(user.email, code);

      this.logger.info({ userId: user.id }, 'User registered successfully');

      return {
        message:
          'Registration successful. Please check your email for the verification code.',
      };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'An account with this information already exists',
        );
      }
      throw error;
    }
  }

  async verifyEmail(dto: VerifyCodeDto): Promise<{ accessToken: string; refreshToken: string }> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (!user || !user.verificationCode) {
      throw new BadRequestException('Invalid verification request');
    }

    if (user.isVerified) {
      throw new BadRequestException('Email already verified');
    }

    if (!user.verificationCodeExpiry || new Date() > user.verificationCodeExpiry) {
      throw new BadRequestException('Verification code has expired. Request a new code.');
    }

    if (user.verificationAttempts >= 5) {
      throw new BadRequestException('Too many failed attempts. Request a new code.');
    }

    if (user.verificationCode !== dto.code) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { verificationAttempts: { increment: 1 } },
      });
      throw new BadRequestException('Invalid verification code');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        isVerified: true,
        verificationCode: null,
        verificationCodeExpiry: null,
        verificationAttempts: 0,
      },
    });

    const accessToken = this.jwt.generateAccessToken(user.id, user.email);
    const refreshTokenData = await this.jwt.generateRefreshToken(user.id);

    this.logger.info({ userId: user.id }, 'Email verified successfully');

    return { accessToken, refreshToken: refreshTokenData.token };
  }

  async resendVerificationCode(dto: ResendVerificationDto): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (!user) {
      return {
        message: 'If the email is registered, a new verification code has been sent.',
      };
    }

    if (user.isVerified) {
      throw new BadRequestException('Email already verified');
    }

    const code = this.generateVerificationCode();

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        verificationCode: code,
        verificationCodeExpiry: new Date(Date.now() + 15 * 60 * 1000),
        verificationAttempts: 0,
      },
    });

    await this.email.sendVerificationCode(user.email, code);

    this.logger.info({ userId: user.id }, 'Verification code resent');

    return {
      message: 'If the email is registered, a new verification code has been sent.',
    };
  }

  async login(dto: LoginDto): Promise<LoginResponseDto> {
    // Step 1: Find user by email
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    // Step 2: Timing-safe password comparison (ALWAYS run bcrypt, even if user not found)
    // Dummy hash prevents timing attack from revealing whether email exists
    const dummyHash = '$2b$12$LJ3m4ys3Lg2VBe4GPsYWQux1P5MJfVP3kF3G8XHxqW4N.gqKQXGHe';
    const userHash = user?.passwordHash ?? dummyHash;
    const isPasswordValid = await this.password.compare(dto.password, userHash);

    // Step 3: Check user existence (AFTER bcrypt to prevent timing leak)
    if (!user) {
      throw new InvalidCredentialsException();
    }

    // Step 4: Check account lock (before other checks so locked accounts stay locked)
    if (user.isLocked && user.lockExpiry && user.lockExpiry > new Date()) {
      throw new AccountLockedException();
    }

    // Step 5: Clear expired lock if lock period has passed
    if (user.isLocked && (!user.lockExpiry || user.lockExpiry <= new Date())) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { isLocked: false, lockExpiry: null, failedLoginAttempts: 0 },
      });
    }

    // Step 6: Check verification status (generic error -- same as wrong password)
    if (!user.isVerified) {
      throw new InvalidCredentialsException();
    }

    // Step 7: Handle wrong password
    if (!isPasswordValid) {
      await this.handleFailedLogin(user);
      // handleFailedLogin may throw AccountLockedException if threshold reached
      throw new InvalidCredentialsException();
    }

    // Step 8: Success -- reset failure tracking and update lastLoginAt
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lastFailedLogin: null,
        isLocked: false,
        lockExpiry: null,
        lastLoginAt: new Date(),
      },
    });

    // Step 9: Generate tokens (extended TTL if rememberMe)
    const accessToken = this.jwt.generateAccessToken(user.id, user.email);
    const refreshTokenTtl = dto.rememberMe ? '30d' : undefined;
    const refreshTokenData = await this.jwt.generateRefreshToken(user.id, refreshTokenTtl);

    this.logger.info({ userId: user.id }, 'User logged in successfully');

    return {
      accessToken,
      refreshToken: refreshTokenData.token,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
      },
    };
  }

  async refreshTokens(dto: RefreshTokenDto): Promise<TokenPair> {
    return this.jwt.rotateTokens(dto.refreshToken);
  }

  async logout(refreshToken: string): Promise<{ message: string }> {
    try {
      await this.jwt.revokeToken(refreshToken);
      this.logger.info('User logged out');
    } catch {
      // Token may not exist or already be revoked -- that's fine
      this.logger.warn('Logout attempted with invalid or already-revoked token');
    }
    return { message: 'Logged out successfully' };
  }

  private async handleFailedLogin(user: User): Promise<void> {
    const now = new Date();
    const windowStart = new Date(now.getTime() - 15 * 60 * 1000); // 15 minutes ago

    // Sliding window: reset counter if last failure was outside window
    const recentFailures = user.lastFailedLogin && user.lastFailedLogin > windowStart
      ? user.failedLoginAttempts + 1
      : 1;

    const shouldLock = recentFailures >= 5;

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: recentFailures,
        lastFailedLogin: now,
        isLocked: shouldLock,
        lockExpiry: shouldLock ? new Date(now.getTime() + 15 * 60 * 1000) : null,
      },
    });

    if (shouldLock) {
      this.logger.warn({ userId: user.id }, 'Account locked due to failed login attempts');
      throw new AccountLockedException();
    }
  }
}
