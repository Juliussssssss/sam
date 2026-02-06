import { Injectable } from '@nestjs/common';
import { TokenPair, RefreshTokenData, AccessTokenPayload } from './dto/token-payload.dto';

@Injectable()
export class JwtAuthService {
  generateAccessToken(userId: string, email: string): string {
    throw new Error('Not implemented');
  }

  validateAccessToken(token: string): AccessTokenPayload {
    throw new Error('Not implemented');
  }

  async generateRefreshToken(userId: string): Promise<RefreshTokenData> {
    throw new Error('Not implemented');
  }

  async rotateTokens(refreshToken: string): Promise<TokenPair> {
    throw new Error('Not implemented');
  }

  async revokeToken(refreshToken: string): Promise<void> {
    throw new Error('Not implemented');
  }

  async revokeAllUserTokens(userId: string): Promise<void> {
    throw new Error('Not implemented');
  }
}
