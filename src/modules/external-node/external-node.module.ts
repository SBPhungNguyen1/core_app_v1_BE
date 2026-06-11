import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { TypeOrmModule } from '@nestjs/typeorm';
import { QUEUE_NAME_EXTERNAL_NODE_SYNC } from 'src/common/constants';
import { ExternalAppEntity } from 'src/common/entities/external-app.entity';
import { ExternalNodeEntity } from 'src/common/entities/external-node.entity';
import { ExternalUserAppEntity } from 'src/common/entities/external-user-app.entity';
import { UserEntity } from 'src/common/entities/user.entity';
import { ExternalAppRepository } from 'src/common/repositories/external-app.repository';
import { ExternalNodeRepository } from 'src/common/repositories/external-node.repository';
import { ExternalUserAppRepository } from 'src/common/repositories/external-user-app.repository';
import { UserRepository } from 'src/common/repositories/user.repository';
import { ExternalNodeController } from './external-node.controller';
import { ExternalMinioService } from './external-minio.service';
import { ExternalNodeQueueService } from './external-node-queue.service';
import { ExternalNodeService } from './external-node.service';
import { ExternalNodeScheduleService } from './external-node-schedule.service';
import { ExternalNodeSyncConsumer } from './external-node-sync.consumer';
import { ExternalNodeSyncService } from './external-node-sync.service';

@Module({
  imports: [
    BullModule.registerQueue({ name: QUEUE_NAME_EXTERNAL_NODE_SYNC }),
    TypeOrmModule.forFeature([
      ExternalAppEntity,
      ExternalNodeEntity,
      ExternalUserAppEntity,
      UserEntity,
    ]),
  ],
  controllers: [ExternalNodeController],
  providers: [
    ExternalMinioService,
    ExternalNodeService,
    ExternalNodeSyncService,
    ExternalNodeQueueService,
    ExternalNodeScheduleService,
    ExternalNodeSyncConsumer,
    ExternalAppRepository,
    ExternalNodeRepository,
    ExternalUserAppRepository,
    UserRepository,
  ],
  exports: [ExternalNodeSyncService, ExternalNodeQueueService],
})
export class ExternalNodeModule {}
