/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import { Readable } from 'stream';
import * as Minio from 'minio';
import type { BucketItem } from 'minio';
import { StorageProviderType } from '../entities/storage-provider.entity';
import {
  StorageClient,
  StorageCreateFolderInput,
  StorageCopyNodeInput,
  StorageListInput,
  StorageMetadata,
  StorageMoveNodeInput,
  StorageNodeInfo,
  StorageUploadInput,
} from './storage.types';

export interface MinioStorageConfig {
  endpoint: string;
  port?: number;
  use_ssl?: boolean;
  region?: string;
  access_key: string;
  secret_key: string;
  bucket_name: string;
  prefix?: string;
}

export class MinioStorageClient implements StorageClient {
  readonly providerType = StorageProviderType.MINIO;

  private readonly client: Minio.Client;
  private readonly bucketName: string;
  private readonly region?: string;
  private readonly prefix: string;

  constructor(config: MinioStorageConfig) {
    const endpointConfig = normalizeMinioEndpointConfig(config);
    this.bucketName = config.bucket_name;
    this.region = config.region;
    this.prefix = normalizePrefix(config.prefix);
    this.client = new Minio.Client({
      endPoint: endpointConfig.endpoint,
      port: endpointConfig.port,
      useSSL: endpointConfig.use_ssl,
      accessKey: config.access_key,
      secretKey: config.secret_key,
      region: config.region,
    });
  }

  async ensureReady(): Promise<void> {
    const exists = await this.client.bucketExists(this.bucketName);
    if (!exists) {
      await this.client.makeBucket(this.bucketName, this.region);
    }
  }

  async createFolder(
    input: StorageCreateFolderInput,
  ): Promise<StorageNodeInfo> {
    const key = this.toStorageKey(
      input.key ?? buildPath(input.parentKey, input.name),
    );
    const folderKey = ensureTrailingSlash(key);
    await this.client.putObject(
      this.bucketName,
      folderKey,
      Buffer.alloc(0),
      0,
      toMinioMetadata(input.metadata),
    );
    return {
      key: this.fromStorageKey(folderKey),
      name: input.name,
      type: 'folder',
      size: 0,
      parentKey: input.parentKey,
      metadata: input.metadata,
    };
  }

  async uploadFile(input: StorageUploadInput): Promise<StorageNodeInfo> {
    const key = this.toStorageKey(
      input.key ?? buildPath(input.parentKey, input.name),
    );
    const result = await this.client.putObject(
      this.bucketName,
      key,
      input.body,
      input.size,
      {
        ...toMinioMetadata(input.metadata),
        ...(input.mimeType ? { 'Content-Type': input.mimeType } : {}),
      },
    );
    return {
      key: this.fromStorageKey(key),
      name: input.name,
      type: 'file',
      mimeType: input.mimeType,
      size: input.size,
      checksum: result.etag,
      parentKey: input.parentKey,
      metadata: input.metadata,
    };
  }

  async getFileStream(key: string): Promise<Readable> {
    return this.client.getObject(this.bucketName, this.toStorageKey(key));
  }

  async getNodeInfo(key: string): Promise<StorageNodeInfo> {
    const storageKey = this.toStorageKey(key);
    const stat = await this.client.statObject(this.bucketName, storageKey);
    return {
      key,
      name: getNameFromKey(key),
      type: storageKey.endsWith('/') ? 'folder' : 'file',
      mimeType: stat.metaData?.['content-type'],
      size: stat.size,
      checksum: stat.etag,
      metadata: stat.metaData,
      updatedAt: stat.lastModified,
    };
  }

  async listNodes(input: StorageListInput = {}): Promise<StorageNodeInfo[]> {
    const prefix = this.toStorageKey(input.parentKey ?? '');
    const objects = await streamBucketItems(
      this.client.listObjects(
        this.bucketName,
        prefix,
        input.recursive ?? false,
      ),
    );
    return objects
      .filter((item) => item.name !== undefined)
      .map((item) => this.mapBucketItem(item));
  }

  async deleteNode(key: string): Promise<void> {
    await this.client.removeObject(this.bucketName, this.toStorageKey(key));
  }

