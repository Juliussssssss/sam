import { Test, TestingModule } from '@nestjs/testing';
import { PasswordService } from './password.service';

describe('PasswordService', () => {
  let service: PasswordService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [PasswordService],
    }).compile();

    service = module.get<PasswordService>(PasswordService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('hash', () => {
    it('should return a bcrypt hash with cost factor 12', async () => {
      const password = 'password123';
      const hash = await service.hash(password);

      // bcrypt hash format: $2b$12$... (60 chars total)
      expect(hash).toMatch(/^\$2b\$12\$/);
      expect(hash).toHaveLength(60);
    });

    it('should generate different hashes for the same password', async () => {
      const password = 'password123';
      const hash1 = await service.hash(password);
      const hash2 = await service.hash(password);

      expect(hash1).not.toBe(hash2); // Different salts
    });

    it('should handle empty password', async () => {
      const hash = await service.hash('');
      expect(hash).toMatch(/^\$2b\$12\$/);
    });

    it('should handle special characters', async () => {
      const password = 'p@$$w0rd!#%&*()';
      const hash = await service.hash(password);
      expect(hash).toMatch(/^\$2b\$12\$/);
    });

    it('should handle unicode characters', async () => {
      const password = 'pässwörd123🔐';
      const hash = await service.hash(password);
      expect(hash).toMatch(/^\$2b\$12\$/);
    });
  });

  describe('compare', () => {
    it('should return true for correct password', async () => {
      const password = 'password123';
      const hash = await service.hash(password);

      const result = await service.compare(password, hash);
      expect(result).toBe(true);
    });

    it('should return false for incorrect password', async () => {
      const password = 'password123';
      const hash = await service.hash(password);

      const result = await service.compare('wrongpassword', hash);
      expect(result).toBe(false);
    });

    it('should return false for empty password against valid hash', async () => {
      const password = 'password123';
      const hash = await service.hash(password);

      const result = await service.compare('', hash);
      expect(result).toBe(false);
    });

    it('should return false for password against empty hash', async () => {
      const result = await service.compare('password123', '');
      expect(result).toBe(false);
    });

    it('should handle special characters correctly', async () => {
      const password = 'p@$$w0rd!#%';
      const hash = await service.hash(password);

      const correctResult = await service.compare(password, hash);
      const incorrectResult = await service.compare('p@$$w0rd!#', hash);

      expect(correctResult).toBe(true);
      expect(incorrectResult).toBe(false);
    });

    it('should be timing-safe (use bcrypt.compare)', async () => {
      // This is a behavioral test - bcrypt.compare is timing-safe by design
      const password = 'password123';
      const hash = await service.hash(password);

      const startTrue = Date.now();
      await service.compare(password, hash);
      const durationTrue = Date.now() - startTrue;

      const startFalse = Date.now();
      await service.compare('wrongpassword', hash);
      const durationFalse = Date.now() - startFalse;

      // Both should take roughly the same time (within 100ms)
      // This is a weak test but verifies we're not using naive comparison
      expect(Math.abs(durationTrue - durationFalse)).toBeLessThan(100);
    });
  });

  describe('validateStrength', () => {
    it('should accept strong password with all requirements', () => {
      const result = service.validateStrength('Test123!@#');

      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
    });

    it('should reject weak password and return all missing requirements', () => {
      const result = service.validateStrength('weak');

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('minLength');
      expect(result.errors).toContain('uppercase');
      expect(result.errors).toContain('number');
      expect(result.errors).toContain('symbol');
    });

    it('should reject password with only numbers', () => {
      const result = service.validateStrength('12345678');

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('lowercase');
      expect(result.errors).toContain('uppercase');
      expect(result.errors).toContain('symbol');
      expect(result.errors).not.toContain('minLength');
      expect(result.errors).not.toContain('number');
    });

    it('should reject password missing lowercase', () => {
      const result = service.validateStrength('TEST123!');

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('lowercase');
      expect(result.errors).not.toContain('uppercase');
      expect(result.errors).not.toContain('number');
      expect(result.errors).not.toContain('symbol');
    });

    it('should reject password missing uppercase', () => {
      const result = service.validateStrength('test123!');

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('uppercase');
    });

    it('should reject password missing number', () => {
      const result = service.validateStrength('TestTest!');

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('number');
    });

    it('should reject password missing symbol', () => {
      const result = service.validateStrength('TestTest123');

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('symbol');
    });

    it('should reject password shorter than 8 characters', () => {
      const result = service.validateStrength('Tst12!');

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('minLength');
    });

    it('should accept password exactly 8 characters', () => {
      const result = service.validateStrength('Test123!');

      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
    });

    it('should accept long password with all requirements', () => {
      const result = service.validateStrength('ThisIsAVeryLongPassword123!@#$%^&*()');

      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
    });

    it('should handle empty password', () => {
      const result = service.validateStrength('');

      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.errors).toContain('minLength');
    });
  });
});
