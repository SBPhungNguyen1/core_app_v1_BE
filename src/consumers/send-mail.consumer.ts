import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { QUEUE_JOB_SEND_EMAIL, QUEUE_NAME_EMAIL } from 'src/common/constants';
import { SendMailJobDataType } from './types/send-mail.type';
import { Logger } from '@nestjs/common';
import { MailerService } from '@nestjs-modules/mailer';
import { SettingService } from 'src/modules/setting/setting.service';

type EmailSettings = {
  host: string;
  port: number;
  username: string;
  password: string;
  fromAddress: string;
  fromName: string;
  secure: boolean;
};

const EMAIL_TRANSPORTER_NAME = 'database-email-settings';

@Processor(QUEUE_NAME_EMAIL)
export class SendMailConsumer extends WorkerHost {
  private readonly logger = new Logger(SendMailConsumer.name);

  constructor(
    private readonly settingService: SettingService,
    private readonly mailerService: MailerService,
  ) {
    super();
  }

  async process(job: Job<SendMailJobDataType, any, string>): Promise<void> {
    if (job.name === QUEUE_JOB_SEND_EMAIL) {
      await this.sendMail(job.data);
    } else {
      this.logger.warn(`Unknown job name: ${job.name}`);
    }
  }

  private async sendMail(data: SendMailJobDataType): Promise<void> {
    try {
      const settings = await this.getEmailSettings();

      this.mailerService.removeTransporter(EMAIL_TRANSPORTER_NAME);
      this.mailerService.addTransporter(EMAIL_TRANSPORTER_NAME, {
        host: settings.host,
        port: settings.port,
        secure: settings.secure,
        auth: {
          user: settings.username,
          pass: settings.password,
        },
      });

      const templateLang = data.language === 'en' ? 'en' : 'vi';
      const templateName = `${templateLang}-${data.template}`;

      await this.mailerService.sendMail({
        transporterName: EMAIL_TRANSPORTER_NAME,
        to: data.to,
        from: `"${settings.fromName.replace(/"/g, '\\"')}" <${settings.fromAddress}>`,
        subject: data.subject,
        template: templateName,
        context: data.context,
      });

      this.logger.log(
        `Sent email to ${data.to} with template "${templateName}"`,
      );
    } catch (error) {
      this.logger.error(
        `Failed to send email to ${data.to}: ${(error as Error).message}`,
      );
    }
  }

  private async getEmailSettings(): Promise<EmailSettings> {
    const settings = await this.settingService.getEmailSetting();
    const values = new Map(settings.map((item) => [item.code, item.value]));

    const requiredCodes = [
      'email.host',
      'email.port',
      'email.username',
      'email.password',
      'email.from_address',
      'email.from_name',
      'email.secure',
    ];
    const missingCodes = requiredCodes.filter((code) => {
      const value = values.get(code);
      return value === undefined || value === null || value === '';
    });
    if (missingCodes.length > 0) {
      throw new Error(`Missing email settings: ${missingCodes.join(', ')}`);
    }

    const port = Number(values.get('email.port'));
    if (!Number.isInteger(port) || port <= 0) {
      throw new Error('Invalid email setting: email.port');
    }

    return {
      host: values.get('email.host')!,
      port,
      username: values.get('email.username')!,
      password: values.get('email.password')!,
      fromAddress: values.get('email.from_address')!,
      fromName: values.get('email.from_name')!,
      secure: ['1', 'true'].includes(values.get('email.secure')!.toLowerCase()),
    };
  }
}
