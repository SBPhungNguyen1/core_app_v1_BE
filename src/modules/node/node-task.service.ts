import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { NodeService } from './node.service';

@Injectable()
export class NodeTaskService {
  constructor(private readonly nodeService: NodeService) {}

  private readonly logger = new Logger(NodeTaskService.name);

  @Cron('0 0 1 * * *', { waitForCompletion: true }) // This will run at 1:00 AM every day
  async cleanDeletedNodes() {
    try {
      await this.nodeService.cleanDeletedNodes();
      this.logger.log('Deleted nodes cleaned successfully');
    } catch (error) {
      this.logger.error('Error cleaning deleted nodes', error);
    }
  }
}
