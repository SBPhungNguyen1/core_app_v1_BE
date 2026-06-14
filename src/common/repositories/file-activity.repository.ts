import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseRepository } from '../base/base.repository';
import { FileActivityEntity } from '../entities/file-activity.entity';

@Injectable()
export class FileActivityRepository extends BaseRepository<FileActivityEntity> {
  constructor(dataSource: DataSource) {
    super(FileActivityEntity, dataSource);
  }
}
