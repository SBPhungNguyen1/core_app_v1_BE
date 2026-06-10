import {
  ConfigGoogleDriveType,
  ConfigMinioType,
  StorageProviderEntity,
  StorageProviderType,
} from '../entities/storage-provider.entity';
import {
  GoogleDriveStorageClient,
  GoogleDriveStorageConfig,
} from './google-drive-storage.client';
import { MinioStorageClient, MinioStorageConfig } from './minio-storage.client';
import { StorageClient } from './storage.types';

export interface StorageClientFactoryOptions {
  minio?: Partial<MinioStorageConfig>;
  googleDrive?: Partial<GoogleDriveStorageConfig>;
}

export function createStorageClient(
  provider: StorageProviderEntity,
  options: StorageClientFactoryOptions = {},
): StorageClient {
  switch (provider.type) {
    case StorageProviderType.MINIO:
      return new MinioStorageClient(
        requireMinioConfig({
          ...options.minio,
          ...(provider.config as ConfigMinioType | null),
        }),
      );
    case StorageProviderType.GOOGLE_DRIVE:
      return new GoogleDriveStorageClient(
        requireGoogleDriveConfig({
          ...options.googleDrive,
          ...(provider.config as ConfigGoogleDriveType | null),
        }),
      );
    default:
      // eslint-disable-next-line @typescript-eslint/restrict-template-expressions
      throw new Error(`Unsupported storage provider type: ${provider.type}`);
  }
}

function requireMinioConfig(
  config: Partial<MinioStorageConfig>,
): MinioStorageConfig {
  assertRequired(config.endpoint, 'MinIO endpoint is required');
  assertRequired(config.access_key, 'MinIO access key is required');
  assertRequired(config.secret_key, 'MinIO secret key is required');
  assertRequired(config.bucket_name, 'MinIO bucket name is required');
  return config as MinioStorageConfig;
}

function requireGoogleDriveConfig(
  config: Partial<GoogleDriveStorageConfig>,
): GoogleDriveStorageConfig {
  assertRequired(config.client_id, 'Google Drive client id is required');
  assertRequired(
    config.client_secret,
    'Google Drive client secret is required',
  );
  assertRequired(config.redirect_uri, 'Google Drive redirect uri is required');
  assertRequired(
    config.refresh_token,
    'Google Drive refresh token is required',
  );
  return config as GoogleDriveStorageConfig;
}

function assertRequired(value: unknown, message: string): asserts value {
  if (value === undefined || value === null || value === '') {
    throw new Error(message);
  }
}
