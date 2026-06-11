import {
  Column,
  Entity,
  Generated,
  Index,
  JoinColumn,
  ManyToOne,
} from 'typeorm';
import { BaseEntity } from '../base/base.entity';
import { NodeEntity } from './node.entity';

export type NodeShareRole = 'owner' | 'viewer' | 'editor';

@Entity('node_shares', { schema: 'public' })
export class NodeShareEntity extends BaseEntity {
  @Column({ type: 'uuid', primary: true })
  @Generated('uuid')
  id!: string;

  @ManyToOne(() => NodeEntity, (node) => node.shares, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'node_id' })
  @Index('idx_node_shares_node_id')
  node!: NodeEntity;

  @Column({ type: 'uuid' })
  @Index('idx_node_shares_user_id')
  owner_user_id!: string;

  @Column({ type: 'uuid' })
  @Index('idx_node_shares_share_with_user_id')
  share_with_user_id!: string;

  @Column({ type: 'varchar', length: 50 })
  role!: NodeShareRole;

  @Column({ type: 'varchar', length: 50 })
  status!: string;

  @Column({ type: 'uuid', nullable: true })
  revoked_by!: string | null;

  @Column({ type: 'timestamp', nullable: true })
  revoked_at!: Date | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata!: Record<string, any> | null;
}
