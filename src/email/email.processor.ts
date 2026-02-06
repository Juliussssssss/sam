import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { MailerService } from '@nestjs-modules/mailer';
import { PinoLogger } from 'nestjs-pino';

@Processor('email')
export class EmailProcessor extends WorkerHost {
  constructor(
    private readonly mailer: MailerService,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(EmailProcessor.name);
  }

  async process(job: Job): Promise<void> {
    const { to } = job.data;
    let template: string;
    let subject: string;
    let context: Record<string, any>;

    switch (job.name) {
      case 'verification-code':
        template = 'verification-code';
        subject = 'Ваш код підтвердження';
        context = { code: job.data.code };
        break;

      case 'password-reset':
        template = 'password-reset';
        subject = 'Скидання пароля';
        context = { code: job.data.code };
        break;

      case 'welcome':
        template = 'welcome';
        subject = 'Ласкаво просимо до SAM!';
        context = {};
        break;

      case 'password-changed':
        template = 'password-changed';
        subject = 'Ваш пароль змінено';
        context = { timestamp: new Date().toISOString() };
        break;

      default:
        throw new Error(`Unknown job name: ${job.name}`);
    }

    try {
      await this.mailer.sendMail({
        to,
        subject,
        template,
        context,
      });
      this.logger.info({ to, template, jobId: job.id }, 'Email sent successfully');
    } catch (error) {
      this.logger.error({ to, template, jobId: job.id, error }, 'Email sending failed');
      throw error;
    }
  }
}
