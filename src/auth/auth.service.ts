import { Injectable, ConflictException } from '@nestjs/common';
import { randomInt } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PasswordService } from '../password/password.service';
import { EmailService } from '../email/email.service';
import { PinoLogger } from 'nestjs-pino';
import { RegisterDto } from './dto/register.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly password: PasswordService,
    private readonly email: EmailService,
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
}
