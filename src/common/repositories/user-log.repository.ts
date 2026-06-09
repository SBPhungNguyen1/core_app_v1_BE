import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseRepository } from '../base/base.repository';
import { UserLogEntity } from '../entities/user-log.entity';

@Injectable()
export class UserLogRepository extends BaseRepository<UserLogEntity> {
  constructor(dataSource: DataSource) {
    super(UserLogEntity, dataSource);
  }

  // async createLog(
  //   name: string,
  //   action: string,
  //   description: Record<string, any>,
  //   opts?: { created_by?: string },
  // ) {
  //   const log = this.create({
  //     name,
  //     action,
  //     description,
  //     created_by: opts?.created_by,
  //   });
  //   return this.save(log);
  // }
}
