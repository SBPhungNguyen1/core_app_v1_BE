import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseRepository } from '../base/base.repository';
import { MasterCategoryEntity } from '../entities/master-category.entity';

@Injectable()
export class MasterCategoryRepository extends BaseRepository<MasterCategoryEntity> {
  constructor(dataSource: DataSource) {
    super(MasterCategoryEntity, dataSource);
  }
}
