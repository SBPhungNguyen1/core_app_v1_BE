import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseRepository } from '../base/base.repository';
import { UserEntity } from '../entities/user.entity';

@Injectable()
export class UserRepository extends BaseRepository<UserEntity> {
  constructor(dataSource: DataSource) {
    super(UserEntity, dataSource);
  }

  async findOneByEmail(email: string): Promise<UserEntity | null> {
    return this.findOneBy({ email });
  }

  async findOneByUsername(
    username: string,
    options?: { selectPassword?: boolean },
  ): Promise<UserEntity | null> {
    const builder = this.createQueryBuilder('user');
    builder.where('user.username = :username', { username });
    if (options?.selectPassword) {
      builder.addSelect('user.password');
    }
    return builder.getOne();
  }
}
