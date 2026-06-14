import { Module } from '@nestjs/common';
import { NodeShareController } from './node-share.controller';
import { NodeShareService } from './node-share.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NodeShareEntity } from 'src/common/entities/node-share.entity';
import { NodeEntity } from 'src/common/entities/node.entity';
import { UserEntity } from 'src/common/entities/user.entity';
import { NodeModule } from '../node/node.module';
import { NodeShareRepository } from 'src/common/repositories/node-share.repository';
import { NodeRepository } from 'src/common/repositories/node.repository';
import { UserRepository } from 'src/common/repositories/user.repository';
import { SpiceDbModule } from 'src/spicedb/spicedb.module';
import { FileActivityModule } from '../file-activity/file-activity.module';

@Module({
  imports: [
    NodeModule,
    SpiceDbModule,
    FileActivityModule,
    TypeOrmModule.forFeature([NodeEntity, NodeShareEntity, UserEntity]),
  ],
  controllers: [NodeShareController],
  providers: [
    NodeShareService,
    NodeRepository,
    NodeShareRepository,
    UserRepository,
  ],
  exports: [NodeShareService],
})
export class NodeShareModule {}
