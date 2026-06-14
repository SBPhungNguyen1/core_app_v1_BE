import { Module } from '@nestjs/common';
import { FileActivityController } from './file-activity.controller';
import { FileActivityService } from './file-activity.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FileActivityEntity } from 'src/common/entities/file-activity.entity';
import { NodeEntity } from 'src/common/entities/node.entity';
import { FileActivityRepository } from 'src/common/repositories/file-activity.repository';
import { NodeRepository } from 'src/common/repositories/node.repository';
import { SpiceDbModule } from 'src/spicedb/spicedb.module';

@Module({
  imports: [
    SpiceDbModule,
    TypeOrmModule.forFeature([FileActivityEntity, NodeEntity]),
  ],
  controllers: [FileActivityController],
  providers: [FileActivityService, FileActivityRepository, NodeRepository],
  exports: [FileActivityService],
})
export class FileActivityModule {}
