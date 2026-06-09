import { Column, Entity, Generated, Index } from 'typeorm';
import { BaseEntity } from '../base/base.entity';

export type OtpTokenType = 'mail' | 'sms';

@Entity('otp_tokens', { schema: 'public' })
export class OtpTokenEntity extends BaseEntity {
  @Column({ type: 'uuid', primary: true })
  @Generated('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  @Index('idx_otp_tokens_user_id')
  user_id!: string;

  @Column({
    type: 'varchar',
    length: 50,
    comment: 'mail, sms',
    enum: ['mail', 'sms'],
  })
  @Index('idx_otp_tokens_type')
  type!: OtpTokenType;

  @Column({ type: 'varchar', length: 100, comment: 'Target of the OTP token' })
  @Index('idx_otp_tokens_target')
  target!: string;

  @Column({ type: 'varchar', length: 10 })
  @Index('idx_otp_tokens_token')
  token!: string;

  @Column({ type: 'timestamp', nullable: true })
  expires_at!: Date;

  @Column({ type: 'smallint', default: 0 })
  is_used!: number;
}
