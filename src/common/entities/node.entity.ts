import {
  Column,
  Entity,
  Generated,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
} from 'typeorm';
import { BaseEntity } from '../base/base.entity';
import type { StorageMetadata } from '../storage';
import { StorageProviderEntity } from './storage-provider.entity';
import { NodeShareEntity } from './node-share.entity';

export type NodeType = 'folder' | 'file';

@Entity('nodes', { schema: 'public' })
export class NodeEntity extends BaseEntity {
  @Column({ type: 'uuid', primary: true })
  @Generated('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 50, enum: ['folder', 'file'] })
  @Index('idx_nodes_type')
  type!: NodeType;

  @Column({ type: 'varchar', length: 255 })
  name!: string;

  @Column({ type: 'varchar', length: 50 })
  extension!: string;

  @Column({ type: 'varchar', length: 255 })
  mime_type!: string;

  @Column({ type: 'bigint', default: 0 })
  size!: number;

  @Column({ type: 'text', nullable: true })
  storage_key!: string | null;

  @Column({ type: 'jsonb', nullable: true })
  storage_metadata!: StorageMetadata | null;

  @Column({ type: 'ltree', nullable: true })
  @Index('idx_nodes_path_gist', { synchronize: false })
  path!: string | null;

  @Column({ type: 'int', default: 0 })
  depth!: number;

  @Column({ type: 'varchar', length: 255, nullable: true })
  checksum!: string | null;

  @Column({ type: 'smallint', default: 0 })
  is_root!: number;

  @Column({ type: 'smallint', default: 0 })
  @Index('idx_nodes_is_deleted')
  is_deleted!: number;

  @Column({ type: 'uuid', nullable: true })
  deleted_by!: string | null;

  @Column({ type: 'timestamp', nullable: true })
  deleted_at!: Date | null;

  @ManyToOne(() => NodeEntity, (node) => node.children, { nullable: true })
  @JoinColumn({ name: 'parent_id' })
  @Index('idx_nodes_parent_id')
  parent!: NodeEntity | null;

  @OneToMany(() => NodeEntity, (node) => node.parent)
  children!: NodeEntity[];

  @ManyToOne(() => StorageProviderEntity, { nullable: true })
  @JoinColumn({ name: 'storage_provider_id' })
  @Index('idx_nodes_storage_provider_id')
  storage_provider!: StorageProviderEntity | null;

  @OneToMany(() => NodeShareEntity, (share) => share.node)
  shares!: NodeShareEntity[];
}
