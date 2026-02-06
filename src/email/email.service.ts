import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PinoLogger } from 'nestjs-pino';

@Injectable()
export class EmailService {
  constructor(
    @InjectQueue('email') private readonly emailQueue: Queue,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(EmailService.name);
  }

  async sendVerificationCode(email: string, code: string): Promise<void> {
    const jobId = `verify-${email}-${Date.now()}`;
    await this.emailQueue.add(
      'verification-code',
      { to: email, code },
      { jobId },
    );
    this.logger.info({ to: email, jobName: 'verification-code' }, 'Email job queued');
  }

  async sendPasswordReset(email: string, code: string): Promise<void> {
    const jobId = `reset-${email}-${Date.now()}`;
    await this.emailQueue.add(
      'password-reset',
      { to: email, code },
      { jobId },
    );
    this.logger.info({ to: email, jobName: 'password-reset' }, 'Email job queued');
  }

  async sendWelcome(email: string): Promise<void> {
    const jobId = `welcome-${email}-${Date.now()}`;
    await this.emailQueue.add(
      'welcome',
      { to: email },
      { jobId },
    );
    this.logger.info({ to: email, jobName: 'welcome' }, 'Email job queued');
  }

  async sendPasswordChanged(email: string): Promise<void> {
    const jobId = `pwd-changed-${email}-${Date.now()}`;
    await this.emailQueue.add(
      'password-changed',
      { to: email },
      { jobId },
    );
    this.logger.info({ to: email, jobName: 'password-changed' }, 'Email job queued');
  }
}
