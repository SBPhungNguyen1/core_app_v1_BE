import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseRepository } from '../base/base.repository';
import { SystemSettingEntity } from '../entities/system-setting.entity';

@Injectable()
export class SystemSettingRepository extends BaseRepository<SystemSettingEntity> {
  constructor(dataSource: DataSource) {
    super(SystemSettingEntity, dataSource);
  }
}
