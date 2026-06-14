import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as path from 'path';
import { In, LessThanOrEqual, MoreThanOrEqual, Repository } from 'typeorm';
import { NodeEntity, NodeType } from 'src/common/entities/node.entity';
import { NodeRepository } from 'src/common/repositories/node.repository';
import { StorageProviderService } from '../storage-provider/storage-provider.service';
import { UserEntity } from 'src/common/entities/user.entity';
import {
  createStorageClient,
  GoogleDriveStorageConfig,
  MinioStorageConfig,
  StorageClient,
  StorageMetadata,
} from 'src/common/storage';
import { StorageProviderEntity } from 'src/common/entities/storage-provider.entity';
import { dateNow, getPagination, throwError } from 'src/common/helpers';
import { I18nService } from 'nestjs-i18n';
import { NodeListDto } from './dto/node-list.dto';
import { NodeCreateFolderDto } from './dto/node-create-folder.dto';
import { NodeUploadDto } from './dto/node-upload.dto';
import { NodeMoveDto } from './dto/node-move.dto';
import { NodeCopyDto } from './dto/node-copy.dto';
import { NodeRenameDto } from './dto/node-rename.dto';
import { NodeTrashListDto } from './dto/node-trash-list.dto';
import { NodeEmptyTrashDto } from './dto/node-empty-trash.dto';
import { NodeInfoDto } from './dto/node-info.dto';
import { SpiceDbService } from 'src/spicedb/spicedb.service';
import { SpiceDbNodePermission } from 'src/spicedb/spicedb.types';
import { FileActivityService } from '../file-activity/file-activity.service';

interface NodeParentRelationshipSnapshot {
  nodeId: string;
  previousParentId: string | null;
  currentParentId: string | null;
}

export interface NodeBreadcrumbItem {
  id: string;
  name: string;
  type: NodeType;
  parent_id: string | null;
  depth: number;
}

const DEFAULT_NODE_STORAGE_QUOTA_BYTES = 15 * 1024 * 1024 * 1024;

@Injectable()
export class NodeService {
  constructor(
    private readonly nodeRepo: NodeRepository,
    private readonly storageProviderService: StorageProviderService,
    private readonly i18n: I18nService,
    private readonly spiceDbService: SpiceDbService,
    private readonly configService: ConfigService,
    private readonly fileActivityService: FileActivityService,
  ) {}

  private readonly logger = new Logger(NodeService.name);

  async storageInfo(data: NodeInfoDto, user: UserEntity) {
    const target = await this.resolveTargetFolder(
      data.parent_id,
      data.storage_provider_id,
      user,
    );

    const builder = this.nodeRepo
      .getBuilder('node')
      .leftJoin('node.storage_provider', 'storage_provider')
      .where('node.created_by = :created_by', { created_by: user.id })
      .andWhere('node.is_deleted = 0')
      .andWhere('storage_provider.id = :storage_provider_id', {
        storage_provider_id: target.provider.id,
      });

    if (target.parent) {
      builder
        .andWhere('node.path <@ :parent_path', {
          parent_path: target.parent.path,
        })
        .andWhere('node.id != :parent_id', { parent_id: target.parent.id });
    }

    const result = await builder
      .select('COALESCE(SUM(node.size), 0)', 'size')
      .addSelect("COUNT(*) FILTER (WHERE node.type = 'file')", 'total_file')
      .addSelect("COUNT(*) FILTER (WHERE node.type = 'folder')", 'total_folder')
      .getRawOne<{
        size: string | number;
        total_file: string | number;
        total_folder: string | number;
      }>();

    const quotaBytes = this.getStorageQuotaBytes();
    const usedBytes = await this.getActiveStorageUsageBytes(
      user,
      target.provider,
    );

    return {
      size: Number(result?.size ?? 0),
      total_file: Number(result?.total_file ?? 0),
      total_folder: Number(result?.total_folder ?? 0),
      storage_quota: {
        limit_bytes: quotaBytes,
        used_bytes: usedBytes,
        remaining_bytes: Math.max(quotaBytes - usedBytes, 0),
      },
    };
  }

  async list(data: NodeListDto, user: UserEntity) {
    const builder = this.nodeRepo
      .getBuilder('node')
      .leftJoinAndSelect('node.parent', 'parent')
      .leftJoinAndSelect('node.storage_provider', 'storage_provider')
      .where('node.created_by = :created_by', { created_by: user.id })
      .andWhere('node.is_deleted = 0');

    builder.andWhere('storage_provider.id = :storage_provider_id', {
      storage_provider_id: data.storage_provider_id,
    });

    if (data.parent_id) {
      builder.andWhere('parent.id = :parent_id', {
        parent_id: data.parent_id,
      });
    } else {
      builder.andWhere('node.parent_id IS NULL');
    }
    if (data.type) {
      builder.andWhere('node.type = :type', { type: data.type });
    }
    if (data.name) {
      builder.andWhere('node.name LIKE :name', { name: `%${data.name}%` });
    }

    const sortBy = this.getSafeSortBy(data.sort_by);
    const result = await getPagination(
      builder,
      data.page,
      data.limit,
      `node.${sortBy}`,
      data.sort_order,
    );
    const breadcrumb = data.parent_id
      ? await this.getBreadcrumbForListParent(data.parent_id, user)
      : [];
    return {
      ...result,
      items: result.items.map((item) => this.toNodeResponse(item)),
      breadcrumb,
    };
  }

  async detail(id: string, user: UserEntity) {
    const item = await this.findActiveNodeByPermission(id, user, 'view');
    return {
      ...this.toNodeResponse(item),
      breadcrumb: await this.getNodeBreadcrumb(item),
    };
  }

  async trashList(data: NodeTrashListDto, user: UserEntity) {
    const builder = this.nodeRepo
      .getBuilder('node')
      .leftJoinAndSelect('node.parent', 'parent')
      .leftJoinAndSelect('node.storage_provider', 'storage_provider')
      .where('node.created_by = :created_by', { created_by: user.id })
      .andWhere('node.is_deleted = 1')
      .andWhere('node.deleted_at >= :deleted_at', {
        deleted_at: this.getTrashRetentionStart(),
      })
      .andWhere(
        '(parent.id IS NULL OR parent.is_deleted = 0 OR parent.deleted_at < :deleted_at)',
        {
          deleted_at: this.getTrashRetentionStart(),
        },
      );

    this.applyTrashListFilters(builder, data);

    const sortBy = this.getSafeSortBy(data.sort_by, ['deleted_at']);
    const result = await getPagination(
      builder,
      data.page,
      data.limit,
      `node.${sortBy}`,
      data.sort_order,
    );
    return {
      ...result,
      items: result.items.map((item) => this.toNodeResponse(item)),
    };
  }

