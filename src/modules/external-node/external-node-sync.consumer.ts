import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import {
  QUEUE_JOB_SYNC_EXTERNAL_NODES_ALL,
  QUEUE_JOB_SYNC_EXTERNAL_NODES_EVENT,
  QUEUE_JOB_SYNC_EXTERNAL_NODES_USER,
  QUEUE_NAME_EXTERNAL_NODE_SYNC,
} from 'src/common/constants';
import type { ExternalNodeSyncEventJobData } from './external-node-queue.service';
import { ExternalNodeSyncService } from './external-node-sync.service';

type ExternalNodeSyncJobData = ExternalNodeSyncEventJobData & {
  userId?: string;
};

@Processor(QUEUE_NAME_EXTERNAL_NODE_SYNC)
export class ExternalNodeSyncConsumer extends WorkerHost {
  private readonly logger = new Logger(ExternalNodeSyncConsumer.name);

  constructor(
    private readonly externalNodeSyncService: ExternalNodeSyncService,
  ) {
    super();
  }

  async process(job: Job<ExternalNodeSyncJobData, any, string>) {
    if (job.name === QUEUE_JOB_SYNC_EXTERNAL_NODES_ALL) {
      await this.externalNodeSyncService.syncAll();
      return;
    }
    if (job.name === QUEUE_JOB_SYNC_EXTERNAL_NODES_USER && job.data.userId) {
      await this.externalNodeSyncService.syncUser(job.data.userId);
      return;
    }
    if (job.name === QUEUE_JOB_SYNC_EXTERNAL_NODES_EVENT) {
      await this.externalNodeSyncService.syncEvent(job.data);
      return;
    }
    this.logger.warn(`Unknown external node sync job: ${job.name}`);
  }
}
