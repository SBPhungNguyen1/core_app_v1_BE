import { Column, Entity, Generated, Index, OneToMany } from 'typeorm';
import { BaseEntity } from '../base/base.entity';
import { NodeEntity } from './node.entity';

export enum StorageProviderType {
  MINIO = 'minio',
  GOOGLE_DRIVE = 'google_drive',
}

export type ConfigMinioType = {
  endpoint?: string;
  port?: number;
  use_ssl?: boolean;
  region?: string;
  access_key?: string;
  secret_key?: string;
  bucket_name?: string;
  prefix?: string;
};

export type ConfigGoogleDriveType = {
  client_id: string;
  client_secret: string;
  redirect_uri: string;
  refresh_token: string;
  root_folder_id?: string;
};

@Entity('storage_providers', { schema: 'public' })
export class StorageProviderEntity extends BaseEntity {
  @Column({ type: 'uuid', primary: true })
  @Generated('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 255 })
  name!: string;

  @Column({ type: 'varchar', length: 50 })
  @Index('idx_storage_providers_type')
  type!: StorageProviderType;

  @Column({ type: 'jsonb', nullable: true })
  config!: ConfigMinioType | ConfigGoogleDriveType | null;

  @Column({ type: 'smallint', default: 0 })
  status!: number;

  @Column({ type: 'smallint', default: 0 })
  is_default!: number;

  @OneToMany(() => NodeEntity, (node) => node.storage_provider)
  nodes!: NodeEntity[];
}