  async createFolder(data: NodeCreateFolderDto, user: UserEntity) {
    const name = this.normalizeName(data.name);
    const target = await this.resolveTargetFolder(
      data.parent_id,
      data.storage_provider_id,
      user,
      'edit',
    );
    await this.ensureNameAvailable(
      name,
      'folder',
      target.parent,
      target.provider,
      user,
    );

    const storageClient = await this.getStorageClientByProvider(
      target.provider,
    );
    const storageInfo = await storageClient.createFolder({
      name,
      parentKey: this.getStorageParentKey(target.parent),
    });

    const createdNodeIds: string[] = [];
    try {
      const item = await this.withNodeTransaction(async (nodeRepo) => {
        const created = nodeRepo.create({
          type: 'folder',
          name,
          extension: '',
          mime_type: '',
          size: storageInfo.size ?? 0,
          storage_key: storageInfo.key,
          storage_metadata: storageInfo.metadata ?? null,
          path: null,
          depth: target.parent ? target.parent.depth + 1 : 0,
          checksum: storageInfo.checksum ?? null,
          is_root: target.parent ? 0 : 1,
          is_deleted: 0,
          parent: target.parent,
          storage_provider: target.provider,
          created_by: user.id,
        });
        await nodeRepo.save(created);
        created.path = this.buildNodePath(created, target.parent);
        await nodeRepo.save(created);
        createdNodeIds.push(created.id);
        await this.syncNodeRelationships(created, undefined, {
          syncOwner: !target.parent,
        });
        return created;
      });
      await this.fileActivityService.recordNodeActivity({
        node: item,
        action: 'create_folder',
        actorUserId: user.id,
        metadata: {
          parent_id: target.parent?.id ?? null,
        },
      });
      return this.toNodeResponse(item);
    } catch (error) {
      await this.deleteSpiceDbRelationshipsQuietly(createdNodeIds);
      await this.deleteStorageNodeQuietly(storageClient, storageInfo.key);
      throw error;
    }
  }

  async uploadFile(
    data: NodeUploadDto,
    file: Express.Multer.File,
    user: UserEntity,
  ) {
    const name = this.normalizeName(file.originalname);
    const target = await this.resolveTargetFolder(
      data.parent_id,
      data.storage_provider_id,
      user,
      'edit',
    );
    await this.ensureNameAvailable(
      name,
      'file',
      target.parent,
      target.provider,
      user,
    );
    await this.ensureStorageQuotaAvailable(user, target.provider, file.size);

    const storageClient = await this.getStorageClientByProvider(
      target.provider,
    );
    const storageInfo = await storageClient.uploadFile({
      name,
      parentKey: this.getStorageParentKey(target.parent),
      body: file.buffer,
      size: file.size,
      mimeType: file.mimetype,
    });

    const createdNodeIds: string[] = [];
    try {
      const item = await this.withNodeTransaction(async (nodeRepo) => {
        const created = nodeRepo.create({
          type: 'file',
          name,
          extension: this.getExtension(name),
          mime_type: file.mimetype,
          size: storageInfo.size ?? file.size,
          storage_key: storageInfo.key,
          storage_metadata: storageInfo.metadata ?? null,
          path: null,
          depth: target.parent ? target.parent.depth + 1 : 0,
          checksum: storageInfo.checksum ?? null,
          is_root: target.parent ? 0 : 1,
          is_deleted: 0,
          parent: target.parent,
          storage_provider: target.provider,
          created_by: user.id,
        });
        await nodeRepo.save(created);
        created.path = this.buildNodePath(created, target.parent);
        await nodeRepo.save(created);
        createdNodeIds.push(created.id);
        await this.syncNodeRelationships(created, undefined, {
          syncOwner: !target.parent,
        });
        return created;
      });
      await this.fileActivityService.recordNodeActivity({
        node: item,
        action: 'upload',
        actorUserId: user.id,
        metadata: {
          size: item.size,
          mime_type: item.mime_type,
        },
      });
      return this.toNodeResponse(item);
    } catch (error) {
      await this.deleteSpiceDbRelationshipsQuietly(createdNodeIds);
      await this.deleteStorageNodeQuietly(storageClient, storageInfo.key);
      throw error;
    }
  }

  async download(id: string, user: UserEntity) {
    const item = await this.findActiveNodeByPermission(id, user, 'view');
    if (item.type !== 'file' || !item.storage_key || !item.storage_provider) {
      return throwError(this.i18n.t('index.invalid_', { args: { o: 'file' } }));
    }
    const storageClient = await this.getStorageClientByProvider(
      item.storage_provider,
    );
    return {
      node: this.toNodeResponse(item),
      stream: await storageClient.getFileStream(item.storage_key),
    };
  }

  async delete(ids: string[], user: UserEntity) {
    const items = await this.nodeRepo.find({
      where: {
        id: In(ids),
        is_deleted: 0,
      },
      relations: { parent: true, storage_provider: true },
    });
    if (items.length === 0) {
      return throwError(this.i18n.t('index.data_not_found'));
    }
    for (const item of items) {
      await this.requireNodePermission(item.id, user.id, 'delete');
    }

    const descendants = await this.findActiveDescendants(
      items.filter((item) => item.type === 'folder'),
      user,
      { ownerScoped: false },
    );
    const deletedAt = new Date();
    const allItems = this.uniqueNodes([...items, ...descendants]);
    for (const item of allItems) {
      item.is_deleted = 1;
      item.deleted_by = user.id;
      item.deleted_at = deletedAt;
      item.updated_by = user.id;
    }
    await this.nodeRepo.save(allItems);
    for (const item of allItems) {
      await this.fileActivityService.recordNodeActivity({
        node: item,
        action: 'delete',
        actorUserId: user.id,
        metadata: {
          deleted_at: deletedAt.toISOString(),
        },
      });
    }
  }

