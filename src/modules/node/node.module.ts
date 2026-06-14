import { Module } from '@nestjs/common';
import { NodeController } from './node.controller';
import { NodeService } from './node.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NodeEntity } from 'src/common/entities/node.entity';
import { NodeRepository } from 'src/common/repositories/node.repository';
import { StorageProviderModule } from '../storage-provider/storage-provider.module';
import { NodeTaskService } from './node-task.service';
import { SpiceDbModule } from 'src/spicedb/spicedb.module';
import { FileActivityModule } from '../file-activity/file-activity.module';

@Module({
  imports: [
    StorageProviderModule,
    SpiceDbModule,
    FileActivityModule,
    TypeOrmModule.forFeature([NodeEntity]),
  ],
  controllers: [NodeController],
  providers: [NodeService, NodeRepository, NodeTaskService],
  exports: [NodeService],
})
export class NodeModule {}
