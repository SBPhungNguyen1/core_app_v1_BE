import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { isEnabledEnvValue } from 'src/common/helpers';
import { NodeService } from './node.service';

@Injectable()
export class NodeTaskService {
  constructor(
    private readonly nodeService: NodeService,
    private readonly configService: ConfigService,
  ) {}

  private readonly logger = new Logger(NodeTaskService.name);

  @Cron('0 0 1 * * *', { waitForCompletion: true }) // This will run at 1:00 AM every day
  async cleanDeletedNodes() {
    if (!isEnabledEnvValue(this.configService.get('ENABLE_CRON'))) {
      this.logger.debug('Clean deleted nodes cron is disabled');
      return;
    }
    try {
      await this.nodeService.cleanDeletedNodes();
      this.logger.log('Deleted nodes cleaned successfully');
    } catch (error) {
      this.logger.error('Error cleaning deleted nodes', error);
    }
  }
}
