/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/no-unsafe-return */
import { Injectable, Logger } from '@nestjs/common';
import * as path from 'path';
import { randomUUID } from 'crypto';
import type { BucketItem, BucketItemStat } from 'minio';
import { DataSource, EntityManager } from 'typeorm';
import { UserRepository } from 'src/common/repositories/user.repository';
import { ExternalAppRepository } from 'src/common/repositories/external-app.repository';
import { ExternalNodeRepository } from 'src/common/repositories/external-node.repository';
import { ExternalUserAppRepository } from 'src/common/repositories/external-user-app.repository';
import { ExternalAppEntity } from 'src/common/entities/external-app.entity';
import { ExternalNodeEntity } from 'src/common/entities/external-node.entity';
import { ExternalUserAppEntity } from 'src/common/entities/external-user-app.entity';
import {
  ExternalMinioAppConfig,
  ExternalMinioService,
} from './external-minio.service';
import {
  EXTERNAL_NODE_ACTIVE_STATUS,
  EXTERNAL_NODE_INACTIVE_STATUS,
} from './external-node.constants';
import type { ExternalNodeSyncEventJobData } from './external-node-queue.service';

interface SyncBucketOptions {
  userId?: string;
}

interface ExternalObjectInput {
  bucketName: string;
  objectKey: string;
  object?: BucketItem;
  stat: BucketItemStat;
  tags: Record<string, string>;
  syncRunId: string;
  syncedAt: Date;
}

export interface ExternalNodeSyncResult {
  scanned: number;
  synced: number;
  skipped: number;
  inactivated: number;
}

@Injectable()
export class ExternalNodeSyncService {
  private readonly logger = new Logger(ExternalNodeSyncService.name);

  constructor(
    private readonly externalMinioService: ExternalMinioService,
    private readonly externalAppRepo: ExternalAppRepository,
    private readonly externalNodeRepo: ExternalNodeRepository,
    private readonly externalUserAppRepo: ExternalUserAppRepository,
    private readonly userRepo: UserRepository,
    private readonly dataSource: DataSource,
  ) {}

  async syncAll(): Promise<ExternalNodeSyncResult> {
    return this.syncConfiguredBuckets();
  }

  async syncUser(userId: string): Promise<ExternalNodeSyncResult> {
    if (!(await this.userExists(userId))) {
      return this.emptyResult();
    }
    return this.syncConfiguredBuckets({ userId });
  }

  async syncEvent(
    data: ExternalNodeSyncEventJobData,
  ): Promise<ExternalNodeSyncResult> {
    if (data.eventName.startsWith('s3:ObjectCreated:')) {
      return this.syncCreatedOrUpdatedObject(data.bucket, data.objectKey);
    }
    if (data.eventName.startsWith('s3:ObjectRemoved:')) {
      return this.syncRemovedObject(data.bucket, data.objectKey);
    }
    this.logger.warn(
      `Skipped unsupported external node event ${data.eventName}`,
    );
    return { ...this.emptyResult(), skipped: 1 };
  }

  private async syncConfiguredBuckets(options: SyncBucketOptions = {}) {
    const result = this.emptyResult();
    for (const appConfig of this.externalMinioService.getAppConfigs()) {
      const bucketResult = await this.syncBucket(appConfig, options);
      result.scanned += bucketResult.scanned;
      result.synced += bucketResult.synced;
      result.skipped += bucketResult.skipped;
      result.inactivated += bucketResult.inactivated;
    }
    return result;
  }

