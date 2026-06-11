import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { Queue } from 'bullmq';
import {
  QUEUE_JOB_SYNC_EXTERNAL_NODES_ALL,
  QUEUE_JOB_SYNC_EXTERNAL_NODES_EVENT,
  QUEUE_JOB_SYNC_EXTERNAL_NODES_USER,
  QUEUE_NAME_EXTERNAL_NODE_SYNC,
} from 'src/common/constants';

export interface ExternalNodeSyncEventJobData {
  eventName: string;
  bucket: string;
  objectKey: string;
  rawEvent?: Record<string, any>;
}

@Injectable()
export class ExternalNodeQueueService {
  constructor(
    @InjectQueue(QUEUE_NAME_EXTERNAL_NODE_SYNC)
    private readonly queue: Queue,
  ) {}

  async enqueueSyncAll() {
    await this.queue.add(
      QUEUE_JOB_SYNC_EXTERNAL_NODES_ALL,
      {},
      { removeOnComplete: true, removeOnFail: false },
    );
  }

  async enqueueSyncUser(userId: string) {
    await this.queue.add(
      QUEUE_JOB_SYNC_EXTERNAL_NODES_USER,
      { userId },
      {
        jobId: `${QUEUE_JOB_SYNC_EXTERNAL_NODES_USER}:${userId}`,
        removeOnComplete: true,
        removeOnFail: false,
      },
    );
  }

  async enqueueSyncEvent(data: ExternalNodeSyncEventJobData) {
    await this.queue.add(QUEUE_JOB_SYNC_EXTERNAL_NODES_EVENT, data, {
      removeOnComplete: true,
      removeOnFail: false,
    });
  }
}
