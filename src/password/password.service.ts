import { Injectable } from '@nestjs/common';

export interface PasswordStrengthResult {
  valid: boolean;
  errors: string[];
}

@Injectable()
export class PasswordService {
  async hash(password: string): Promise<string> {
    throw new Error('Not implemented');
  }

  async compare(password: string, hash: string): Promise<boolean> {
    throw new Error('Not implemented');
  }

  validateStrength(password: string): PasswordStrengthResult {
    throw new Error('Not implemented');
  }
}
