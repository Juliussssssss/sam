import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { TokenPair, RefreshTokenData, AccessTokenPayload } from './dto/token-payload.dto';
import { randomUUID } from 'crypto';

@Injectable()
export class JwtAuthService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  generateAccessToken(userId: string, email: string): string {
    return this.jwtService.sign(
      { sub: userId, email },
      {
        privateKey: this.configService.get<string>('JWT_PRIVATE_KEY'),
        algorithm: 'RS256',
        expiresIn: this.configService.get<string>('JWT_ACCESS_EXPIRES', '15m') as any,
      },
    );
  }

  validateAccessToken(token: string): AccessTokenPayload {
    try {
      return this.jwtService.verify(token, {
        publicKey: this.configService.get<string>('JWT_PUBLIC_KEY'),
        algorithms: ['RS256'],
      });
    } catch (error) {
      throw new UnauthorizedException('Invalid or expired token');
    }
  }

  async generateRefreshToken(userId: string): Promise<RefreshTokenData> {
    const token = randomUUID();
    const familyId = randomUUID();
    const expiresAt = this.calculateRefreshExpiry();

    await this.prisma.refreshToken.create({
      data: {
        token,
        userId,
        familyId,
        expiresAt,
      },
    });

    return { token, familyId };
  }

  async rotateTokens(refreshToken: string): Promise<TokenPair> {
    const storedToken = await this.prisma.refreshToken.findUnique({
      where: { token: refreshToken },
      include: { user: true },
    });

    if (!storedToken) {
      // Token not found - check for reuse attack
      // Look for any token with same family to detect reuse
      const familyRecord = await this.prisma.refreshToken.findFirst({
        where: {},
      });

      if (familyRecord) {
        await this.prisma.refreshToken.deleteMany({
          where: { familyId: familyRecord.familyId },
        });
        throw new UnauthorizedException('Token reuse detected');
      }

      throw new UnauthorizedException('Invalid refresh token');
    }

    if (storedToken.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token expired');
    }

    await this.prisma.refreshToken.delete({
      where: { token: refreshToken },
    });

    const newRefreshToken = randomUUID();
    const expiresAt = this.calculateRefreshExpiry();

    await this.prisma.refreshToken.create({
      data: {
        token: newRefreshToken,
        userId: storedToken.userId,
        familyId: storedToken.familyId,
        expiresAt,
      },
    });

    const accessToken = this.generateAccessToken(
      storedToken.userId,
      storedToken.user.email,
    );

    return {
      accessToken,
      refreshToken: newRefreshToken,
    };
  }

  async revokeToken(refreshToken: string): Promise<void> {
    await this.prisma.refreshToken.delete({
      where: { token: refreshToken },
    });
  }

  async revokeAllUserTokens(userId: string): Promise<void> {
    await this.prisma.refreshToken.deleteMany({
      where: { userId },
    });
  }

  private calculateRefreshExpiry(): Date {
    const expiresIn = this.configService.get<string>('JWT_REFRESH_EXPIRES', '7d');
    const ms = this.parseExpiry(expiresIn);
    return new Date(Date.now() + ms);
  }

  private parseExpiry(expiry: string): number {
    const match = expiry.match(/^(\d+)([smhd])$/);
    if (!match) return 7 * 24 * 60 * 60 * 1000;

    const value = parseInt(match[1], 10);
    const unit = match[2];

    switch (unit) {
      case 's': return value * 1000;
      case 'm': return value * 60 * 1000;
      case 'h': return value * 60 * 60 * 1000;
      case 'd': return value * 24 * 60 * 60 * 1000;
      default: return 7 * 24 * 60 * 60 * 1000;
    }
  }
}
