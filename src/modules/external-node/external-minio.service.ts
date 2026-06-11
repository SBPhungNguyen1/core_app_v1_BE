import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as Minio from 'minio';
import type { BucketItem, BucketItemStat, Tag } from 'minio';
import { Readable } from 'stream';

export interface ExternalMinioAppConfig {
  bucket: string;
  name: string;
}

@Injectable()
export class ExternalMinioService {
  private client: Minio.Client | null = null;

  constructor(private readonly configService: ConfigService) {}

  getAppConfigs(): ExternalMinioAppConfig[] {
    const raw = this.configService.get<string>('EXTERNAL_MINIO_APPS_JSON');
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as Array<{ bucket?: unknown; name?: unknown }>;
    return parsed
      .map((item) => ({
        bucket: String(item.bucket ?? '').trim(),
        name: String(item.name ?? '').trim(),
      }))
      .filter((item) => item.bucket && item.name);
  }

  async *listObjects(bucketName: string): AsyncGenerator<BucketItem> {
    const stream = this.getClient().listObjectsV2(bucketName, '', true);
    for await (const item of stream as Readable) {
      yield item as BucketItem;
    }
  }

  async getObjectTags(bucketName: string, objectKey: string) {
    return this.toTagRecord(
      await this.getClient().getObjectTagging(bucketName, objectKey),
    );
  }

  async statObject(
    bucketName: string,
    objectKey: string,
  ): Promise<BucketItemStat> {
    return this.getClient().statObject(bucketName, objectKey);
  }

  async getObjectStream(bucketName: string, objectKey: string) {
    return this.getClient().getObject(bucketName, objectKey);
  }

  private getClient() {
    if (this.client) {
      return this.client;
    }
    const endpoint = this.configService.getOrThrow<string>(
      'EXTERNAL_MINIO_ENDPOINT',
    );
    const endpointConfig = normalizeMinioEndpointConfig({
      endpoint,
      port: parseNumber(this.configService.get<string>('EXTERNAL_MINIO_PORT')),
      use_ssl: parseBoolean(
        this.configService.get<string>('EXTERNAL_MINIO_USE_SSL'),
      ),
    });
    this.client = new Minio.Client({
      endPoint: endpointConfig.endpoint,
      port: endpointConfig.port,
      useSSL: endpointConfig.use_ssl,
      region: this.configService.get<string>('EXTERNAL_MINIO_REGION'),
      accessKey: this.configService.getOrThrow<string>(
        'EXTERNAL_MINIO_ACCESS_KEY',
      ),
      secretKey: this.configService.getOrThrow<string>(
        'EXTERNAL_MINIO_SECRET_KEY',
      ),
    });
    return this.client;
  }

  private toTagRecord(tags: Tag[]) {
    return Object.fromEntries(tags.map((tag) => [tag.Key, tag.Value]));
  }
}

function normalizeMinioEndpointConfig(config: {
  endpoint: string;
  port?: number;
  use_ssl?: boolean;
}): { endpoint: string; port?: number; use_ssl: boolean } {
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

function parseBoolean(value?: string) {
  if (typeof value === 'undefined') {
    return undefined;
  }
  return value === 'true' || value === '1';
}

function parseNumber(value?: string) {
  if (!value) {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}
