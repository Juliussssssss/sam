import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { UnauthorizedException } from '@nestjs/common';
import { JwtAuthService } from './jwt.service';
import { PrismaService } from '../prisma/prisma.service';

describe('JwtAuthService', () => {
  let service: JwtAuthService;
  let jwtService: JwtService;
  let prismaService: PrismaService;

  const TEST_PRIVATE_KEY = `-----BEGIN PRIVATE KEY-----
MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQCUt30CjYU8s2HE
sqAxFVsfge503H+ZWwupL4G02jLQBv8QSIfcCIFEy1NJMPXuqPCnHXHhXwhvxxt3
1XgQg7RIkXoMDVBCovRoQN1k8sJo8aHLWaw3YQEwzJOieWyoIEoNmYO36Sc1A/db
IGq6oUOYHdPgBP4LZQCFNKDMADXoIShPiTmEBe7okzCQBYC8x98zKdssOTWY6j7d
XKwUVU92hQmiv4yGHK0NOKWsOaAw6S3QilDVyPS/YENrQjC617pXHfze/j9Igj0X
11ArpmsAlnZsF8vJlhrQcqpDE2+mHX5z/V+EYIJ1LxXeb4ddzEE9WLvqrPcZA9yD
WWcIER6jAgMBAAECggEAF7P1H0qKIWYf35du09PpDakKZiLczYcG4UTaogYjEigD
UEeXK9lJLTtQ/3nnwM25aZFWXMrmT9aGyL9D3zH2sphJQRGAKNbLKLCp+NR+avaU
SJJ20e7Kn0oD/+HlkRhwZSGCLnZhUuBadPJCQJPCb8TVR7/T8+H5xsFgHZOtA93C
t9q7jPevkPPFiK9SPnOxagoplfDKlLOmeBKrr5761mkWHE605YrmYQUjk9PB7cqu
4qf+xX491/9fqIMrSIKo7dLWzEOo4CeiKt9eg5SB9XxnjyMnd+0kSsVxljkFikJF
jUcIZaSooEN8uRi7ls/dJRm171QjKhJI9DU/6rQ1vQKBgQDQRQkEtCmCIa+5Q8i2
CsxWDpxhGaotidO326W+uiG5T/ODSfv190Zw7Rg+YJQWLOCE4pN9hEdV68TGXgTJ
16pvmMKJ2v9ewokWZfiup/yhh2jLhoZY5yLoztXfBjcDsbpQf4VtJurQHEtyqTI4
cX3iSi810WV6kWSA+0AeS5oy7QKBgQC2zIud/v8m8yRaCT96J5xsPfDz0HNyb9Do
Ymh4XiSsoJixYrsm/Z5lGufo6GFgKrebZ6yzyfawCaeg4qxkYhgFNt6aCtWdN1nQ
0WxKdmqBh6EZkxfMx03zKEGNsZQXd9dwSPuc0KWRF2/4uiX40yZQOKicKtmOJWH9
DYdJM/aVzwKBgQCq+iG/NNBmvpTuORGLMS4y7+e9Zz5oCCBBbhaRj2ikI1i8TX6F
nKy9hEdE3jB0S/892GxQvMl7ZgSy/PhdY6nN19DNL3Y6KuYz9x7C87HYQbvsadHd
JlNoYHT/lLCRXdSgxS+aPjrDApeF2BUcdT9tCI3dVrxCdR3XLWyj8ljyuQKBgFVD
uYf7zjXzyav5jlNDMLJIfiCrxX3GbDJI3KPwfbjLvA1ZmSRJvl04nJ3F7s21fykM
xcCi3t8j0b24nWLBYqTkABboINWRYOKHHLTq4SkEA3/zXXGWMWTPDSyzfPkpXCMy
17JAnEm+HettoJKcos1ecD9PuWSVSUyIx+a8RzN/AoGAHB+uf71OQ4qoIWZF9Cqo
ypo0tvcqSCUAHTNs08TjMXjriIzVcZm/9PvBoYVMjeNCTijXNnA1QPhGNw4XtoDh
BBgTKRUeCl6bEJjCNYSO9XxCVdwdh9bocDCCx8zhj9+55nr41E9WPkozwth3T+Id
GIDE4V/7wZUKCWaQGlPFHGA=
-----END PRIVATE KEY-----`;

  const TEST_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAlLd9Ao2FPLNhxLKgMRVb
H4HudNx/mVsLqS+BtNoy0Ab/EEiH3AiBRMtTSTD17qjwpx1x4V8Ib8cbd9V4EIO0
SJF6DA1QQqL0aEDdZPLCaPGhy1msN2EBMMyTonlsqCBKDZmDt+knNQP3WyBquqFD
mB3T4AT+C2UAhTSgzAA16CEoT4k5hAXu6JMwkAWAvMffMynbLDk1mOo+3VysFFVP
doUJor+MhhytDTilrDmgMOkt0IpQ1cj0v2BDa0Iwute6Vx383v4/SII9F9dQK6Zr
AJZ2bBfLyZYa0HKqQxNvph1+c/1fhGCCdS8V3m+HXcxBPVi76qz3GQPcg1lnCBEe
owIDAQAB
-----END PUBLIC KEY-----`;

  const mockPrismaService = {
    refreshToken: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      delete: jest.fn(),
      deleteMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  };

  const mockConfigService = {
    get: jest.fn((key: string, defaultValue?: any) => {
      const config: Record<string, any> = {
        JWT_PRIVATE_KEY: TEST_PRIVATE_KEY,
        JWT_PUBLIC_KEY: TEST_PUBLIC_KEY,
        JWT_ACCESS_EXPIRES: '15m',
        JWT_REFRESH_EXPIRES: '7d',
      };
      return config[key] ?? defaultValue;
    }),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JwtAuthService,
        {
          provide: JwtService,
          useValue: new JwtService({
            privateKey: TEST_PRIVATE_KEY,
            publicKey: TEST_PUBLIC_KEY,
            signOptions: {
              algorithm: 'RS256',
              expiresIn: '15m',
            },
          }),
        },
        {
          provide: ConfigService,
          useValue: mockConfigService,
        },
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
      ],
    }).compile();

    service = module.get<JwtAuthService>(JwtAuthService);
    jwtService = module.get<JwtService>(JwtService);
    prismaService = module.get<PrismaService>(PrismaService);
  });

  describe('generateAccessToken', () => {
    it('should generate a valid JWT string', () => {
      const token = service.generateAccessToken('user-123', 'test@example.com');

      expect(typeof token).toBe('string');
      expect(token.split('.')).toHaveLength(3);
    });

    it('should include userId and email in payload', () => {
      const token = service.generateAccessToken('user-123', 'test@example.com');
      const payload = jwtService.verify(token, {
        publicKey: TEST_PUBLIC_KEY,
        algorithms: ['RS256'],
      });

      expect(payload.sub).toBe('user-123');
      expect(payload.email).toBe('test@example.com');
    });
  });

  describe('validateAccessToken', () => {
    it('should return payload for valid token', () => {
      const token = service.generateAccessToken('user-123', 'test@example.com');
      const payload = service.validateAccessToken(token);

      expect(payload.sub).toBe('user-123');
      expect(payload.email).toBe('test@example.com');
    });

    it('should throw UnauthorizedException for invalid signature', () => {
      const fakeToken = 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyLTEyMyIsImVtYWlsIjoidGVzdEBleGFtcGxlLmNvbSJ9.fake-signature';

      expect(() => service.validateAccessToken(fakeToken)).toThrow(
        UnauthorizedException,
      );
    });

    it('should throw UnauthorizedException for malformed token', () => {
      expect(() => service.validateAccessToken('not-a-jwt')).toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('generateRefreshToken', () => {
    it('should create refresh token in database', async () => {
      mockPrismaService.refreshToken.create.mockResolvedValue({
        id: 'token-id',
        token: 'refresh-token-uuid',
        userId: 'user-123',
        familyId: 'family-uuid',
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        createdAt: new Date(),
        revokedAt: null,
      });

      const result = await service.generateRefreshToken('user-123');

      expect(result.token).toBeDefined();
      expect(result.familyId).toBeDefined();
      expect(mockPrismaService.refreshToken.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: 'user-123',
          token: expect.any(String),
          familyId: expect.any(String),
          expiresAt: expect.any(Date),
        }),
      });
    });

    it('should generate unique familyId for new token', async () => {
      mockPrismaService.refreshToken.create.mockResolvedValue({
        id: 'token-id',
        token: 'refresh-token-uuid',
        userId: 'user-123',
        familyId: 'family-uuid',
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        createdAt: new Date(),
        revokedAt: null,
      });

      const result1 = await service.generateRefreshToken('user-123');
      const result2 = await service.generateRefreshToken('user-123');

      expect(result1.familyId).not.toBe(result2.familyId);
    });
  });

  describe('rotateTokens', () => {
    it('should return new token pair', async () => {
      const oldToken = 'old-refresh-token';
      const storedToken = {
        id: 'token-id',
        token: oldToken,
        userId: 'user-123',
        familyId: 'family-uuid',
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        createdAt: new Date(),
        revokedAt: null,
        user: {
          id: 'user-123',
          email: 'test@example.com',
          phone: null,
          passwordHash: 'hash',
          firstName: null,
          lastName: null,
          birthDate: null,
          isVerified: false,
          verificationCode: null,
          verificationCodeExpiry: null,
          verificationAttempts: 0,
          isLocked: false,
          lockExpiry: null,
          failedLoginAttempts: 0,
          lastFailedLogin: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          lastLoginAt: null,
        },
      };

      mockPrismaService.refreshToken.findUnique.mockResolvedValue(storedToken);
      mockPrismaService.refreshToken.update.mockResolvedValue(storedToken);
      mockPrismaService.refreshToken.create.mockResolvedValue({
        ...storedToken,
        token: 'new-refresh-token',
      });

      const result = await service.rotateTokens(oldToken);

      expect(result.accessToken).toBeDefined();
      expect(result.refreshToken).toBeDefined();
      expect(typeof result.accessToken).toBe('string');
      expect(typeof result.refreshToken).toBe('string');
    });

    it('should soft-delete old refresh token on rotation', async () => {
      const oldToken = 'old-refresh-token';
      const storedToken = {
        id: 'token-id',
        token: oldToken,
        userId: 'user-123',
        familyId: 'family-uuid',
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        createdAt: new Date(),
        revokedAt: null,
        user: {
          id: 'user-123',
          email: 'test@example.com',
          phone: null,
          passwordHash: 'hash',
          firstName: null,
          lastName: null,
          birthDate: null,
          isVerified: false,
          verificationCode: null,
          verificationCodeExpiry: null,
          verificationAttempts: 0,
          isLocked: false,
          lockExpiry: null,
          failedLoginAttempts: 0,
          lastFailedLogin: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          lastLoginAt: null,
        },
      };

      mockPrismaService.refreshToken.findUnique.mockResolvedValue(storedToken);
      mockPrismaService.refreshToken.update.mockResolvedValue(storedToken);
      mockPrismaService.refreshToken.create.mockResolvedValue({
        ...storedToken,
        token: 'new-refresh-token',
      });

      await service.rotateTokens(oldToken);

      expect(mockPrismaService.refreshToken.update).toHaveBeenCalledWith({
        where: { token: oldToken },
        data: { revokedAt: expect.any(Date) },
      });
    });

    it('should preserve familyId on rotation', async () => {
      const oldToken = 'old-refresh-token';
      const familyId = 'family-uuid';
      const storedToken = {
        id: 'token-id',
        token: oldToken,
        userId: 'user-123',
        familyId,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        createdAt: new Date(),
        revokedAt: null,
        user: {
          id: 'user-123',
          email: 'test@example.com',
          phone: null,
          passwordHash: 'hash',
          firstName: null,
          lastName: null,
          birthDate: null,
          isVerified: false,
          verificationCode: null,
          verificationCodeExpiry: null,
          verificationAttempts: 0,
          isLocked: false,
          lockExpiry: null,
          failedLoginAttempts: 0,
          lastFailedLogin: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          lastLoginAt: null,
        },
      };

      mockPrismaService.refreshToken.findUnique.mockResolvedValue(storedToken);
      mockPrismaService.refreshToken.update.mockResolvedValue(storedToken);
      mockPrismaService.refreshToken.create.mockResolvedValue({
        ...storedToken,
        token: 'new-refresh-token',
      });

      await service.rotateTokens(oldToken);

      expect(mockPrismaService.refreshToken.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          familyId,
        }),
      });
    });

    it('should throw UnauthorizedException for expired token', async () => {
      const oldToken = 'old-refresh-token';
      const storedToken = {
        id: 'token-id',
        token: oldToken,
        userId: 'user-123',
        familyId: 'family-uuid',
        expiresAt: new Date(Date.now() - 1000), // Expired
        createdAt: new Date(),
        revokedAt: null,
        user: {
          id: 'user-123',
          email: 'test@example.com',
          phone: null,
          passwordHash: 'hash',
          firstName: null,
          lastName: null,
          birthDate: null,
          isVerified: false,
          verificationCode: null,
          verificationCodeExpiry: null,
          verificationAttempts: 0,
          isLocked: false,
          lockExpiry: null,
          failedLoginAttempts: 0,
          lastFailedLogin: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          lastLoginAt: null,
        },
      };

      mockPrismaService.refreshToken.findUnique.mockResolvedValue(storedToken);

      await expect(service.rotateTokens(oldToken)).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('reuse detection', () => {
    it('should revoke all tokens in family when reuse detected', async () => {
      const oldToken = 'already-used-token';
      const familyId = 'family-uuid';
      const storedToken = {
        id: 'token-id',
        token: oldToken,
        userId: 'user-123',
        familyId,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        createdAt: new Date(),
        revokedAt: new Date(Date.now() - 60000), // Token was already revoked
        user: {
          id: 'user-123',
          email: 'test@example.com',
          phone: null,
          passwordHash: 'hash',
          firstName: null,
          lastName: null,
          birthDate: null,
          isVerified: false,
          verificationCode: null,
          verificationCodeExpiry: null,
          verificationAttempts: 0,
          isLocked: false,
          lockExpiry: null,
          failedLoginAttempts: 0,
          lastFailedLogin: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          lastLoginAt: null,
        },
      };

      mockPrismaService.refreshToken.findUnique.mockResolvedValue(storedToken);
      mockPrismaService.refreshToken.updateMany.mockResolvedValue({ count: 2 });

      await expect(service.rotateTokens(oldToken)).rejects.toThrow(
        UnauthorizedException,
      );

      expect(mockPrismaService.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { familyId, revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
    });

    it('should throw UnauthorizedException with reuse message', async () => {
      const oldToken = 'already-used-token';
      const familyId = 'family-uuid';
      const storedToken = {
        id: 'token-id',
        token: oldToken,
        userId: 'user-123',
        familyId,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        createdAt: new Date(),
        revokedAt: new Date(Date.now() - 60000), // Token was already revoked
        user: {
          id: 'user-123',
          email: 'test@example.com',
          phone: null,
          passwordHash: 'hash',
          firstName: null,
          lastName: null,
          birthDate: null,
          isVerified: false,
          verificationCode: null,
          verificationCodeExpiry: null,
          verificationAttempts: 0,
          isLocked: false,
          lockExpiry: null,
          failedLoginAttempts: 0,
          lastFailedLogin: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          lastLoginAt: null,
        },
      };

      mockPrismaService.refreshToken.findUnique.mockResolvedValue(storedToken);
      mockPrismaService.refreshToken.updateMany.mockResolvedValue({ count: 2 });

      await expect(service.rotateTokens(oldToken)).rejects.toThrow(
        'Token reuse detected',
      );
    });

    it('should throw for token not found in database', async () => {
      const nonexistentToken = 'nonexistent-token';

      mockPrismaService.refreshToken.findUnique.mockResolvedValue(null);

      await expect(service.rotateTokens(nonexistentToken)).rejects.toThrow(
        'Invalid refresh token',
      );

      expect(mockPrismaService.refreshToken.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('revokeToken', () => {
    it('should soft-delete single token from database', async () => {
      const token = 'refresh-token';
      mockPrismaService.refreshToken.update.mockResolvedValue({
        id: 'token-id',
        token,
        userId: 'user-123',
        familyId: 'family-uuid',
        expiresAt: new Date(),
        createdAt: new Date(),
        revokedAt: new Date(),
      });

      await service.revokeToken(token);

      expect(mockPrismaService.refreshToken.update).toHaveBeenCalledWith({
        where: { token },
        data: { revokedAt: expect.any(Date) },
      });
    });
  });

  describe('revokeAllUserTokens', () => {
    it('should soft-delete all active tokens for user', async () => {
      const userId = 'user-123';
      mockPrismaService.refreshToken.updateMany.mockResolvedValue({
        count: 3,
      });

      await service.revokeAllUserTokens(userId);

      expect(mockPrismaService.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { userId, revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
    });
  });
});
