import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseRepository } from '../base/base.repository';
import { NodeEntity } from '../entities/node.entity';

@Injectable()
export class NodeRepository extends BaseRepository<NodeEntity> {
  constructor(dataSource: DataSource) {
    super(NodeEntity, dataSource);
  }
}