  async restoreTrash(ids: string[], user: UserEntity) {
    const parentSnapshots: NodeParentRelationshipSnapshot[] = [];
    let syncStarted = false;
    try {
      await this.withNodeTransaction(async (nodeRepo) => {
        const items = await this.findTrashNodesByIds(ids, user, nodeRepo);
        if (items.length === 0) {
          return throwError(this.i18n.t('index.data_not_found'));
        }

        const descendants = await this.findDeletedDescendants(
          items.filter((item) => item.type === 'folder'),
          user,
          nodeRepo,
        );
        const allItems = this.uniqueNodes([...items, ...descendants]).sort(
          (a, b) => a.depth - b.depth,
        );
        const batchIds = new Set(allItems.map((item) => item.id));
        const itemById = new Map(allItems.map((item) => [item.id, item]));
        const targetParents = new Map<string, NodeEntity | null>();
        const previousParents = new Map(
          allItems.map((item) => [item.id, item.parent?.id ?? null]),
        );

        for (const item of allItems) {
          const parent = item.parent?.id ? itemById.get(item.parent.id) : null;
          const targetParent =
            parent ?? (item.parent?.is_deleted === 0 ? item.parent : null);
          targetParents.set(item.id, targetParent);
          await this.ensureNameAvailable(
            item.name,
            item.type,
            targetParent,
            this.requireProvider(item),
            user,
            item.id,
            nodeRepo,
          );
        }

        this.ensureRestoreBatchNamesAvailable(allItems, targetParents);
        await this.ensureStorageQuotaAvailableByProvider(
          user,
          allItems,
          nodeRepo,
        );

        for (const item of allItems) {
          const parent = item.parent?.id ? itemById.get(item.parent.id) : null;
          if (item.parent?.is_deleted === 1 && !batchIds.has(item.parent.id)) {
            item.parent = null;
          } else if (parent) {
            item.parent = parent;
          }
          item.is_root = item.parent ? 0 : 1;
          item.depth = item.parent ? item.parent.depth + 1 : 0;
          item.path = this.buildNodePath(item, item.parent);
          item.is_deleted = 0;
          item.deleted_by = null;
          item.deleted_at = null;
          item.updated_by = user.id;
          parentSnapshots.push({
            nodeId: item.id,
            previousParentId: previousParents.get(item.id) ?? null,
            currentParentId: item.parent?.id ?? null,
          });
        }

        await nodeRepo.save(allItems);
        syncStarted = true;
        await this.syncNodesRelationships(allItems, previousParents);
      });
    } catch (error) {
      if (syncStarted) {
        await this.restoreNodeParentRelationshipsQuietly(parentSnapshots);
      }
      throw error;
    }
  }

  async permanentDeleteTrash(ids: string[], user: UserEntity) {
    const items = await this.findTrashNodesByIds(ids, user);
    if (items.length === 0) {
      return throwError(this.i18n.t('index.data_not_found'));
    }
    const descendants = await this.findAllDeletedDescendants(
      items.filter((item) => item.type === 'folder'),
      user,
    );
    await this.permanentlyDeleteNodes(
      this.uniqueNodes([...items, ...descendants]),
    );
  }

  async emptyTrash(data: NodeEmptyTrashDto, user: UserEntity) {
    const builder = this.nodeRepo
      .getBuilder('node')
      .leftJoinAndSelect('node.storage_provider', 'storage_provider')
      .where('node.created_by = :created_by', { created_by: user.id })
      .andWhere('node.is_deleted = 1')
      .andWhere('node.deleted_at >= :deleted_at', {
        deleted_at: this.getTrashRetentionStart(),
      });
    if (data.storage_provider_id) {
      builder.andWhere('storage_provider.id = :storage_provider_id', {
        storage_provider_id: data.storage_provider_id,
      });
    }
    const items = await builder.getMany();
    const descendants = await this.findAllDeletedDescendants(
      items.filter((item) => item.type === 'folder'),
      user,
    );
    await this.permanentlyDeleteNodes(
      this.uniqueNodes([...items, ...descendants]),
    );
  }

  async move(id: string, data: NodeMoveDto, user: UserEntity) {
    const item = await this.findActiveNodeByPermission(id, user, 'edit');
    const targetParent = data.parent_id
      ? await this.findActiveFolderByPermission(data.parent_id, user, 'edit')
      : null;
    if (!targetParent && item.created_by !== user.id) {
      return throwError('Permission denied');
    }
    this.ensureSameProvider(item.storage_provider, targetParent);
    this.ensureNotMovingIntoSelf(item, targetParent);
    await this.ensureNameAvailable(
      item.name,
      item.type,
      targetParent,
      this.requireProvider(item),
      user,
      item.id,
    );

    const storageClient = await this.getStorageClientByProvider(
      this.requireProvider(item),
    );
    const oldPath = item.path;
    const oldKey = item.storage_key;
    const oldParent = item.parent;
    const movedInfo = await storageClient.moveNode({
      key: this.requireStorageKey(item),
      name: item.name,
      type: item.type,
      destinationParentKey: this.getStorageParentKey(targetParent),
    });

    item.parent = targetParent;
    item.is_root = targetParent ? 0 : 1;
    item.depth = targetParent ? targetParent.depth + 1 : 0;
    item.path = this.buildNodePath(item, targetParent);
    item.storage_key = movedInfo.key;
    item.storage_metadata = movedInfo.metadata ?? item.storage_metadata;
    item.checksum = movedInfo.checksum ?? item.checksum;
    item.updated_by = user.id;
    const parentSnapshot: NodeParentRelationshipSnapshot = {
      nodeId: item.id,
      previousParentId: oldParent?.id ?? null,
      currentParentId: targetParent?.id ?? null,
    };
    let syncStarted = false;
    try {
      await this.withNodeTransaction(async (nodeRepo) => {
        await nodeRepo.save(item);
        await this.updateDescendantsAfterMove(
          item,
          oldPath,
          oldKey,
          user,
          nodeRepo,
        );
        syncStarted = true;
        await this.syncNodeRelationships(item, oldParent?.id ?? null);
      });
      await this.fileActivityService.recordNodeActivity({
        node: item,
        action: 'move',
        actorUserId: user.id,
        metadata: {
          previous_parent_id: oldParent?.id ?? null,
          current_parent_id: targetParent?.id ?? null,
        },
      });
      return this.toNodeResponse(item);
    } catch (error) {
      if (syncStarted) {
        await this.restoreNodeParentRelationshipsQuietly([parentSnapshot]);
      }
      await this.rollbackStorageMoveQuietly(
        storageClient,
        item,
        oldKey,
        oldParent,
        item.name,
      );
      throw error;
    }
  }

