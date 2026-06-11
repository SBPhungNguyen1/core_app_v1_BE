import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import * as fs from 'fs';
import * as path from 'path';
import { getBaseDirectory, isEnabledEnvValue } from 'src/common/helpers';

@Injectable()
export class TaskService {
  constructor(private readonly configService: ConfigService) {}

  private readonly logger = new Logger(TaskService.name);

  // This method will run at 1:00 AM on the first day of every month
  @Cron('0 0 1 * * *', {
    waitForCompletion: true,
  })
  cleanTempFiles() {
    if (!isEnabledEnvValue(this.configService.get('ENABLE_CRON'))) {
      this.logger.debug('Clean temp files cron is disabled');
      return;
    }
    // Logic to clean temporary files after 7 days
    const TempFilesDirectory = path.join(getBaseDirectory(), 'uploads', 'temp');
    if (fs.existsSync(TempFilesDirectory)) {
      const files = fs.readdirSync(TempFilesDirectory);
      for (const file of files) {
        const filePath = path.join(TempFilesDirectory, file);
        const stats = fs.statSync(filePath);
        const now = new Date().getTime();
        const fileAge = now - stats.mtime.getTime();
        const sevenDays = 7 * 24 * 60 * 60 * 1000;
        if (fileAge > sevenDays) {
          fs.unlinkSync(filePath);
        }
      }
      this.logger.log('Temporary files cleaned successfully');
    }
  }
}
