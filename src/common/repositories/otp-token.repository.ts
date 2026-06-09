import { Injectable } from '@nestjs/common';
import { DataSource, MoreThan } from 'typeorm';
import { BaseRepository } from '../base/base.repository';
import { OtpTokenEntity } from '../entities/otp-token.entity';
import { randomStr } from '../helpers';

@Injectable()
export class OtpTokenRepository extends BaseRepository<OtpTokenEntity> {
  constructor(dataSource: DataSource) {
    super(OtpTokenEntity, dataSource);
  }

  async generateOtpToken() {
    for (let i = 0; i < 10; i++) {
      const token = randomStr(6, 'numeric');
      const existingToken = await this.findOne({
        where: { token, is_used: 0, expires_at: MoreThan(new Date()) },
      });
      if (!existingToken) {
        return token;
      }
    }
    throw new Error('Failed to generate unique OTP token after 10 attempts');
  }

  async saveItem(
    userId: string,
    type: 'mail' | 'sms',
    target: string,
    token: string,
    expiresAt: Date,
  ): Promise<OtpTokenEntity> {
    const otpToken = this.create({
      user_id: userId,
      type,
      target,
      token,
      expires_at: expiresAt,
    });
    return await this.save(otpToken);
  }

  async findValidToken(
    userId: string,
    token: string,
  ): Promise<OtpTokenEntity | null> {
    const now = new Date();
    return await this.findOne({
      where: {
        user_id: userId,
        token,
        expires_at: MoreThan(now),
        is_used: 0,
      },
    });
  }
}