  async copy(id: string, data: NodeCopyDto, user: UserEntity) {
    const item = await this.findActiveNodeByPermission(id, user, 'view');
    const targetParent = data.parent_id
      ? await this.findActiveFolderByPermission(data.parent_id, user, 'edit')
      : null;
    const provider = await this.resolveCopyProvider(
      item,
      data,
      user,
      targetParent,
    );
    this.ensureSameStorageProvider(item.storage_provider, provider);
    const name = data.name ? this.normalizeName(data.name) : item.name;
    await this.ensureNameAvailable(
      name,
      item.type,
      targetParent,
      provider,
      user,
    );
    await this.ensureStorageQuotaAvailable(
      user,
      provider,
      await this.getNodeTreeSizeBytes(item, user),
    );

    const storageClient = await this.getStorageClientByProvider(provider);
    const copiedStorageKeys: string[] = [];
    const copiedNodeIds: string[] = [];
    let copied: NodeEntity | null = null;
    try {
      copied = await this.withNodeTransaction((nodeRepo) =>
        this.copyNodeRecursive(
          item,
          name,
          targetParent,
          storageClient,
          user,
          nodeRepo,
          copiedStorageKeys,
          copiedNodeIds,
          !targetParent,
        ),
      );
      await this.fileActivityService.recordNodeActivity({
        node: item,
        action: 'copy',
        actorUserId: user.id,
        metadata: {
          copied_node_id: copied.id,
          copied_node_name: copied.name,
          destination_parent_id: targetParent?.id ?? null,
        },
      });
      return this.toNodeResponse(copied);
    } catch (error) {
      await this.deleteSpiceDbRelationshipsQuietly(copiedNodeIds);
      for (const key of copiedStorageKeys.reverse()) {
        await this.deleteStorageNodeQuietly(storageClient, key);
      }
      throw error;
    }
  }

  private async resolveCopyProvider(
    source: NodeEntity,
    data: NodeCopyDto,
    user: UserEntity,
    targetParent: NodeEntity | null,
  ) {
    if (targetParent) {
      return this.requireProvider(targetParent);
    }
    if (source.created_by !== user.id) {
      return throwError('Permission denied');
    }
    if (data.storage_provider_id) {
      return this.storageProviderService.findMyOneById(
        data.storage_provider_id,
        user,
      );
    }
    return this.requireProvider(source);
  }

  async rename(id: string, data: NodeRenameDto, user: UserEntity) {
    const item = await this.findActiveNodeByPermission(id, user, 'edit');
    const name = this.normalizeName(data.name);
    await this.ensureNameAvailable(
      name,
      item.type,
      item.parent,
      this.requireProvider(item),
      user,
      item.id,
    );

    const storageClient = await this.getStorageClientByProvider(
      this.requireProvider(item),
    );
    const oldName = item.name;
    const oldPath = item.path;
    const oldKey = item.storage_key;
    const oldParent = item.parent;
    const movedInfo = await storageClient.moveNode({
      key: this.requireStorageKey(item),
      name,
      type: item.type,
      destinationParentKey: this.getStorageParentKey(item.parent),
    });

    item.name = name;
    item.extension = item.type === 'file' ? this.getExtension(name) : '';
    item.storage_key = movedInfo.key;
    item.storage_metadata = movedInfo.metadata ?? item.storage_metadata;
    item.checksum = movedInfo.checksum ?? item.checksum;
    item.updated_by = user.id;
    try {
      await this.withNodeTransaction(async (nodeRepo) => {
        await nodeRepo.save(item);
        await this.updateDescendantsAfterMove(
          item,
          oldPath,
          oldKey,
          user,
          nodeRepo,
        );
        await this.syncNodeRelationships(item);
      });
      return this.toNodeResponse(item);
    } catch (error) {
      await this.rollbackStorageMoveQuietly(
        storageClient,
        item,
        oldKey,
        oldParent,
        oldName,
      );
      throw error;
    }
  }

  async cleanDeletedNodes() {
    // Find nodes that are marked as deleted and exceed the retention period (e.g., 30 days)
    const expiredDeletedAt = this.getTrashRetentionStart();
    const itemsToDelete = await this.nodeRepo.find({
      where: { is_deleted: 1, deleted_at: LessThanOrEqual(expiredDeletedAt) },
      relations: { storage_provider: true },
      order: { depth: 'DESC' },
    });
    await this.permanentlyDeleteNodes(itemsToDelete);
  }

  private async permanentlyDeleteNodes(items: NodeEntity[]) {
    if (items.length === 0) {
      return;
    }
    const failedItems: NodeEntity[] = [];
    const itemsByDepthDesc = [...items].sort((a, b) => b.depth - a.depth);
    for (const group of this.groupNodeIdsByDepthDesc(itemsByDepthDesc)) {
      await this.deleteSpiceDbRelationships(group.ids);
    }
    for (const item of itemsByDepthDesc) {
      if (item.storage_key && item.storage_provider) {
        try {
          const storageClient = await this.getStorageClientByProvider(
            item.storage_provider,
          );
          await storageClient.deleteNode(item.storage_key);
        } catch (error) {
          if (this.isStorageNotFoundError(error)) {
            this.logger.warn(
              `Storage node with key ${item.storage_key} was already deleted.`,
            );
            continue;
          }
          failedItems.push(item);
          this.logger.error(
            `Failed to delete storage node with key ${item.storage_key}:`,
            error,
          );
        }
      }
    }
    const itemsSafeToDelete = this.excludeRelatedCleanupFailures(
      itemsByDepthDesc,
      failedItems,
    );
    if (itemsSafeToDelete.length === 0) {
      return;
    }
    // Permanently delete the records from the database
    for (const group of this.groupNodeIdsByDepthDesc(itemsSafeToDelete)) {
      await this.nodeRepo.delete(group.ids);
    }
  }

  async getStorageClient(storageProviderId: string, user: UserEntity) {
    const storageProvider = await this.storageProviderService.findMyOneById(
      storageProviderId,
      user,
    );
    return this.getStorageClientByProvider(storageProvider);
  }

