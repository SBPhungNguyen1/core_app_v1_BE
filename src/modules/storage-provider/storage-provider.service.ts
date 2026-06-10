import { Injectable } from '@nestjs/common';
import { StorageProviderListDto } from './dto/storage-provider-list.dto';
import { StorageProviderRepository } from 'src/common/repositories/storage-provider.repository';
import { getPagination, throwError } from 'src/common/helpers';
import { ConfigService } from '@nestjs/config';
import { UserEntity } from 'src/common/entities/user.entity';
import {
  ConfigMinioType,
  StorageProviderEntity,
  StorageProviderType,
} from 'src/common/entities/storage-provider.entity';
import { I18nService } from 'nestjs-i18n';
import { MinioStorageConfig } from 'src/common/storage';

@Injectable()
export class StorageProviderService {
  constructor(
    private readonly storageProviderRepo: StorageProviderRepository,
    private readonly configService: ConfigService,
    private readonly i18n: I18nService,
  ) {}

  getStorageProviderConfig(item: StorageProviderEntity) {
    if (item.type === StorageProviderType.MINIO) {
      return this.getMinioConfig(item);
    } else {
      return this.getGoogleDriveConfig();
    }
  }

  getMinioConfig(item: StorageProviderEntity): MinioStorageConfig {
    const dbConfig = item.config as ConfigMinioType;
    return {
      endpoint: this.configService.get<string>('MINIO_ENDPOINT') || '',
      port: this.configService.get<number>('MINIO_PORT') || undefined,
      use_ssl: this.configService.get<boolean>('MINIO_USE_SSL') || false,
      region: this.configService.get<string>('MINIO_REGION') || '',
      access_key: this.configService.get<string>('MINIO_ACCESS_KEY') || '',
      secret_key: this.configService.get<string>('MINIO_SECRET_KEY') || '',
      bucket_name: this.configService.get<string>('MINIO_BUCKET_NAME') || '',
      prefix: dbConfig.prefix || '',
    };
  }

  getGoogleDriveConfig() {
    return {
      client_id: this.configService.get<string>('GOOGLE_DRIVE_CLIENT_ID') || '',
      client_secret:
        this.configService.get<string>('GOOGLE_DRIVE_CLIENT_SECRET') || '',
      redirect_uri:
        this.configService.get<string>('GOOGLE_DRIVE_REDIRECT_URI') || '',
      refresh_token:
        this.configService.get<string>('GOOGLE_DRIVE_REFRESH_TOKEN') || '',
    };
  }

  async initStorageProviderMinio(user: UserEntity) {
    const existing = await this.storageProviderRepo.findOne({
      where: { type: StorageProviderType.MINIO, created_by: user.id },
    });
    if (!existing) {
      const entity = this.storageProviderRepo.create({
        name: 'MinIO Storage',
        type: StorageProviderType.MINIO,
        config: {
          prefix: user.id,
        },
        status: 1,
        is_default: 1,
        created_by: user.id,
      });
      await this.storageProviderRepo.save(entity);
      return entity;
    }
    return existing;
  }

  async myList(data: StorageProviderListDto, user: UserEntity) {
    const builder = this.storageProviderRepo.getBuilder();
    builder.where('created_by = :created_by', { created_by: user.id });
    if (data.type) {
      builder.andWhere('type = :type', { type: data.type });
    }
    const result = await getPagination(
      builder,
      data.page,
      data.limit,
      data.sort_by,
      data.sort_order,
    );
    return { ...result };
  }

  async getDefaultStorageProvider(user: UserEntity) {
    const defaultProvider = await this.storageProviderRepo.findOne({
      where: { created_by: user.id, is_default: 1 },
    });
    if (defaultProvider) {
      return defaultProvider;
    }
    return this.initStorageProviderMinio(user);
  }

  async findMyOneById(id: string, user: UserEntity) {
    const item = await this.storageProviderRepo.findOne({
      where: { id, created_by: user.id },
    });
    if (!item) {
      return throwError(
        this.i18n.t('index._not_found', {
          args: { field: 'storage_provider' },
        }),
      );
    }
    return item;
  }
}
