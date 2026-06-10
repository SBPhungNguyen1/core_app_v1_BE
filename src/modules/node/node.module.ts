import { Module } from '@nestjs/common';
import { NodeController } from './node.controller';
import { NodeService } from './node.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NodeEntity } from 'src/common/entities/node.entity';
import { NodeRepository } from 'src/common/repositories/node.repository';
import { StorageProviderModule } from '../storage-provider/storage-provider.module';

@Module({
  imports: [StorageProviderModule, TypeOrmModule.forFeature([NodeEntity])],
  controllers: [NodeController],
  providers: [NodeService, NodeRepository],
  exports: [NodeService],
})
export class NodeModule {}