  private async syncBucket(
    appConfig: ExternalMinioAppConfig,
    options: SyncBucketOptions,
  ): Promise<ExternalNodeSyncResult> {
    const result = this.emptyResult();
    const syncRunId = randomUUID();
    const syncedAt = new Date();
    const userExistsCache = new Map<string, boolean>();
    const existingBucketApp = await this.externalAppRepo.findOne({
      where: { bucket_name: appConfig.bucket },
    });
    let bucketAppId = existingBucketApp?.id ?? null;

    for await (const object of this.externalMinioService.listObjects(
      appConfig.bucket,
    )) {
      result.scanned++;
      if (!object.name || object.name.endsWith('/')) {
        result.skipped++;
        continue;
      }

      const tags = await this.externalMinioService.getObjectTags(
        appConfig.bucket,
        object.name,
      );
      const appId = tags.app_id;
      const userId = tags.user_id;
      if (!isUuid(appId) || !isUuid(userId)) {
        result.skipped++;
        continue;
      }
      if (options.userId && userId !== options.userId) {
        result.skipped++;
        continue;
      }
      if (!(await this.userExistsCached(userId, userExistsCache))) {
        result.skipped++;
        continue;
      }
      if (bucketAppId && bucketAppId !== appId) {
        this.logger.warn(
          `Skipped external object ${object.name}: bucket ${appConfig.bucket} has conflicting app_id ${appId}`,
        );
        result.skipped++;
        continue;
      }
      bucketAppId = appId;

      const stat = await this.externalMinioService.statObject(
        appConfig.bucket,
        object.name,
      );
      const synced = await this.upsertObjectFromMinio({
        bucketName: appConfig.bucket,
        objectKey: object.name,
        object,
        stat,
        tags,
        syncRunId,
        syncedAt,
      });
      if (synced) {
        result.synced++;
      } else {
        result.skipped++;
      }
    }

    result.inactivated = await this.markStaleNodesInactive(
      appConfig.bucket,
      syncRunId,
      syncedAt,
      options.userId,
    );
    await this.refreshBucketUserApps(
      appConfig.bucket,
      syncedAt,
      options.userId,
    );
    return result;
  }

  private async syncCreatedOrUpdatedObject(
    bucketName: string,
    objectKey: string,
  ) {
    const result = this.emptyResult();
    if (
      !this.getAppConfig(bucketName) ||
      !objectKey ||
      objectKey.endsWith('/')
    ) {
      return { ...result, skipped: 1 };
    }

    const tags = await this.externalMinioService.getObjectTags(
      bucketName,
      objectKey,
    );
    const appId = tags.app_id;
    const userId = tags.user_id;
    if (!isUuid(appId) || !isUuid(userId) || !(await this.userExists(userId))) {
      const invalidated = await this.inactivateObjectFileRows(
        bucketName,
        objectKey,
        new Date(),
      );
      for (const affectedUserId of invalidated.userIds) {
        await this.refreshBucketUserApps(
          bucketName,
          invalidated.inactiveAt,
          affectedUserId,
        );
      }
      return {
        ...result,
        scanned: 1,
        skipped: 1,
        inactivated: invalidated.count,
      };
    }

    const stat = await this.externalMinioService.statObject(
      bucketName,
      objectKey,
    );
    const syncedAt = new Date();
    const synced = await this.upsertObjectFromMinio({
      bucketName,
      objectKey,
      stat,
      tags,
      syncRunId: randomUUID(),
      syncedAt,
    });
    if (!synced) {
      return { ...result, scanned: 1, skipped: 1 };
    }
    const invalidated = await this.inactivateObjectFileRows(
      bucketName,
      objectKey,
      syncedAt,
      { appId, userId },
    );
    for (const affectedUserId of invalidated.userIds) {
      await this.refreshBucketUserApps(bucketName, syncedAt, affectedUserId);
    }
    await this.refreshBucketUserApps(bucketName, syncedAt, userId);
    return {
      ...result,
      scanned: 1,
      synced: 1,
      inactivated: invalidated.count,
    };
  }

  private async syncRemovedObject(bucketName: string, objectKey: string) {
    const result = this.emptyResult();
    if (
      !this.getAppConfig(bucketName) ||
      !objectKey ||
      objectKey.endsWith('/')
    ) {
      return { ...result, skipped: 1 };
    }

    const items = await this.externalNodeRepo.find({
      where: {
        bucket_name: bucketName,
        object_key: objectKey,
        type: 'file',
        status: EXTERNAL_NODE_ACTIVE_STATUS,
      },
      relations: { parent: true, app: true },
    });
    if (items.length === 0) {
      return { ...result, scanned: 1, skipped: 1 };
    }

    const inactiveAt = new Date();
    const affectedUserIds = new Set<string>();
    for (const item of items) {
      item.status = EXTERNAL_NODE_INACTIVE_STATUS;
      item.inactive_at = inactiveAt;
      item.updated_by = undefined;
      affectedUserIds.add(item.user_id);
      await this.externalNodeRepo.save(item);
      result.inactivated++;
    }
    for (const userId of affectedUserIds) {
      result.inactivated += await this.pruneEmptyFolders(bucketName, userId);
      await this.refreshBucketUserApps(bucketName, inactiveAt, userId);
    }
    result.scanned = 1;
    return result;
  }

