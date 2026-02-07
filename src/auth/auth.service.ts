import { Injectable, ConflictException, BadRequestException } from '@nestjs/common';
import { randomInt } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PasswordService } from '../password/password.service';
import { EmailService } from '../email/email.service';
import { JwtAuthService } from '../jwt/jwt.service';
import { PinoLogger } from 'nestjs-pino';
import { RegisterDto } from './dto/register.dto';
import { VerifyCodeDto } from './dto/verify-code.dto';
import { ResendVerificationDto } from './dto/resend-verification.dto';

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
}
