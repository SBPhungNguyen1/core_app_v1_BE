import { Injectable } from '@nestjs/common';
import * as path from 'path';
import { In } from 'typeorm';
import { NodeEntity } from 'src/common/entities/node.entity';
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
import { getPagination, throwError } from 'src/common/helpers';
import { I18nService } from 'nestjs-i18n';
import { NodeListDto } from './dto/node-list.dto';
import { NodeCreateFolderDto } from './dto/node-create-folder.dto';
import { NodeUploadDto } from './dto/node-upload.dto';
import { NodeMoveDto } from './dto/node-move.dto';
import { NodeCopyDto } from './dto/node-copy.dto';
import { NodeRenameDto } from './dto/node-rename.dto';

@Injectable()
export class NodeService {
  constructor(
    private readonly nodeRepo: NodeRepository,
    private readonly storageProviderService: StorageProviderService,
    private readonly i18n: I18nService,
  ) {}

  async list(data: NodeListDto, user: UserEntity) {
    const builder = this.nodeRepo
      .getBuilder('node')
      .leftJoinAndSelect('node.parent', 'parent')
      .leftJoinAndSelect('node.storage_provider', 'storage_provider')
      .where('node.created_by = :created_by', { created_by: user.id })
      .andWhere('node.is_deleted = 0');

    if (data.parent_id) {
      builder.andWhere('parent.id = :parent_id', {
        parent_id: data.parent_id,
      });
    } else {
      builder.andWhere('node.parent_id IS NULL');
    }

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

    const sortBy = this.getSafeSortBy(data.sort_by);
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

  async detail(id: string, user: UserEntity) {
    const item = await this.findActiveNode(id, user);
    return this.toNodeResponse(item);
  }

  async createFolder(data: NodeCreateFolderDto, user: UserEntity) {
    const name = this.normalizeName(data.name);
    const target = await this.resolveTargetFolder(
      data.parent_id,
      data.storage_provider_id,
      user,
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

    const item = this.nodeRepo.create({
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
    await this.nodeRepo.save(item);
    item.path = this.buildNodePath(item, target.parent);
    await this.nodeRepo.save(item);
    return this.toNodeResponse(item);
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
    );
    await this.ensureNameAvailable(
      name,
      'file',
      target.parent,
      target.provider,
      user,
    );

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

    const item = this.nodeRepo.create({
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
    await this.nodeRepo.save(item);
    item.path = this.buildNodePath(item, target.parent);
    await this.nodeRepo.save(item);
    return this.toNodeResponse(item);
  }

  async download(id: string, user: UserEntity) {
    const item = await this.findActiveNode(id, user);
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
        created_by: user.id,
        is_deleted: 0,
      },
      relations: { parent: true, storage_provider: true },
    });
    if (items.length === 0) {
      return throwError(this.i18n.t('index.data_not_found'));
    }

    const descendants = await this.findActiveDescendants(
      items.filter((item) => item.type === 'folder'),
      user,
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
  }

  async move(id: string, data: NodeMoveDto, user: UserEntity) {
    const item = await this.findActiveNode(id, user);
    const targetParent = data.parent_id
      ? await this.findActiveFolder(data.parent_id, user)
      : null;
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
    await this.nodeRepo.save(item);
    await this.updateDescendantsAfterMove(item, oldPath, oldKey, user);
    return this.toNodeResponse(item);
  }

  async copy(id: string, data: NodeCopyDto, user: UserEntity) {
    const item = await this.findActiveNode(id, user);
    const targetParent = data.parent_id
      ? await this.findActiveFolder(data.parent_id, user)
      : null;
    this.ensureSameProvider(item.storage_provider, targetParent);
    const provider = this.requireProvider(item);
    const name = data.name ? this.normalizeName(data.name) : item.name;
    await this.ensureNameAvailable(
      name,
      item.type,
      targetParent,
      provider,
      user,
    );

    const storageClient = await this.getStorageClientByProvider(provider);
    const copied = await this.copyNodeRecursive(
      item,
      name,
      targetParent,
      storageClient,
      user,
    );
    return this.toNodeResponse(copied);
  }

  async rename(id: string, data: NodeRenameDto, user: UserEntity) {
    const item = await this.findActiveNode(id, user);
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
    const oldPath = item.path;
    const oldKey = item.storage_key;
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
    await this.nodeRepo.save(item);
    await this.updateDescendantsAfterMove(item, oldPath, oldKey, user);
    return this.toNodeResponse(item);
  }

  async getStorageClient(storageProviderId: string, user: UserEntity) {
    const storageProvider = await this.storageProviderService.findMyOneById(
      storageProviderId,
      user,
    );
    return this.getStorageClientByProvider(storageProvider);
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
  ): Promise<{ parent: NodeEntity | null; provider: StorageProviderEntity }> {
    if (parentId) {
      const parent = await this.findActiveFolder(parentId, user);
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

  private async findActiveFolder(id: string, user: UserEntity) {
    const item = await this.findActiveNode(id, user);
    if (item.type !== 'folder') {
      return throwError(
        this.i18n.t('index.invalid_', { args: { o: 'folder' } }),
      );
    }
    return item;
  }

  private async ensureNameAvailable(
    name: string,
    type: 'file' | 'folder',
    parent: NodeEntity | null,
    provider: StorageProviderEntity,
    user: UserEntity,
    excludeId?: string,
  ) {
    const builder = this.nodeRepo
      .getBuilder('node')
      .leftJoin('node.parent', 'parent')
      .leftJoin('node.storage_provider', 'storage_provider')
      .where('node.created_by = :created_by', { created_by: user.id })
      .andWhere('node.is_deleted = 0')
      .andWhere('node.name = :name', { name })
      .andWhere('node.type = :type', { type })
      .andWhere('storage_provider.id = :provider_id', {
        provider_id: provider.id,
      });

    if (parent) {
      builder.andWhere('parent.id = :parent_id', { parent_id: parent.id });
    } else {
      builder.andWhere('node.parent_id IS NULL');
    }
    if (excludeId) {
      builder.andWhere('node.id != :exclude_id', { exclude_id: excludeId });
    }
    if (await builder.getExists()) {
      return throwError(this.i18n.t('index._exists', { args: { o: 'name' } }));
    }
  }

  private async findActiveDescendants(folders: NodeEntity[], user: UserEntity) {
    const paths = folders
      .map((item) => item.path)
      .filter((item): item is string => !!item);
    if (paths.length === 0) {
      return [];
    }

    const builder = this.nodeRepo
      .getBuilder('node')
      .leftJoinAndSelect('node.parent', 'parent')
      .leftJoinAndSelect('node.storage_provider', 'storage_provider')
      .where('node.created_by = :created_by', { created_by: user.id })
      .andWhere('node.is_deleted = 0');

    const descendantWheres = paths.map((nodePath, index) => {
      builder.setParameter(`path_${index}`, nodePath);
      return `(node.path <@ :path_${index} AND node.path != :path_${index})`;
    });
    builder.andWhere(`(${descendantWheres.join(' OR ')})`);
    return builder.getMany();
  }

  private async findDirectChildren(item: NodeEntity, user: UserEntity) {
    return this.nodeRepo.find({
      where: {
        parent: { id: item.id },
        created_by: user.id,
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
  ): Promise<NodeEntity> {
    const storageInfo = await storageClient.copyNode({
      key: this.requireStorageKey(source),
      name,
      type: source.type,
      destinationParentKey: this.getStorageParentKey(targetParent),
    });
    const provider = this.requireProvider(source);
    const copied = this.nodeRepo.create({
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
    await this.nodeRepo.save(copied);
    copied.path = this.buildNodePath(copied, targetParent);
    await this.nodeRepo.save(copied);

    if (source.type === 'folder') {
      const children = await this.findDirectChildren(source, user);
      for (const child of children) {
        await this.copyNodeRecursive(
          child,
          child.name,
          copied,
          storageClient,
          user,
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
  ) {
    if (item.type !== 'folder' || !oldPath || !item.path) {
      return;
    }
    const descendants = await this.findActiveDescendants(
      [{ ...item, path: oldPath }],
      user,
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
      await this.nodeRepo.save(descendants);
    }
  }

  private ensureSameProvider(
    sourceProvider: StorageProviderEntity | null,
    targetParent: NodeEntity | null,
  ) {
    if (
      targetParent?.storage_provider &&
      sourceProvider?.id !== targetParent.storage_provider.id
    ) {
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

  private toNodeResponse(item: NodeEntity) {
    return {
      ...item,
      parent: this.toNodeRelationResponse(item.parent),
      storage_provider: this.toNodeRelationResponse(item.storage_provider),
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

  private getSafeSortBy(sortBy: string) {
    return ['name', 'type', 'size', 'created_at', 'updated_at'].includes(sortBy)
      ? sortBy
      : 'created_at';
  }
}