  private getStorageQuotaBytes() {
    const quota = Number(this.configService.get('NODE_STORAGE_QUOTA_BYTES'));
    if (!Number.isFinite(quota) || quota < 0) {
      return DEFAULT_NODE_STORAGE_QUOTA_BYTES;
    }
    return Math.floor(quota);
  }

  private async getActiveStorageUsageBytes(
    user: UserEntity,
    provider: StorageProviderEntity,
    nodeRepo: Repository<NodeEntity> = this.nodeRepo,
  ) {
    const result = await this.getNodeBuilder(nodeRepo, 'node')
      .leftJoin('node.storage_provider', 'storage_provider')
      .where('node.created_by = :created_by', { created_by: user.id })
      .andWhere('node.is_deleted = 0')
      .andWhere('storage_provider.id = :storage_provider_id', {
        storage_provider_id: provider.id,
      })
      .select('COALESCE(SUM(node.size), 0)', 'size')
      .getRawOne<{ size: string | number }>();
    return Number(result?.size ?? 0);
  }

  private async ensureStorageQuotaAvailable(
    user: UserEntity,
    provider: StorageProviderEntity,
    additionalBytes: number,
    nodeRepo: Repository<NodeEntity> = this.nodeRepo,
  ) {
    const quotaBytes = this.getStorageQuotaBytes();
    const usedBytes = await this.getActiveStorageUsageBytes(
      user,
      provider,
      nodeRepo,
    );
    if (usedBytes + additionalBytes > quotaBytes) {
      return throwError(
        `Storage quota exceeded. Used ${usedBytes} bytes, requested ${additionalBytes} bytes, limit ${quotaBytes} bytes.`,
      );
    }
  }

  private async ensureStorageQuotaAvailableByProvider(
    user: UserEntity,
    items: NodeEntity[],
    nodeRepo: Repository<NodeEntity> = this.nodeRepo,
  ) {
    const sizeByProvider = new Map<
      string,
      { provider: StorageProviderEntity; additionalBytes: number }
    >();
    for (const item of items) {
      const provider = this.requireProvider(item);
      const existing = sizeByProvider.get(provider.id);
      sizeByProvider.set(provider.id, {
        provider,
        additionalBytes:
          (existing?.additionalBytes ?? 0) + Number(item.size ?? 0),
      });
    }
    for (const { provider, additionalBytes } of sizeByProvider.values()) {
      await this.ensureStorageQuotaAvailable(
        user,
        provider,
        additionalBytes,
        nodeRepo,
      );
    }
  }

  private async getNodeTreeSizeBytes(item: NodeEntity, user: UserEntity) {
    if (item.type === 'file') {
      return Number(item.size ?? 0);
    }
    const descendants = await this.findActiveDescendants([item], user, {
      ownerScoped: false,
    });
    return this.uniqueNodes([item, ...descendants]).reduce(
      (total, node) => total + Number(node.size ?? 0),
      0,
    );
  }

  private async getStorageClientByProvider(
    storageProvider: StorageProviderEntity,
  ): Promise<StorageClient> {
    const storageConfig =
      this.storageProviderService.getStorageProviderConfig(storageProvider);
    const storageClient = createStorageClient(storageProvider, {
      minio: storageConfig as MinioStorageConfig,
      googleDrive: storageConfig as GoogleDriveStorageConfig,
    });
    await storageClient.ensureReady();
    return storageClient;
  }

  private async resolveTargetFolder(
    parentId: string | undefined,
    storageProviderId: string | undefined,
    user: UserEntity,
    requiredPermission?: SpiceDbNodePermission,
  ): Promise<{ parent: NodeEntity | null; provider: StorageProviderEntity }> {
    if (parentId) {
      const parent = requiredPermission
        ? await this.findActiveFolderByPermission(
            parentId,
            user,
            requiredPermission,
          )
        : await this.findActiveFolder(parentId, user);
      return { parent, provider: this.requireProvider(parent) };
    }
    if (storageProviderId) {
      const provider = await this.storageProviderService.findMyOneById(
        storageProviderId,
        user,
      );
      return { parent: null, provider };
    }
    const provider =
      await this.storageProviderService.getDefaultStorageProvider(user);
    return { parent: null, provider };
  }

  private async findActiveNode(id: string, user: UserEntity) {
    const item = await this.nodeRepo.findOne({
      where: { id, created_by: user.id, is_deleted: 0 },
      relations: { parent: true, storage_provider: true },
    });
    if (!item) {
      return throwError(this.i18n.t('index.data_not_found'));
    }
    return item;
  }

  private async findActiveNodeById(id: string) {
    const item = await this.nodeRepo.findOne({
      where: { id, is_deleted: 0 },
      relations: { parent: true, storage_provider: true },
    });
    if (!item) {
      return throwError(this.i18n.t('index.data_not_found'));
    }
    return item;
  }

  private async findActiveNodeByPermission(
    id: string,
    user: UserEntity,
    permission: SpiceDbNodePermission,
  ) {
    const item = await this.findActiveNodeById(id);
    await this.requireNodePermission(item.id, user.id, permission);
    return item;
  }

  private async findActiveFolder(id: string, user: UserEntity) {
    const item = await this.findActiveNode(id, user);
    if (item.type !== 'folder') {
      return throwError(
        this.i18n.t('index.invalid_', { args: { o: 'folder' } }),
      );
    }
    return item;
  }

  private async findActiveFolderByPermission(
    id: string,
    user: UserEntity,
    permission: SpiceDbNodePermission,
  ) {
    const item = await this.findActiveNodeByPermission(id, user, permission);
    if (item.type !== 'folder') {
      return throwError(
        this.i18n.t('index.invalid_', { args: { o: 'folder' } }),
      );
    }
    return item;
  }

  private async requireNodePermission(
    nodeId: string,
    userId: string,
    permission: SpiceDbNodePermission,
  ) {
    const hasPermission = await this.spiceDbService.checkNodePermission(
      nodeId,
      userId,
      permission,
    );
    if (!hasPermission) {
      return throwError('Permission denied');
    }
  }

  private async findTrashNodesByIds(
    ids: string[],
    user: UserEntity,
    nodeRepo: Repository<NodeEntity> = this.nodeRepo,
  ) {
    return nodeRepo.find({
      where: {
        id: In(ids),
        created_by: user.id,
        is_deleted: 1,
        deleted_at: MoreThanOrEqual(this.getTrashRetentionStart()),
      },
      relations: { parent: true, storage_provider: true },
    });
  }