  private async upsertObjectFromMinio(input: ExternalObjectInput) {
    const appConfig = this.getAppConfig(input.bucketName);
    const appId = input.tags.app_id;
    const userId = input.tags.user_id;
    if (!appConfig || !isUuid(appId) || !isUuid(userId)) {
      return false;
    }
    if (!(await this.userExists(userId))) {
      return false;
    }
    return this.dataSource.transaction(async (manager) => {
      const existingBucketApp = await manager
        .getRepository(ExternalAppEntity)
        .findOne({
          where: { bucket_name: input.bucketName },
        });
      if (existingBucketApp && existingBucketApp.id !== appId) {
        this.logger.warn(
          `Skipped external object ${input.objectKey}: bucket ${input.bucketName} has conflicting app_id ${appId}`,
        );
        return false;
      }

      const app = await this.upsertApp(
        appId,
        appConfig,
        input.syncedAt,
        manager,
      );
      if (!app) {
        return false;
      }
      const parent = await this.ensureVirtualFolders(
        {
          app,
          userId,
          bucketName: input.bucketName,
          objectKey: input.objectKey,
          syncRunId: input.syncRunId,
          syncedAt: input.syncedAt,
        },
        manager,
      );
      await this.upsertFileNode({ ...input, app, userId, parent }, manager);
      return true;
    });
  }

  private async upsertApp(
    appId: string,
    appConfig: ExternalMinioAppConfig,
    syncedAt: Date,
    manager?: EntityManager,
  ) {
    const appRepo = manager
      ? manager.getRepository(ExternalAppEntity)
      : this.externalAppRepo;
    const existing = await appRepo.findOne({
      where: { id: appId },
    });
    if (existing && existing.bucket_name !== appConfig.bucket) {
      this.logger.warn(
        `Skipped external app ${appId}: existing bucket ${existing.bucket_name} conflicts with ${appConfig.bucket}`,
      );
      return null;
    }
    const app =
      existing ??
      appRepo.create({
        id: appId,
        bucket_name: appConfig.bucket,
        created_by: undefined,
      });
    app.name = appConfig.name;
    app.bucket_name = appConfig.bucket;
    app.status = EXTERNAL_NODE_ACTIVE_STATUS;
    app.last_synced_at = syncedAt;
    return appRepo.save(app);
  }

  private async ensureVirtualFolders(
    input: {
      app: ExternalAppEntity;
      userId: string;
      bucketName: string;
      objectKey: string;
      syncRunId: string;
      syncedAt: Date;
    },
    manager?: EntityManager,
  ) {
    const nodeRepo = manager
      ? manager.getRepository(ExternalNodeEntity)
      : this.externalNodeRepo;
    const segments = input.objectKey.split('/').filter(Boolean);
    const folderSegments = segments.slice(0, -1);
    let parent: ExternalNodeEntity | null = null;
    let prefix = '';
    for (const segment of folderSegments) {
      prefix += `${segment}/`;
      let folder =
        (await nodeRepo.findOne({
          where: {
            bucket_name: input.bucketName,
            object_key: prefix,
            user_id: input.userId,
          },
          relations: { app: true, parent: true },
        })) ?? nodeRepo.create({ created_by: undefined });

      folder.type = 'folder';
      folder.app = input.app;
      folder.user_id = input.userId;
      folder.bucket_name = input.bucketName;
      folder.object_key = prefix;
      folder.name = segment;
      folder.extension = '';
      folder.mime_type = '';
      folder.size = 0;
      folder.checksum = null;
      folder.source_last_modified_at = null;
      folder.tags = null;
      folder.metadata = null;
      folder.status = EXTERNAL_NODE_ACTIVE_STATUS;
      folder.sync_run_id = input.syncRunId;
      folder.last_synced_at = input.syncedAt;
      folder.inactive_at = null;
      folder.parent = parent;
      folder.depth = parent ? parent.depth + 1 : 0;
      folder.updated_by = undefined;
      folder = await this.saveNodeWithPath(folder, parent, manager);
      parent = folder;
    }
    return parent;
  }

