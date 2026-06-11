import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import {
  EXTERNAL_NODE_DEFAULT_SYNC_CRON,
  EXTERNAL_NODE_SYNC_CRON_NAME,
} from './external-node.constants';
import { ExternalNodeQueueService } from './external-node-queue.service';

@Injectable()
export class ExternalNodeScheduleService {
  private readonly logger = new Logger(ExternalNodeScheduleService.name);

  constructor(
    private readonly externalNodeQueueService: ExternalNodeQueueService,
  ) {}

  @Cron(EXTERNAL_NODE_DEFAULT_SYNC_CRON, {
    name: EXTERNAL_NODE_SYNC_CRON_NAME,
    waitForCompletion: true,
  })
  async enqueueDailySync() {
    await this.externalNodeQueueService.enqueueSyncAll();
    this.logger.log('Queued daily external node sync');
  }
}
