import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';

export interface PasswordStrengthResult {
  valid: boolean;
  errors: string[];
}

@Injectable()
export class PasswordService {
  private readonly BCRYPT_ROUNDS = 12;

  async hash(password: string): Promise<string> {
    return bcrypt.hash(password, this.BCRYPT_ROUNDS);
  }

  async compare(password: string, hash: string): Promise<boolean> {
    try {
      return await bcrypt.compare(password, hash);
    } catch {
      return false;
    }
  }

  validateStrength(password: string): PasswordStrengthResult {
    const errors: string[] = [];

    if (password.length < 8) {
      errors.push('minLength');
    }

    if (!/[a-z]/.test(password)) {
      errors.push('lowercase');
    }

    if (!/[A-Z]/.test(password)) {
      errors.push('uppercase');
    }

    if (!/[0-9]/.test(password)) {
      errors.push('number');
    }

    if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
      errors.push('symbol');
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }
}