  private async ensureNameAvailable(
    name: string,
    type: 'file' | 'folder',
    parent: NodeEntity | null,
    provider: StorageProviderEntity,
    user: UserEntity,
    excludeId?: string,
    nodeRepo: Repository<NodeEntity> = this.nodeRepo,
  ) {
    const builder = this.getNodeBuilder(nodeRepo, 'node')
      .leftJoin('node.parent', 'parent')
      .leftJoin('node.storage_provider', 'storage_provider')
      .where('node.is_deleted = 0')
      .andWhere('node.name = :name', { name })
      .andWhere('node.type = :type', { type })
      .andWhere('storage_provider.id = :provider_id', {
        provider_id: provider.id,
      });

    if (parent) {
      builder.andWhere('parent.id = :parent_id', { parent_id: parent.id });
    } else {
      builder
        .andWhere('node.created_by = :created_by', { created_by: user.id })
        .andWhere('node.parent_id IS NULL');
    }
    if (excludeId) {
      builder.andWhere('node.id != :exclude_id', { exclude_id: excludeId });
    }
    if (await builder.getExists()) {
      return throwError(this.i18n.t('index._exists', { args: { o: 'name' } }));
    }
  }

  private async findActiveDescendants(
    folders: NodeEntity[],
    user: UserEntity,
    options: { ownerScoped?: boolean } = {},
  ) {
    return this.findDescendants(folders, user, false, this.nodeRepo, options);
  }

  private async findDeletedDescendants(
    folders: NodeEntity[],
    user: UserEntity,
    nodeRepo: Repository<NodeEntity> = this.nodeRepo,
  ) {
    return this.findDescendants(folders, user, true, nodeRepo, {
      onlyDeleted: true,
      withinTrashRetention: true,
    });
  }

  private async findAllDeletedDescendants(
    folders: NodeEntity[],
    user: UserEntity,
  ) {
    return this.findDescendants(folders, user, true, this.nodeRepo, {
      onlyDeleted: true,
      ownerScoped: false,
    });
  }

  private async findDescendants(
    folders: NodeEntity[],
    user: UserEntity,
    includeDeleted: boolean,
    nodeRepo: Repository<NodeEntity> = this.nodeRepo,
    options: {
      onlyDeleted?: boolean;
      withinTrashRetention?: boolean;
      ownerScoped?: boolean;
    } = {},
  ) {
    const paths = folders
      .map((item) => item.path)
      .filter((item): item is string => !!item);
    if (paths.length === 0) {
      return [];
    }

    const builder = nodeRepo
      .createQueryBuilder('node')
      .leftJoinAndSelect('node.parent', 'parent')
      .leftJoinAndSelect('node.storage_provider', 'storage_provider');
    if (options.ownerScoped === false) {
      builder.where('1 = 1');
    } else {
      builder.where('node.created_by = :created_by', { created_by: user.id });
    }
    if (options.onlyDeleted) {
      builder.andWhere('node.is_deleted = 1');
      if (options.withinTrashRetention) {
        builder.andWhere('node.deleted_at >= :deleted_at', {
          deleted_at: this.getTrashRetentionStart(),
        });
      }
    } else if (!includeDeleted) {
      builder.andWhere('node.is_deleted = 0');
    }

    const descendantWheres = paths.map((nodePath, index) => {
      builder.setParameter(`path_${index}`, nodePath);
      return `(node.path <@ :path_${index} AND node.path != :path_${index})`;
    });
    builder.andWhere(`(${descendantWheres.join(' OR ')})`);
    return builder.getMany();
  }

  private async findDirectChildren(item: NodeEntity) {
    return this.nodeRepo.find({
      where: {
        parent: { id: item.id },
        is_deleted: 0,
      },
      relations: { parent: true, storage_provider: true },
      order: { created_at: 'ASC' },
    });
  }

  private async copyNodeRecursive(
    source: NodeEntity,
    name: string,
    targetParent: NodeEntity | null,
    storageClient: StorageClient,
    user: UserEntity,
    nodeRepo: Repository<NodeEntity> = this.nodeRepo,
    copiedStorageKeys: string[] = [],
    copiedNodeIds: string[] = [],
    syncOwner = true,
  ): Promise<NodeEntity> {
    const storageInfo = await storageClient.copyNode({
      key: this.requireStorageKey(source),
      name,
      type: source.type,
      destinationParentKey: this.getStorageParentKey(targetParent),
    });
    copiedStorageKeys.push(storageInfo.key);
    const provider = this.requireProvider(source);
    const copied = nodeRepo.create({
      type: source.type,
      name,
      extension: source.type === 'file' ? this.getExtension(name) : '',
      mime_type: source.mime_type,
      size: storageInfo.size ?? source.size,
      storage_key: storageInfo.key,
      storage_metadata:
        storageInfo.metadata ?? this.cloneMetadata(source.storage_metadata),
      path: null,
      depth: targetParent ? targetParent.depth + 1 : 0,
      checksum: storageInfo.checksum ?? source.checksum,
      is_root: targetParent ? 0 : 1,
      is_deleted: 0,
      parent: targetParent,
      storage_provider: provider,
      created_by: user.id,
    });
    await nodeRepo.save(copied);
    copied.path = this.buildNodePath(copied, targetParent);
    await nodeRepo.save(copied);
    copiedNodeIds.push(copied.id);
    await this.syncNodeRelationships(copied, undefined, { syncOwner });

    if (source.type === 'folder') {
      const children = await this.findDirectChildren(source);
      for (const child of children) {
        await this.copyNodeRecursive(
          child,
          child.name,
          copied,
          storageClient,
          user,
          nodeRepo,
          copiedStorageKeys,
          copiedNodeIds,
          syncOwner,
        );
      }
    }
    return copied;
  }

