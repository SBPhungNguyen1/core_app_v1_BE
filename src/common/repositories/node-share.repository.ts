import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseRepository } from '../base/base.repository';
import { NodeShareEntity } from '../entities/node-share.entity';

@Injectable()
export class NodeShareRepository extends BaseRepository<NodeShareEntity> {
  constructor(dataSource: DataSource) {
    super(NodeShareEntity, dataSource);
  }
}