  private async upsertFileNode(
    input: ExternalObjectInput & {
      app: ExternalAppEntity;
      userId: string;
      parent: ExternalNodeEntity | null;
    },
    manager?: EntityManager,
  ) {
    const nodeRepo = manager
      ? manager.getRepository(ExternalNodeEntity)
      : this.externalNodeRepo;
    const item =
      (await nodeRepo.findOne({
        where: {
          bucket_name: input.bucketName,
          object_key: input.objectKey,
          user_id: input.userId,
        },
        relations: { app: true, parent: true },
      })) ?? nodeRepo.create({ created_by: undefined });

    item.type = 'file';
    item.app = input.app;
    item.user_id = input.userId;
    item.bucket_name = input.bucketName;
    item.object_key = input.objectKey;
    item.name = getNameFromKey(input.objectKey);
    item.extension = getExtension(item.name);
    item.mime_type = getContentType(input.stat);
    item.size = Number(input.stat.size ?? input.object?.size ?? 0);
    item.checksum = input.stat.etag ?? input.object?.etag ?? null;
    item.source_last_modified_at =
      input.stat.lastModified ?? input.object?.lastModified ?? null;
    item.tags = input.tags;
    item.metadata = input.stat.metaData ?? null;
    item.status = EXTERNAL_NODE_ACTIVE_STATUS;
    item.sync_run_id = input.syncRunId;
    item.last_synced_at = input.syncedAt;
    item.inactive_at = null;
    item.parent = input.parent;
    item.depth = input.parent ? input.parent.depth + 1 : 0;
    item.updated_by = undefined;
    return this.saveNodeWithPath(item, input.parent, manager);
  }

  private async saveNodeWithPath(
    item: ExternalNodeEntity,
    parent: ExternalNodeEntity | null,
    manager?: EntityManager,
  ) {
    const nodeRepo = manager
      ? manager.getRepository(ExternalNodeEntity)
      : this.externalNodeRepo;
    const saved = await nodeRepo.save(item);
    saved.path = this.buildNodePath(saved, parent);
    return nodeRepo.save(saved);
  }

  private async markStaleNodesInactive(
    bucketName: string,
    syncRunId: string,
    inactiveAt: Date,
    userId?: string,
  ) {
    const builder = this.externalNodeRepo
      .createQueryBuilder()
      .update(ExternalNodeEntity)
      .set({
        status: EXTERNAL_NODE_INACTIVE_STATUS,
        inactive_at: inactiveAt,
      })
      .where('bucket_name = :bucket_name', { bucket_name: bucketName })
      .andWhere('status = :status', { status: EXTERNAL_NODE_ACTIVE_STATUS })
      .andWhere('(sync_run_id IS NULL OR sync_run_id != :sync_run_id)', {
        sync_run_id: syncRunId,
      });
    if (userId) {
      builder.andWhere('user_id = :user_id', { user_id: userId });
    }
    const updateResult = await builder.execute();
    return updateResult.affected ?? 0;
  }

  private async refreshBucketUserApps(
    bucketName: string,
    syncedAt: Date,
    userId?: string,
  ) {
    await this.dataSource.transaction(async (manager) => {
      const rows = await this.getActiveFileCounts(bucketName, userId, manager);
      const existingItems = await this.getExistingUserApps(
        bucketName,
        userId,
        manager,
      );
      const activeKeys = new Set<string>();
      const userAppRepo = manager.getRepository(ExternalUserAppEntity);

      for (const row of rows) {
        const app = await manager.getRepository(ExternalAppEntity).findOne({
          where: { id: row.app_id },
        });
        if (!app) {
          continue;
        }
        const key = this.buildUserAppKey(row.user_id, row.app_id);
        activeKeys.add(key);
        await userAppRepo.upsert(
          {
            user_id: row.user_id,
            app_id: row.app_id,
            app,
            active_file_count: Number(row.active_file_count),
            status: EXTERNAL_NODE_ACTIVE_STATUS,
            last_synced_at: syncedAt,
            inactive_at: null,
            updated_by: undefined,
            created_by: undefined,
          },
          ['user_id', 'app_id'],
        );
      }

      for (const item of existingItems) {
        const key = this.buildUserAppKey(item.user_id, item.app_id);
        if (
          activeKeys.has(key) ||
          item.status !== EXTERNAL_NODE_ACTIVE_STATUS
        ) {
          continue;
        }
        item.active_file_count = 0;
        item.status = EXTERNAL_NODE_INACTIVE_STATUS;
        item.inactive_at = syncedAt;
        item.updated_by = undefined;
        await userAppRepo.save(item);
      }
    });
  }

  private async getActiveFileCounts(
    bucketName: string,
    userId?: string,
    manager?: EntityManager,
  ) {
    const builder = (
      manager
        ? manager.getRepository(ExternalNodeEntity).createQueryBuilder('node')
        : this.externalNodeRepo.getBuilder('node')
    )
      .select('node.user_id', 'user_id')
      .addSelect('node.app_id', 'app_id')
      .addSelect('COUNT(node.id)', 'active_file_count')
      .where('node.bucket_name = :bucket_name', { bucket_name: bucketName })
      .andWhere('node.type = :type', { type: 'file' })
      .andWhere('node.status = :status', {
        status: EXTERNAL_NODE_ACTIVE_STATUS,
      })
      .groupBy('node.user_id')
      .addGroupBy('node.app_id');
    if (userId) {
      builder.andWhere('node.user_id = :user_id', { user_id: userId });
    }
    return builder.getRawMany<{
      user_id: string;
      app_id: string;
      active_file_count: string;
    }>();
  }