  private async updateDescendantsAfterMove(
    item: NodeEntity,
    oldPath: string | null,
    oldKey: string | null,
    user: UserEntity,
    nodeRepo: Repository<NodeEntity> = this.nodeRepo,
  ) {
    if (item.type !== 'folder' || !oldPath || !item.path) {
      return;
    }
    const descendants = await this.findDescendants(
      [{ ...item, path: oldPath }],
      user,
      true,
      nodeRepo,
      { ownerScoped: false },
    );
    const depthDelta =
      item.depth -
      (oldPath.split('.').length > 0 ? oldPath.split('.').length - 1 : 0);
    for (const descendant of descendants) {
      const suffix = descendant.path?.slice(oldPath.length) ?? '';
      descendant.path = `${item.path}${suffix}`;
      descendant.depth += depthDelta;
      descendant.updated_by = user.id;
      if (oldKey && item.storage_key && descendant.storage_key) {
        descendant.storage_key = this.replaceStorageKeyPrefix(
          descendant.storage_key,
          oldKey,
          item.storage_key,
        );
      }
    }
    if (descendants.length > 0) {
      await nodeRepo.save(descendants);
    }
  }

  private withNodeTransaction<T>(
    operation: (nodeRepo: Repository<NodeEntity>) => Promise<T>,
  ): Promise<T> {
    return this.nodeRepo.manager.transaction((manager) =>
      operation(manager.getRepository(NodeEntity)),
    );
  }

  private async syncNodeRelationships(
    item: NodeEntity,
    previousParentId?: string | null,
    options: { syncOwner?: boolean } = {},
  ) {
    if (typeof previousParentId === 'undefined') {
      await this.spiceDbService.syncNodeRelationships(item, options);
      return;
    }
    await this.spiceDbService.syncNodeRelationships(item, {
      previousParentId,
      ...options,
    });
  }

  private async syncNodesRelationships(
    items: NodeEntity[],
    previousParents: Map<string, string | null> = new Map(),
  ) {
    for (const item of items) {
      await this.syncNodeRelationships(
        item,
        previousParents.get(item.id) ?? null,
      );
    }
  }

  private async deleteSpiceDbRelationships(ids: string[]) {
    for (const id of ids) {
      await this.spiceDbService.deleteNodeRelationships(id);
    }
  }

  private async deleteSpiceDbRelationshipsQuietly(ids: string[]) {
    for (const id of [...new Set(ids)]) {
      try {
        await this.spiceDbService.deleteNodeRelationships(id);
      } catch (error) {
        this.logger.error(`Failed to rollback SpiceDB node ${id}:`, error);
      }
    }
  }

  private async restoreNodeParentRelationshipsQuietly(
    snapshots: NodeParentRelationshipSnapshot[],
  ) {
    for (const snapshot of snapshots) {
      if (snapshot.currentParentId !== snapshot.previousParentId) {
        if (snapshot.currentParentId) {
          try {
            await this.spiceDbService.deleteNodeParentRelation(
              snapshot.nodeId,
              snapshot.currentParentId,
            );
          } catch (error) {
            this.logger.error(
              `Failed to rollback SpiceDB parent relation for ${snapshot.nodeId}:`,
              error,
            );
          }
        }
        if (snapshot.previousParentId) {
          try {
            await this.spiceDbService.touchNodeParentRelation(
              snapshot.nodeId,
              snapshot.previousParentId,
            );
          } catch (error) {
            this.logger.error(
              `Failed to restore SpiceDB parent relation for ${snapshot.nodeId}:`,
              error,
            );
          }
        }
      }
    }
  }

  private async deleteStorageNodeQuietly(
    storageClient: StorageClient,
    key: string,
  ) {
    try {
      await storageClient.deleteNode(key);
    } catch (error) {
      this.logger.error(`Failed to rollback storage node ${key}:`, error);
    }
  }

  private isStorageNotFoundError(error: unknown) {
    const details = error as {
      code?: unknown;
      message?: unknown;
      status?: unknown;
      statusCode?: unknown;
    };
    const status = Number(details?.status ?? details?.statusCode);
    if (status === 404) {
      return true;
    }
    // eslint-disable-next-line @typescript-eslint/no-base-to-string
    const code = String(details?.code ?? '').toLowerCase();
    if (
      ['nosuchkey', 'notfound', 'not_found', 'enoent'].includes(code) ||
      code.includes('notfound')
    ) {
      return true;
    }
    // eslint-disable-next-line @typescript-eslint/no-base-to-string
    const message = String(details?.message ?? '').toLowerCase();
    return (
      message.includes('not found') ||
      message.includes('no such key') ||
      message.includes('does not exist')
    );
  }

  private async rollbackStorageMoveQuietly(
    storageClient: StorageClient,
    item: NodeEntity,
    oldKey: string | null,
    oldParent: NodeEntity | null,
    oldName: string,
  ) {
    if (!oldKey || !item.storage_key) {
      return;
    }
    try {
      await storageClient.moveNode({
        key: item.storage_key,
        name: oldName,
        type: item.type,
        destinationParentKey: this.getStorageParentKey(oldParent),
      });
      item.storage_key = oldKey;
    } catch (error) {
      this.logger.error(
        `Failed to rollback storage node ${item.storage_key}:`,
        error,
      );
    }
  }

  private ensureSameProvider(
    sourceProvider: StorageProviderEntity | null,
    targetParent: NodeEntity | null,
  ) {
    if (!targetParent) {
      return;
    }
    this.ensureSameStorageProvider(
      sourceProvider,
      targetParent.storage_provider,
    );
  }

  private ensureSameStorageProvider(
    sourceProvider: StorageProviderEntity | null,
    targetProvider: StorageProviderEntity | null,
  ) {
    if (targetProvider && sourceProvider?.id !== targetProvider.id) {
      return throwError(
        this.i18n.t('index.invalid_', { args: { o: 'storage_provider' } }),
      );
    }
  }

  private ensureNotMovingIntoSelf(
    item: NodeEntity,
    targetParent: NodeEntity | null,
  ) {
    if (!targetParent || item.type !== 'folder' || !item.path) {
      return;
    }
    if (
      targetParent.id === item.id ||
      targetParent.path?.startsWith(`${item.path}.`)
    ) {
      return throwError(
        this.i18n.t('index.invalid_', { args: { o: 'parent' } }),
      );
    }
  }

  private requireProvider(item: NodeEntity): StorageProviderEntity {
    if (!item.storage_provider) {
      return throwError(
        this.i18n.t('index._not_found', {
          args: { o: 'storage_provider' },
        }),
      );
    }
    return item.storage_provider;
  }

  private requireStorageKey(item: NodeEntity): string {
    if (!item.storage_key) {
      return throwError(
        this.i18n.t('index.invalid_', { args: { o: 'storage_key' } }),
      );
    }
    return item.storage_key;
  }

