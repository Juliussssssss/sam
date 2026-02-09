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

  async generateRefreshToken(userId: string, customTtl?: string): Promise<RefreshTokenData> {
    const token = randomUUID();
    const familyId = randomUUID();
    const expiresAt = this.calculateRefreshExpiry(customTtl);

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
      // Token not in DB at all -- invalid token, not a reuse scenario
      throw new UnauthorizedException('Invalid refresh token');
    }

    // If token has been revoked, this is a reuse attack
    if (storedToken.revokedAt) {
      // Revoke ALL tokens in the family (soft-delete)
      await this.prisma.refreshToken.updateMany({
        where: { familyId: storedToken.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('Token reuse detected');
    }

    // Check expiry
    if (storedToken.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token expired');
    }

    // Soft-delete old token (mark as used, keep for reuse detection)
    await this.prisma.refreshToken.update({
      where: { token: refreshToken },
      data: { revokedAt: new Date() },
    });

    // Create new token in same family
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

    const accessToken = this.generateAccessToken(storedToken.userId, storedToken.user.email);

    return {
      accessToken,
      refreshToken: newRefreshToken,
    };
  }

  async revokeToken(refreshToken: string): Promise<void> {
    await this.prisma.refreshToken.update({
      where: { token: refreshToken },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAllUserTokens(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private calculateRefreshExpiry(customTtl?: string): Date {
    const expiresIn = customTtl ?? this.configService.get<string>('JWT_REFRESH_EXPIRES', '7d');
    const ms = this.parseExpiry(expiresIn);
    return new Date(Date.now() + ms);
  }

  private parseExpiry(expiry: string): number {
    const match = expiry.match(/^(\d+)([smhd])$/);
    if (!match) return 7 * 24 * 60 * 60 * 1000;

    const value = parseInt(match[1], 10);
    const unit = match[2];

    switch (unit) {
      case 's':
        return value * 1000;
      case 'm':
        return value * 60 * 1000;
      case 'h':
        return value * 60 * 60 * 1000;
      case 'd':
        return value * 24 * 60 * 60 * 1000;
      default:
        return 7 * 24 * 60 * 60 * 1000;
    }
  }
}
