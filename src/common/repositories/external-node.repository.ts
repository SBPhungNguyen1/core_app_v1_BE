import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseRepository } from '../base/base.repository';
import { ExternalNodeEntity } from '../entities/external-node.entity';

@Injectable()
export class ExternalNodeRepository extends BaseRepository<ExternalNodeEntity> {
  constructor(dataSource: DataSource) {
    super(ExternalNodeEntity, dataSource);
  }
}
