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
import type { NodeType } from './node.entity';

export type FileActivityAction =
  | 'create_folder'
  | 'upload'
  | 'copy'
  | 'move'
  | 'delete'
  | 'share_grant'
  | 'share_revoke';

@Entity('file_activities', { schema: 'public' })
export class FileActivityEntity extends BaseEntity {
  @Column({ type: 'uuid', primary: true })
  @Generated('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  @Index('idx_file_activities_node_id')
  node_id!: string;

  @ManyToOne(() => NodeEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'node_id' })
  node!: NodeEntity;

  @Column({ type: 'varchar', length: 50 })
  @Index('idx_file_activities_action')
  action!: FileActivityAction;

  @Column({ type: 'uuid' })
  @Index('idx_file_activities_actor_user_id')
  actor_user_id!: string;

  @Column({ type: 'varchar', length: 255 })
  node_name!: string;

  @Column({ type: 'varchar', length: 50 })
  node_type!: NodeType;

  @Column({ type: 'uuid', nullable: true })
  @Index('idx_file_activities_parent_id')
  parent_id!: string | null;

  @Column({ type: 'uuid', nullable: true })
  @Index('idx_file_activities_storage_provider_id')
  storage_provider_id!: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata!: Record<string, any> | null;
}
