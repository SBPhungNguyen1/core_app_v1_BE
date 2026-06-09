import {
  Column,
  Entity,
  Generated,
  Index,
  JoinColumn,
  ManyToOne,
} from 'typeorm';
import { BaseEntity } from '../base/base.entity';
import { UserEntity } from './user.entity';

@Entity('user_tokens', { schema: 'public' })
export class UserTokenEntity extends BaseEntity {
  @Column({ type: 'uuid', primary: true })
  @Generated('uuid')
  id!: string;

  @ManyToOne(() => UserEntity, (user) => user.tokens, { onDelete: 'CASCADE' })
  @Index('idx_user_tokens_user_id')
  @JoinColumn({ name: 'user_id' })
  user!: UserEntity;

  @Column({ type: 'varchar', length: 100 })
  @Index('idx_user_tokens_device_id')
  device_id!: string;

  @Column({ type: 'text', nullable: true })
  token!: string;

  @Column({ type: 'timestamp', nullable: true })
  expires_at!: Date;
}