  private async getExistingUserApps(
    bucketName: string,
    userId?: string,
    manager?: EntityManager,
  ) {
    const builder = (
      manager
        ? manager
            .getRepository(ExternalUserAppEntity)
            .createQueryBuilder('membership')
        : this.externalUserAppRepo.getBuilder('membership')
    )
      .leftJoinAndSelect('membership.app', 'app')
      .where('app.bucket_name = :bucket_name', { bucket_name: bucketName });
    if (userId) {
      builder.andWhere('membership.user_id = :user_id', { user_id: userId });
    }
    return builder.getMany();
  }

  private async pruneEmptyFolders(bucketName: string, userId: string) {
    let inactivated = 0;
    const folders = await this.externalNodeRepo.find({
      where: {
        bucket_name: bucketName,
        user_id: userId,
        type: 'folder',
        status: EXTERNAL_NODE_ACTIVE_STATUS,
      },
      relations: { parent: true, app: true },
      order: { depth: 'DESC' },
    });
    for (const folder of folders) {
      const hasActiveChild = await this.externalNodeRepo.exists({
        where: {
          parent: { id: folder.id },
          status: EXTERNAL_NODE_ACTIVE_STATUS,
        },
      });
      if (hasActiveChild) {
        continue;
      }
      folder.status = EXTERNAL_NODE_INACTIVE_STATUS;
      folder.inactive_at = new Date();
      folder.updated_by = undefined;
      await this.externalNodeRepo.save(folder);
      inactivated++;
    }
    return inactivated;
  }

  private async inactivateObjectFileRows(
    bucketName: string,
    objectKey: string,
    inactiveAt: Date,
    keep?: { appId: string; userId: string },
  ) {
    let count = 0;
    const userIds = new Set<string>();
    const items = await this.externalNodeRepo.find({
      where: {
        bucket_name: bucketName,
        object_key: objectKey,
        type: 'file',
        status: EXTERNAL_NODE_ACTIVE_STATUS,
      },
      relations: { parent: true, app: true },
    });

    for (const item of items) {
      if (keep && item.user_id === keep.userId && item.app?.id === keep.appId) {
        continue;
      }
      item.status = EXTERNAL_NODE_INACTIVE_STATUS;
      item.inactive_at = inactiveAt;
      item.updated_by = undefined;
      userIds.add(item.user_id);
      await this.externalNodeRepo.save(item);
      count++;
    }

    for (const userId of userIds) {
      count += await this.pruneEmptyFolders(bucketName, userId);
    }

    return { count, inactiveAt, userIds };
  }

  private getAppConfig(bucketName: string) {
    return this.externalMinioService
      .getAppConfigs()
      .find((item) => item.bucket === bucketName);
  }

  private buildNodePath(
    item: ExternalNodeEntity,
    parent: ExternalNodeEntity | null,
  ) {
    const label = item.id.replace(/-/g, '_');
    return parent?.path ? `${parent.path}.${label}` : label;
  }

  private buildUserAppKey(userId: string, appId: string) {
    return `${userId}:${appId}`;
  }

  private async userExistsCached(userId: string, cache: Map<string, boolean>) {
    if (!cache.has(userId)) {
      cache.set(userId, await this.userExists(userId));
    }
    return cache.get(userId) ?? false;
  }

  private async userExists(userId: string) {
    return this.userRepo.exists({ where: { id: userId, status: 1 } });
  }

  private emptyResult(): ExternalNodeSyncResult {
    return { scanned: 0, synced: 0, skipped: 0, inactivated: 0 };
  }
}

function isUuid(value: string | undefined): value is string {
  return (
    !!value &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  );
}

function getNameFromKey(key: string) {
  return key.replace(/\/$/, '').split('/').pop() ?? key;
}

function getExtension(name: string) {
  return path.extname(name).replace(/^\./, '').toLowerCase();
}

function getContentType(stat: BucketItemStat) {
  return (
    stat.metaData?.['content-type'] ??
    stat.metaData?.['Content-Type'] ??
    'application/octet-stream'
  );
}
