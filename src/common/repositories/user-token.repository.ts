import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BaseRepository } from '../base/base.repository';
import { UserTokenEntity } from '../entities/user-token.entity';
import { UserEntity } from '../entities/user.entity';

@Injectable()
export class UserTokenRepository extends BaseRepository<UserTokenEntity> {
  constructor(dataSource: DataSource) {
    super(UserTokenEntity, dataSource);
  }

  async saveItem(
    user: UserEntity,
    deviceId: string,
    token: string,
    tokenExpiresAt: Date,
  ): Promise<UserTokenEntity> {
    const existingToken = await this.findOneBy({
      user: { id: user.id },
      device_id: deviceId,
    });
    if (existingToken) {
      return this.save({
        ...existingToken,
        token,
        expires_at: tokenExpiresAt,
      });
    }
    const userToken = this.create({
      user,
      device_id: deviceId,
      token,
      expires_at: tokenExpiresAt,
    });
    return this.save(userToken);
  }
}