  private getStorageParentKey(parent: NodeEntity | null): string | undefined {
    return parent?.storage_key ?? undefined;
  }

  private buildNodePath(item: NodeEntity, parent: NodeEntity | null) {
    const label = item.id.replace(/-/g, '_');
    return parent?.path ? `${parent.path}.${label}` : label;
  }

  private normalizeName(name: string) {
    const normalized = name.trim();
    if (!normalized || normalized.includes('/') || normalized.includes('\\')) {
      return throwError(this.i18n.t('index.invalid_', { args: { o: 'name' } }));
    }
    return normalized;
  }

  private getExtension(name: string) {
    return path.extname(name).replace(/^\./, '').toLowerCase();
  }

  private replaceStorageKeyPrefix(
    key: string,
    oldPrefix: string,
    newPrefix: string,
  ) {
    const normalizedOld = oldPrefix.endsWith('/') ? oldPrefix : `${oldPrefix}/`;
    const normalizedNew = newPrefix.endsWith('/') ? newPrefix : `${newPrefix}/`;
    if (key.startsWith(normalizedOld)) {
      return key.replace(normalizedOld, normalizedNew);
    }
    return key;
  }

  private cloneMetadata(
    metadata: StorageMetadata | null,
  ): StorageMetadata | null {
    return metadata ? { ...metadata } : null;
  }

  private uniqueNodes(items: NodeEntity[]) {
    return Array.from(new Map(items.map((item) => [item.id, item])).values());
  }

  private applyTrashListFilters(
    builder: ReturnType<NodeRepository['getBuilder']>,
    data: NodeTrashListDto,
  ) {
    if (data.storage_provider_id) {
      builder.andWhere('storage_provider.id = :storage_provider_id', {
        storage_provider_id: data.storage_provider_id,
      });
    }
    if (data.type) {
      builder.andWhere('node.type = :type', { type: data.type });
    }
    if (data.name) {
      builder.andWhere('node.name LIKE :name', { name: `%${data.name}%` });
    }
  }

  private getTrashRetentionStart() {
    return dateNow().subtract(30, 'days').toDate();
  }

  private getNodeBuilder(
    nodeRepo: Repository<NodeEntity>,
    alias: string,
  ): ReturnType<NodeRepository['getBuilder']> {
    const repo = nodeRepo as Repository<NodeEntity> & {
      getBuilder?: (alias?: string) => ReturnType<NodeRepository['getBuilder']>;
    };
    return repo.getBuilder
      ? repo.getBuilder(alias)
      : nodeRepo.createQueryBuilder(alias);
  }

  private ensureRestoreBatchNamesAvailable(
    items: NodeEntity[],
    targetParents: Map<string, NodeEntity | null>,
  ) {
    const seen = new Set<string>();
    for (const item of items) {
      const parent = targetParents.get(item.id) ?? null;
      const provider = this.requireProvider(item);
      const key = [
        provider.id,
        parent?.id ?? 'root',
        item.type,
        item.name,
      ].join(':');
      if (seen.has(key)) {
        return throwError(
          this.i18n.t('index._exists', { args: { o: 'name' } }),
        );
      }
      seen.add(key);
    }
  }

  private excludeRelatedCleanupFailures(
    items: NodeEntity[],
    failedItems: NodeEntity[],
  ) {
    if (failedItems.length === 0) {
      return items;
    }
    return items.filter(
      (item) =>
        !failedItems.some((failedItem) =>
          this.areNodesInSameCleanupTree(item, failedItem),
        ),
    );
  }

  private areNodesInSameCleanupTree(item: NodeEntity, failedItem: NodeEntity) {
    if (item.id === failedItem.id) {
      return true;
    }
    if (!item.path || !failedItem.path) {
      return false;
    }
    return (
      item.path.startsWith(`${failedItem.path}.`) ||
      failedItem.path.startsWith(`${item.path}.`)
    );
  }

  private groupNodeIdsByDepthDesc(items: NodeEntity[]) {
    const groups = new Map<number, string[]>();
    for (const item of items) {
      groups.set(item.depth, [...(groups.get(item.depth) ?? []), item.id]);
    }
    return Array.from(groups.entries())
      .sort(([depthA], [depthB]) => depthB - depthA)
      .map(([depth, ids]) => ({ depth, ids }));
  }

  private toNodeResponse(item: NodeEntity) {
    return {
      ...item,
      parent: this.toNodeRelationResponse(item.parent),
      storage_provider: this.toNodeRelationResponse(item.storage_provider),
    };
  }

  private async getBreadcrumbForListParent(id: string, user: UserEntity) {
    const parent = await this.nodeRepo.findOne({
      where: { id, created_by: user.id, is_deleted: 0 },
      relations: { parent: true },
    });
    if (!parent) {
      return [];
    }
    return this.getNodeBreadcrumb(parent);
  }

  private async getNodeBreadcrumb(item: NodeEntity): Promise<NodeBreadcrumbItem[]> {
    if (!item.path) {
      return [this.toNodeBreadcrumbResponse(item)];
    }
    const items = await this.nodeRepo
      .getBuilder('breadcrumb')
      .leftJoinAndSelect('breadcrumb.parent', 'parent')
      .where('breadcrumb.path @> :path', { path: item.path })
      .andWhere('breadcrumb.is_deleted = 0')
      .orderBy('breadcrumb.depth', 'ASC')
      .getMany();
    return items.map((breadcrumbItem) =>
      this.toNodeBreadcrumbResponse(breadcrumbItem),
    );
  }

  private toNodeBreadcrumbResponse(item: NodeEntity): NodeBreadcrumbItem {
    return {
      id: item.id,
      name: item.name,
      type: item.type,
      parent_id: item.parent?.id ?? null,
      depth: item.depth,
    };
  }

  private toNodeRelationResponse(
    item: NodeEntity | StorageProviderEntity | null,
  ) {
    if (!item) {
      return null;
    }
    return {
      id: item.id,
      name: item.name,
      type: item.type,
    };
  }

  private getSafeSortBy(sortBy: string, extraFields: string[] = []) {
    return [
      'name',
      'type',
      'size',
      'created_at',
      'updated_at',
      ...extraFields,
    ].includes(sortBy)
      ? sortBy
      : 'created_at';
  }
}