  async moveNode(input: StorageMoveNodeInput): Promise<StorageNodeInfo> {
    const sourceKey = this.toStorageKey(input.key);
    const destinationKey = this.toStorageKey(
      buildPath(input.destinationParentKey, input.name),
    );

    if (input.type === 'folder') {
      const sourcePrefix = ensureTrailingSlash(sourceKey);
      const destinationPrefix = ensureTrailingSlash(destinationKey);
      const items = await streamBucketItems(
        this.client.listObjects(this.bucketName, sourcePrefix, true),
      );
      await Promise.all(
        items
          .filter((item) => item.name)
          .map(async (item) => {
            const sourceObject = item.name ?? '';
            const destinationObject = sourceObject.replace(
              sourcePrefix,
              destinationPrefix,
            );
            await this.copyObject(sourceObject, destinationObject);
          }),
      );
      await Promise.all(
        items
          .filter((item) => item.name)
          .map((item) =>
            this.client.removeObject(this.bucketName, item.name ?? ''),
          ),
      );
      return {
        key: this.fromStorageKey(destinationPrefix),
        name: input.name,
        type: 'folder',
        size: 0,
        parentKey: input.destinationParentKey,
      };
    }

    await this.copyObject(sourceKey, destinationKey);
    await this.client.removeObject(this.bucketName, sourceKey);
    const info = await this.getNodeInfo(this.fromStorageKey(destinationKey));
    return {
      ...info,
      name: input.name,
      parentKey: input.destinationParentKey,
    };
  }

  async copyNode(input: StorageCopyNodeInput): Promise<StorageNodeInfo> {
    const sourceKey = this.toStorageKey(input.key);
    const destinationKey = this.toStorageKey(
      buildPath(input.destinationParentKey, input.name),
    );

    if (input.type === 'folder') {
      const destinationPrefix = ensureTrailingSlash(destinationKey);
      await this.client.putObject(
        this.bucketName,
        destinationPrefix,
        Buffer.alloc(0),
        0,
      );
      return {
        key: this.fromStorageKey(destinationPrefix),
        name: input.name,
        type: 'folder',
        size: 0,
        parentKey: input.destinationParentKey,
      };
    }

    await this.copyObject(sourceKey, destinationKey);
    const info = await this.getNodeInfo(this.fromStorageKey(destinationKey));
    return {
      ...info,
      name: input.name,
      parentKey: input.destinationParentKey,
    };
  }

  async getSignedUrl(key: string, expiresInSeconds = 3600): Promise<string> {
    return this.client.presignedGetObject(
      this.bucketName,
      this.toStorageKey(key),
      expiresInSeconds,
    );
  }

  private mapBucketItem(item: BucketItem): StorageNodeInfo {
    const key = this.fromStorageKey(item.name ?? '');
    return {
      key,
      name: getNameFromKey(key),
      type: key.endsWith('/') ? 'folder' : 'file',
      size: item.size,
      checksum: item.etag,
      updatedAt: item.lastModified,
    };
  }

  private toStorageKey(key: string): string {
    return `${this.prefix}${trimLeadingSlash(key)}`;
  }

  private fromStorageKey(key: string): string {
    if (this.prefix && key.startsWith(this.prefix)) {
      return key.slice(this.prefix.length);
    }
    return key;
  }

  private async copyObject(
    sourceObject: string,
    destinationObject: string,
  ): Promise<void> {
    await this.client.copyObject(
      this.bucketName,
      destinationObject,
      `/${this.bucketName}/${sourceObject}`,
    );
  }
}

function streamBucketItems(stream: Readable): Promise<BucketItem[]> {
  return new Promise((resolve, reject) => {
    const items: BucketItem[] = [];
    stream.on('data', (item: BucketItem) => items.push(item));
    stream.on('error', reject);
    stream.on('end', () => resolve(items));
  });
}

function toMinioMetadata(metadata?: StorageMetadata): Record<string, string> {
  if (!metadata) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(metadata)
      .filter(([, value]) => value !== null && value !== undefined)
      .map(([key, value]) => [key, String(value)]),
  );
}

function buildPath(parentKey: string | undefined, name: string): string {
  return [parentKey?.replace(/\/+$/, ''), name].filter(Boolean).join('/');
}

function normalizePrefix(prefix?: string): string {
  if (!prefix) {
    return '';
  }
  return ensureTrailingSlash(trimLeadingSlash(prefix));
}

function normalizeMinioEndpointConfig(config: MinioStorageConfig): {
  endpoint: string;
  port?: number;
  use_ssl: boolean;
} {
  const endpoint = config.endpoint.trim();
  if (!URL.canParse(endpoint)) {
    return {
      endpoint,
      port: config.port || undefined,
      use_ssl: config.use_ssl ?? false,
    };
  }

  const url = new URL(endpoint);
  return {
    endpoint: url.hostname,
    port: config.port || (url.port ? Number(url.port) : undefined),
    use_ssl: url.protocol === 'https:' || (config.use_ssl ?? false),
  };
}

function trimLeadingSlash(value: string): string {
  return value.replace(/^\/+/, '');
}

function ensureTrailingSlash(value: string): string {
  return value.endsWith('/') ? value : `${value}/`;
}

function getNameFromKey(key: string): string {
  const normalized = key.replace(/\/$/, '');
  return normalized.split('/').pop() ?? normalized;
}
