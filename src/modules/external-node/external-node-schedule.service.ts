import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { isEnabledEnvValue } from 'src/common/helpers';
import {
  EXTERNAL_NODE_DEFAULT_SYNC_CRON,
  EXTERNAL_NODE_SYNC_CRON_NAME,
} from './external-node.constants';
import { ExternalNodeQueueService } from './external-node-queue.service';

@Injectable()
export class ExternalNodeScheduleService {
  private readonly logger = new Logger(ExternalNodeScheduleService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly externalNodeQueueService: ExternalNodeQueueService,
  ) {}

  @Cron(EXTERNAL_NODE_DEFAULT_SYNC_CRON, {
    name: EXTERNAL_NODE_SYNC_CRON_NAME,
    waitForCompletion: true,
  })
  async enqueueDailySync() {
    if (!isEnabledEnvValue(this.configService.get('ENABLE_CRON'))) {
      this.logger.debug('Daily external node sync cron is disabled');
      return;
    }
    await this.externalNodeQueueService.enqueueSyncAll();
    this.logger.log('Queued daily external node sync');
  }
}
