import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Readable } from 'stream';
import { StorageProviderType } from 'src/common/entities/storage-provider.entity';
import { createStorageClient } from 'src/common/storage';

jest.mock('src/common/helpers', () => ({
  throwError: (message: string) => {
    throw new BadRequestException(message);
  },
  getPagination: async (
    builder: {
      orderBy: jest.Mock;
      skip: jest.Mock;
      take: jest.Mock;
      getManyAndCount: jest.Mock;
      getMany: jest.Mock;
    },
    page: number,
    limit: number,
    orderBy: string,
    order: 'ASC' | 'DESC',
  ) => {
    if (limit === -1) {
      const items = await builder.orderBy(orderBy, order).getMany();
      return { items, total: items.length };
    }
    const [items, total] = await builder
      .orderBy(orderBy, order)
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total };
  },
  dateNow: () => ({
    subtract: () => ({
      toDate: () => new Date('2026-05-11T00:00:00.000Z'),
    }),
  }),
}));

jest.mock('../storage-provider/storage-provider.service', () => ({
  StorageProviderService: class StorageProviderService {},
}));

jest.mock('src/common/storage', () => ({
  createStorageClient: jest.fn(),
}));

import { NodeService } from './node.service';

const user = { id: 'user-1' };
const provider = {
  id: 'provider-1',
  type: StorageProviderType.MINIO,
  config: {},
  created_by: user.id,
};

function createBuilder(
  options: {
    exists?: boolean;
    many?: unknown[];
    manyAndCount?: [unknown[], number];
  } = {},
) {
  return {
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    leftJoin: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    setParameter: jest.fn().mockReturnThis(),
    getExists: jest.fn().mockResolvedValue(options.exists ?? false),
    getMany: jest.fn().mockResolvedValue(options.many ?? []),
    getManyAndCount: jest
      .fn()
      .mockResolvedValue(options.manyAndCount ?? [[], 0]),
    getRawOne: jest.fn().mockResolvedValue({ size: 0 }),
  };
}

describe('NodeService', () => {
  let service: NodeService;
  let nodeRepo: {
    create: jest.Mock;
    save: jest.Mock;
    find: jest.Mock;
    findOne: jest.Mock;
    getBuilder: jest.Mock;
    createQueryBuilder: jest.Mock;
    delete: jest.Mock;
    manager: {
      transaction: jest.Mock;
    };
  };
  let storageProviderService: {
    getDefaultStorageProvider: jest.Mock;
    findMyOneById: jest.Mock;
    getStorageProviderConfig: jest.Mock;
  };
  let configService: {
    get: jest.Mock;
  };
  let storageClient: {
    ensureReady: jest.Mock;
    createFolder: jest.Mock;
    uploadFile: jest.Mock;
    getFileStream: jest.Mock;
    moveNode: jest.Mock;
    copyNode: jest.Mock;
    deleteNode: jest.Mock;
  };
  let spiceDbService: {
    syncNodeRelationships: jest.Mock;
    deleteNodeRelationships: jest.Mock;
    deleteNodeParentRelation: jest.Mock;
    touchNodeParentRelation: jest.Mock;
    checkNodePermission: jest.Mock;
  };
  let fileActivityService: {
    recordNodeActivity: jest.Mock;
  };
  let idCounter: number;

  beforeEach(async () => {
    idCounter = 1;
    nodeRepo = {
      create: jest.fn((data) => ({ ...data })),
      save: jest.fn(async (item) => {
        if (Array.isArray(item)) {
          return item;
        }
        item.id ??= `node-${idCounter++}`;
        return item;
      }),
      find: jest.fn(),
      findOne: jest.fn(),
      getBuilder: jest.fn(() => createBuilder()),
      createQueryBuilder: jest.fn(() => createBuilder()),
      delete: jest.fn(),
      manager: {
        transaction: jest.fn(async (operation) =>
          operation({ getRepository: () => nodeRepo }),
        ),
      },
    };
    storageProviderService = {
      getDefaultStorageProvider: jest.fn().mockResolvedValue(provider),
      findMyOneById: jest.fn().mockResolvedValue(provider),
      getStorageProviderConfig: jest.fn().mockReturnValue({}),
    };
    configService = {
      get: jest.fn((key: string) =>
        key === 'NODE_STORAGE_QUOTA_BYTES' ? '16106127360' : undefined,
      ),
    };
    storageClient = {
      ensureReady: jest.fn().mockResolvedValue(undefined),
      createFolder: jest.fn().mockResolvedValue({
        key: 'Documents/',
        name: 'Documents',
        type: 'folder',
        size: 0,
      }),
      uploadFile: jest.fn().mockResolvedValue({
        key: 'hello.txt',
        name: 'hello.txt',
        type: 'file',
        size: 5,
        checksum: 'etag',
      }),
      getFileStream: jest.fn().mockResolvedValue(Readable.from(['hello'])),
      moveNode: jest.fn().mockResolvedValue({
        key: 'Archive/Documents/',
        name: 'Documents',
        type: 'folder',
      }),
      copyNode: jest.fn().mockResolvedValue({
        key: 'Documents-copy/',
        name: 'Documents',
        type: 'folder',
      }),
      deleteNode: jest.fn(),
    };
    spiceDbService = {
      syncNodeRelationships: jest.fn().mockResolvedValue(undefined),
      deleteNodeRelationships: jest.fn().mockResolvedValue(undefined),
      deleteNodeParentRelation: jest.fn().mockResolvedValue(undefined),
      touchNodeParentRelation: jest.fn().mockResolvedValue(undefined),
      checkNodePermission: jest.fn().mockResolvedValue(true),
    };
    fileActivityService = {
      recordNodeActivity: jest.fn().mockResolvedValue(null),
    };
    jest.mocked(createStorageClient).mockReturnValue(storageClient as never);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NodeService,
        { provide: 'NodeRepository', useValue: nodeRepo },
        {
          provide: 'StorageProviderService',
          useValue: storageProviderService,
        },
        {
          provide: 'I18nService',
          useValue: {
            t: jest.fn((key: string) => key),
          },
        },
      ],
    })
      .overrideProvider(NodeService)
      .useFactory({
        factory: () =>
          new NodeService(
            nodeRepo as never,
            storageProviderService as never,
            { t: jest.fn((key: string) => key) } as never,
            spiceDbService as never,
            configService as never,
            fileActivityService as never,
          ),
      })
      .compile();

    service = module.get<NodeService>(NodeService);
  });

  it('creates a root folder with storage metadata and ltree path', async () => {
    const item = await service.createFolder(
      { name: 'Documents' },
      user as never,
    );

    expect(storageProviderService.getDefaultStorageProvider).toHaveBeenCalled();
    expect(storageClient.createFolder).toHaveBeenCalledWith({
      name: 'Documents',
      parentKey: undefined,
    });
    expect(item.type).toBe('folder');
    expect(item.is_root).toBe(1);
    expect(item.path).toBe('node_1');
    expect(spiceDbService.syncNodeRelationships).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'node-1', path: 'node_1' }),
      { syncOwner: true },
    );
    expect(fileActivityService.recordNodeActivity).toHaveBeenCalledWith({
      node: expect.objectContaining({
        id: 'node-1',
        name: 'Documents',
        type: 'folder',
      }),
      action: 'create_folder',
      actorUserId: user.id,
      metadata: {
        parent_id: null,
      },
    });
  });

  it('creates a folder inside a shared folder with parent inheritance only', async () => {
    const parent = {
      id: 'parent-1',
      name: 'Shared',
      type: 'folder',
      path: 'parent_1',
      depth: 0,
      storage_key: 'Shared/',
      storage_provider: provider,
      created_by: 'owner-2',
    };
    nodeRepo.findOne.mockResolvedValueOnce(parent);
    storageClient.createFolder.mockResolvedValueOnce({
      key: 'Shared/Documents/',
      name: 'Documents',
      type: 'folder',
      size: 0,
    });

    const item = await service.createFolder(
      { name: 'Documents', parent_id: parent.id },
      user as never,
    );

    expect(spiceDbService.checkNodePermission).toHaveBeenCalledWith(
      parent.id,
      user.id,
      'edit',
    );
    expect(storageClient.createFolder).toHaveBeenCalledWith({
      name: 'Documents',
      parentKey: 'Shared/',
    });
    expect(item.path).toBe('parent_1.node_1');
    expect(spiceDbService.syncNodeRelationships).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'node-1', parent }),
      { syncOwner: false },
    );
  });

  it('rolls back created folder storage when SpiceDB sync fails', async () => {
    spiceDbService.syncNodeRelationships.mockRejectedValueOnce(
      new Error('spicedb failed'),
    );

    await expect(
      service.createFolder({ name: 'Documents' }, user as never),
    ).rejects.toThrow('spicedb failed');

    expect(nodeRepo.manager.transaction).toHaveBeenCalled();
    expect(storageClient.deleteNode).toHaveBeenCalledWith('Documents/');
  });

  it('limits parent and storage provider fields in list results', async () => {
    const parent = {
      id: 'parent-1',
      name: 'Parent',
      type: 'folder',
      storage_key: 'Parent/',
      storage_provider: provider,
    };
    const item = {
      id: 'node-1',
      name: 'Documents',
      type: 'folder',
      parent,
      storage_provider: {
        ...provider,
        name: 'MinIO Storage',
        config: { secret_key: 'secret' },
        status: 1,
      },
    };
    nodeRepo.getBuilder.mockReturnValueOnce(
      createBuilder({ manyAndCount: [[item], 1] }),
    );

    const result = await service.list(
      {
        page: 1,
        limit: 10,
        sort_by: 'created_at',
        sort_order: 'DESC',
        storage_provider_id: provider.id,
      },
      user as never,
    );

    expect(result.items[0].parent).toEqual({
      id: 'parent-1',
      name: 'Parent',
      type: 'folder',
    });
    expect(result.items[0].storage_provider).toEqual({
      id: 'provider-1',
      name: 'MinIO Storage',
      type: StorageProviderType.MINIO,
    });
  });

  it('lists root nodes when parent_id is not provided', async () => {
    const builder = createBuilder({ manyAndCount: [[], 0] });
    nodeRepo.getBuilder.mockReturnValueOnce(builder);

    const result = await service.list(
      {
        page: 1,
        limit: 10,
        sort_by: 'created_at',
        sort_order: 'DESC',
        storage_provider_id: provider.id,
      },
      user as never,
    );

    expect(builder.andWhere).toHaveBeenCalledWith(
      'storage_provider.id = :storage_provider_id',
      {
        storage_provider_id: provider.id,
      },
    );
    expect(builder.andWhere).toHaveBeenCalledWith('node.parent_id IS NULL');
    expect(builder.andWhere).not.toHaveBeenCalledWith(
      'parent.id = :parent_id',
      expect.anything(),
    );
    expect(result.breadcrumb).toEqual([]);
  });

  it('lists only direct children when parent_id is provided', async () => {
    const builder = createBuilder({ manyAndCount: [[], 0] });
    nodeRepo.getBuilder.mockReturnValueOnce(builder);

    await service.list(
      {
        page: 1,
        limit: 10,
        sort_by: 'created_at',
        sort_order: 'DESC',
        parent_id: 'parent-1',
        storage_provider_id: provider.id,
      },
      user as never,
    );

    expect(builder.andWhere).toHaveBeenCalledWith(
      'storage_provider.id = :storage_provider_id',
      {
        storage_provider_id: provider.id,
      },
    );
    expect(builder.andWhere).toHaveBeenCalledWith('parent.id = :parent_id', {
      parent_id: 'parent-1',
    });
    expect(builder.andWhere).not.toHaveBeenCalledWith(
      'node.path <@ :parent_path',
      expect.anything(),
    );
  });

  it('returns breadcrumb to the current folder in list results', async () => {
    const listBuilder = createBuilder({ manyAndCount: [[], 0] });
    const breadcrumbBuilder = createBuilder({
      many: [
        {
          id: 'root-1',
          name: 'Root',
          type: 'folder',
          depth: 0,
          parent: null,
        },
        {
          id: 'parent-1',
          name: 'Parent',
          type: 'folder',
          depth: 1,
          parent: { id: 'root-1' },
        },
      ],
    });
    nodeRepo.getBuilder
      .mockReturnValueOnce(listBuilder)
      .mockReturnValueOnce(breadcrumbBuilder);
    nodeRepo.findOne.mockResolvedValueOnce({
      id: 'parent-1',
      name: 'Parent',
      type: 'folder',
      path: 'root_1.parent_1',
      depth: 1,
      parent: { id: 'root-1' },
    });

    const result = await service.list(
      {
        page: 1,
        limit: 10,
        sort_by: 'created_at',
        sort_order: 'DESC',
        parent_id: 'parent-1',
        storage_provider_id: provider.id,
      },
      user as never,
    );

    expect(breadcrumbBuilder.where).toHaveBeenCalledWith(
      'breadcrumb.path @> :path',
      { path: 'root_1.parent_1' },
    );
    expect(result.breadcrumb).toEqual([
      {
        id: 'root-1',
        name: 'Root',
        type: 'folder',
        parent_id: null,
        depth: 0,
      },
      {
        id: 'parent-1',
        name: 'Parent',
        type: 'folder',
        parent_id: 'root-1',
        depth: 1,
      },
    ]);
  });

  it('returns storage quota bytes in storage info', async () => {
    const statsBuilder = createBuilder();
    statsBuilder.getRawOne.mockResolvedValueOnce({
      size: '10',
      total_file: '2',
      total_folder: '1',
    });
    const usageBuilder = createBuilder();
    usageBuilder.getRawOne.mockResolvedValueOnce({ size: '7' });
    nodeRepo.getBuilder
      .mockReturnValueOnce(statsBuilder)
      .mockReturnValueOnce(usageBuilder);
    configService.get.mockReturnValueOnce('15');

    const result = await service.storageInfo(
      { storage_provider_id: provider.id },
      user as never,
    );

    expect(result).toEqual({
      size: 10,
      total_file: 2,
      total_folder: 1,
      storage_quota: {
        limit_bytes: 15,
        used_bytes: 7,
        remaining_bytes: 8,
      },
    });
  });

  it('lists trash nodes within the retention window for the current user', async () => {
    const deletedAt = new Date('2026-06-01T00:00:00.000Z');
    const item = {
      id: 'node-1',
      name: 'old.txt',
      type: 'file',
      deleted_at: deletedAt,
      parent: null,
      storage_provider: {
        ...provider,
        name: 'MinIO Storage',
      },
    };
    const builder = createBuilder({ manyAndCount: [[item], 1] });
    nodeRepo.getBuilder.mockReturnValueOnce(builder);

    const result = await service.trashList(
      {
        page: 1,
        limit: 10,
        sort_by: 'deleted_at',
        sort_order: 'DESC',
        storage_provider_id: provider.id,
        type: 'file',
        name: 'old',
      },
      user as never,
    );

    expect(builder.where).toHaveBeenCalledWith(
      'node.created_by = :created_by',
      {
        created_by: user.id,
      },
    );
    expect(builder.andWhere).toHaveBeenCalledWith('node.is_deleted = 1');
    expect(builder.andWhere).toHaveBeenCalledWith(
      'node.deleted_at >= :deleted_at',
      { deleted_at: new Date('2026-05-11T00:00:00.000Z') },
    );
    expect(builder.andWhere).toHaveBeenCalledWith(
      '(parent.id IS NULL OR parent.is_deleted = 0 OR parent.deleted_at < :deleted_at)',
      { deleted_at: new Date('2026-05-11T00:00:00.000Z') },
    );
    expect(builder.andWhere).toHaveBeenCalledWith(
      'storage_provider.id = :storage_provider_id',
      { storage_provider_id: provider.id },
    );
    expect(builder.andWhere).toHaveBeenCalledWith('node.type = :type', {
      type: 'file',
    });
    expect(builder.andWhere).toHaveBeenCalledWith('node.name LIKE :name', {
      name: '%old%',
    });
    expect(builder.orderBy).toHaveBeenCalledWith('node.deleted_at', 'DESC');
    expect(result.items[0].deleted_at).toBe(deletedAt);
  });

  it('limits parent and storage provider fields in detail results', async () => {
    nodeRepo.findOne.mockResolvedValue({
      id: 'node-1',
      name: 'hello.txt',
      type: 'file',
      path: 'root_1.parent_1.node_1',
      depth: 2,
      parent: {
        id: 'parent-1',
        name: 'Parent',
        type: 'folder',
        storage_key: 'Parent/',
      },
      storage_provider: {
        ...provider,
        name: 'MinIO Storage',
        config: { secret_key: 'secret' },
        status: 1,
      },
    });
    const breadcrumbBuilder = createBuilder({
      many: [
        {
          id: 'root-1',
          name: 'Root',
          type: 'folder',
          depth: 0,
          parent: null,
        },
        {
          id: 'parent-1',
          name: 'Parent',
          type: 'folder',
          depth: 1,
          parent: { id: 'root-1' },
        },
        {
          id: 'node-1',
          name: 'hello.txt',
          type: 'file',
          depth: 2,
          parent: { id: 'parent-1' },
        },
      ],
    });
    nodeRepo.getBuilder.mockReturnValueOnce(breadcrumbBuilder);

    const result = await service.detail('node-1', user as never);

    expect(spiceDbService.checkNodePermission).toHaveBeenCalledWith(
      'node-1',
      user.id,
      'view',
    );
    expect(result.parent).toEqual({
      id: 'parent-1',
      name: 'Parent',
      type: 'folder',
    });
    expect(result.storage_provider).toEqual({
      id: 'provider-1',
      name: 'MinIO Storage',
      type: StorageProviderType.MINIO,
    });
    expect(result.breadcrumb).toEqual([
      {
        id: 'root-1',
        name: 'Root',
        type: 'folder',
        parent_id: null,
        depth: 0,
      },
      {
        id: 'parent-1',
        name: 'Parent',
        type: 'folder',
        parent_id: 'root-1',
        depth: 1,
      },
      {
        id: 'node-1',
        name: 'hello.txt',
        type: 'file',
        parent_id: 'parent-1',
        depth: 2,
      },
    ]);
  });

  it('uploads a file into the default provider', async () => {
    const item = await service.uploadFile(
      {},
      {
        originalname: 'hello.txt',
        mimetype: 'text/plain',
        size: 5,
        buffer: Buffer.from('hello'),
      } as Express.Multer.File,
      user as never,
    );

    expect(storageClient.uploadFile).toHaveBeenCalledWith({
      name: 'hello.txt',
      parentKey: undefined,
      body: Buffer.from('hello'),
      size: 5,
      mimeType: 'text/plain',
    });
    expect(item.extension).toBe('txt');
    expect(item.checksum).toBe('etag');
    expect(fileActivityService.recordNodeActivity).toHaveBeenCalledWith({
      node: expect.objectContaining({
        id: 'node-1',
        name: 'hello.txt',
        type: 'file',
      }),
      action: 'upload',
      actorUserId: user.id,
      metadata: {
        size: 5,
        mime_type: 'text/plain',
      },
    });
  });

  it('uploads a file into a shared folder when the user has edit permission', async () => {
    const parent = {
      id: 'parent-1',
      name: 'Shared',
      type: 'folder',
      path: 'parent_1',
      depth: 0,
      storage_key: 'Shared/',
      storage_provider: provider,
      created_by: 'owner-2',
    };
    nodeRepo.findOne.mockResolvedValueOnce(parent);

    await service.uploadFile(
      { parent_id: parent.id },
      {
        originalname: 'hello.txt',
        mimetype: 'text/plain',
        size: 5,
        buffer: Buffer.from('hello'),
      } as Express.Multer.File,
      user as never,
    );

    expect(spiceDbService.checkNodePermission).toHaveBeenCalledWith(
      parent.id,
      user.id,
      'edit',
    );
    expect(storageClient.uploadFile).toHaveBeenCalledWith(
      expect.objectContaining({ parentKey: 'Shared/' }),
    );
    expect(spiceDbService.syncNodeRelationships).toHaveBeenCalledWith(
      expect.objectContaining({ parent }),
      { syncOwner: false },
    );
  });

  it('rejects file uploads that exceed the storage quota', async () => {
    const nameBuilder = createBuilder({ exists: false });
    const usageBuilder = createBuilder();
    usageBuilder.getRawOne.mockResolvedValueOnce({ size: '16106127358' });
    nodeRepo.getBuilder
      .mockReturnValueOnce(nameBuilder)
      .mockReturnValueOnce(usageBuilder);

    await expect(
      service.uploadFile(
        {},
        {
          originalname: 'hello.txt',
          mimetype: 'text/plain',
          size: 5,
          buffer: Buffer.from('hello'),
        } as Express.Multer.File,
        user as never,
      ),
    ).rejects.toThrow('Storage quota exceeded');

    expect(storageClient.uploadFile).not.toHaveBeenCalled();
  });

  it('removes created folder storage when folder DB save fails', async () => {
    nodeRepo.save.mockRejectedValueOnce(new Error('db failed'));

    await expect(
      service.createFolder({ name: 'Documents' }, user as never),
    ).rejects.toThrow('db failed');
    expect(storageClient.createFolder).toHaveBeenCalledWith({
      name: 'Documents',
      parentKey: undefined,
    });
    expect(storageClient.deleteNode).toHaveBeenCalledWith('Documents/');
  });

  it('removes uploaded file storage when file DB save fails', async () => {
    nodeRepo.save.mockRejectedValueOnce(new Error('db failed'));

    await expect(
      service.uploadFile(
        {},
        {
          originalname: 'hello.txt',
          mimetype: 'text/plain',
          size: 5,
          buffer: Buffer.from('hello'),
        } as Express.Multer.File,
        user as never,
      ),
    ).rejects.toThrow('db failed');
    expect(storageClient.uploadFile).toHaveBeenCalledWith({
      name: 'hello.txt',
      parentKey: undefined,
      body: Buffer.from('hello'),
      size: 5,
      mimeType: 'text/plain',
    });
    expect(storageClient.deleteNode).toHaveBeenCalledWith('hello.txt');
  });

  it('rolls back uploaded file storage when SpiceDB sync fails', async () => {
    spiceDbService.syncNodeRelationships.mockRejectedValueOnce(
      new Error('spicedb failed'),
    );

    await expect(
      service.uploadFile(
        {},
        {
          originalname: 'hello.txt',
          mimetype: 'text/plain',
          size: 5,
          buffer: Buffer.from('hello'),
        } as Express.Multer.File,
        user as never,
      ),
    ).rejects.toThrow('spicedb failed');

    expect(storageClient.deleteNode).toHaveBeenCalledWith('hello.txt');
  });

  it('rejects duplicate names in the same folder and provider', async () => {
    nodeRepo.getBuilder.mockReturnValueOnce(createBuilder({ exists: true }));

    await expect(
      service.createFolder({ name: 'Documents' }, user as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(storageClient.createFolder).not.toHaveBeenCalled();
  });

  it('downloads files only', async () => {
    nodeRepo.findOne.mockResolvedValue({
      id: 'node-1',
      type: 'file',
      name: 'hello.txt',
      mime_type: 'text/plain',
      storage_key: 'hello.txt',
      storage_provider: provider,
    });

    const result = await service.download('node-1', user as never);

    expect(storageClient.getFileStream).toHaveBeenCalledWith('hello.txt');
    expect(result.node.name).toBe('hello.txt');
  });

  it('rejects folder downloads', async () => {
    nodeRepo.findOne.mockResolvedValue({
      id: 'node-1',
      type: 'folder',
      name: 'Documents',
      storage_key: 'Documents/',
      storage_provider: provider,
    });

    await expect(
      service.download('node-1', user as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(storageClient.getFileStream).not.toHaveBeenCalled();
  });

  it('soft-deletes nodes and descendants without deleting provider objects', async () => {
    const folder = {
      id: 'node-1',
      type: 'folder',
      path: 'node_1',
      is_deleted: 0,
      storage_provider: provider,
    };
    const child = {
      id: 'node-2',
      type: 'file',
      path: 'node_1.node_2',
      is_deleted: 0,
      storage_provider: provider,
      created_by: 'editor-2',
    };
    const descendantsBuilder = createBuilder({ many: [child] });
    nodeRepo.find.mockResolvedValue([folder]);
    nodeRepo.createQueryBuilder.mockReturnValueOnce(descendantsBuilder);

    await service.delete(['node-1'], user as never);

    expect(folder.is_deleted).toBe(1);
    expect(child.is_deleted).toBe(1);
    expect(descendantsBuilder.where).toHaveBeenCalledWith('1 = 1');
    expect(storageClient.deleteNode).not.toHaveBeenCalled();
    expect(nodeRepo.save).toHaveBeenCalledWith([folder, child]);
    expect(fileActivityService.recordNodeActivity).toHaveBeenCalledTimes(2);
    expect(fileActivityService.recordNodeActivity).toHaveBeenCalledWith({
      node: folder,
      action: 'delete',
      actorUserId: user.id,
      metadata: {
        deleted_at: expect.any(String),
      },
    });
  });

  it('rejects restore when SpiceDB sync fails inside the transaction', async () => {
    const folder = {
      id: 'node-1',
      type: 'folder',
      name: 'Documents',
      path: 'node_1',
      depth: 0,
      is_deleted: 1,
      deleted_by: user.id,
      deleted_at: new Date('2026-06-01T00:00:00.000Z'),
      parent: null,
      storage_provider: provider,
    };
    nodeRepo.find.mockResolvedValueOnce([folder]);
    nodeRepo.getBuilder.mockReturnValueOnce(createBuilder({ exists: false }));
    spiceDbService.syncNodeRelationships.mockRejectedValueOnce(
      new Error('spicedb failed'),
    );

    await expect(
      service.restoreTrash(['node-1'], user as never),
    ).rejects.toThrow('spicedb failed');
    expect(nodeRepo.manager.transaction).toHaveBeenCalled();
  });

  it('restores trash nodes and descendants', async () => {
    const folder = {
      id: 'node-1',
      type: 'folder',
      name: 'Documents',
      path: 'node_1',
      depth: 0,
      is_deleted: 1,
      deleted_by: user.id,
      deleted_at: new Date('2026-06-01T00:00:00.000Z'),
      parent: null,
      storage_provider: provider,
    };
    const child = {
      id: 'node-2',
      type: 'file',
      name: 'hello.txt',
      path: 'node_1.node_2',
      depth: 1,
      is_deleted: 1,
      deleted_by: user.id,
      deleted_at: new Date('2026-06-01T00:00:00.000Z'),
      parent: folder,
      storage_provider: provider,
    };
    nodeRepo.find.mockResolvedValueOnce([folder]);
    nodeRepo.createQueryBuilder.mockReturnValueOnce(
      createBuilder({ many: [child] }),
    );
    nodeRepo.getBuilder
      .mockReturnValueOnce(createBuilder({ exists: false }))
      .mockReturnValueOnce(createBuilder({ exists: false }));

    await service.restoreTrash(['node-1'], user as never);

    expect(folder.is_deleted).toBe(0);
    expect(folder.deleted_by).toBeNull();
    expect(folder.deleted_at).toBeNull();
    expect(child.is_deleted).toBe(0);
    expect(child.parent).toBe(folder);
    expect(child.path).toBe('node_1.node_2');
    expect(nodeRepo.manager.transaction).toHaveBeenCalled();
    expect(nodeRepo.save).toHaveBeenCalledWith([folder, child]);
  });

  it('restores trash nodes to root when their deleted parent is outside the restore batch', async () => {
    const deletedParent = {
      id: 'parent-1',
      type: 'folder',
      name: 'Parent',
      path: 'parent_1',
      depth: 0,
      is_deleted: 1,
      storage_provider: provider,
    };
    const child = {
      id: 'node-1',
      type: 'file',
      name: 'hello.txt',
      path: 'parent_1.node_1',
      depth: 1,
      is_deleted: 1,
      deleted_by: user.id,
      deleted_at: new Date('2026-06-01T00:00:00.000Z'),
      parent: deletedParent,
      storage_provider: provider,
    };
    nodeRepo.find.mockResolvedValueOnce([child]);
    nodeRepo.getBuilder.mockReturnValueOnce(createBuilder({ exists: false }));

    await service.restoreTrash(['node-1'], user as never);

    expect(child.parent).toBeNull();
    expect(child.is_root).toBe(1);
    expect(child.depth).toBe(0);
    expect(child.path).toBe('node_1');
    expect(spiceDbService.syncNodeRelationships).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'node-1', parent: null }),
      { previousParentId: 'parent-1' },
    );
  });

  it('rejects restore when restored nodes would exceed the storage quota', async () => {
    const child = {
      id: 'node-1',
      type: 'file',
      name: 'hello.txt',
      path: 'node_1',
      depth: 0,
      size: 5,
      is_deleted: 1,
      deleted_by: user.id,
      deleted_at: new Date('2026-06-01T00:00:00.000Z'),
      parent: null,
      storage_provider: provider,
    };
    const nameBuilder = createBuilder({ exists: false });
    const usageBuilder = createBuilder();
    usageBuilder.getRawOne.mockResolvedValueOnce({ size: '16106127358' });
    nodeRepo.find.mockResolvedValueOnce([child]);
    nodeRepo.getBuilder
      .mockReturnValueOnce(nameBuilder)
      .mockReturnValueOnce(usageBuilder);

    await expect(
      service.restoreTrash(['node-1'], user as never),
    ).rejects.toThrow('Storage quota exceeded');

    expect(nodeRepo.save).not.toHaveBeenCalledWith([child]);
  });

  it('rejects restore when an active node has the same name in the target scope', async () => {
    const child = {
      id: 'node-1',
      type: 'file',
      name: 'hello.txt',
      path: 'node_1',
      depth: 0,
      is_deleted: 1,
      deleted_by: user.id,
      deleted_at: new Date('2026-06-01T00:00:00.000Z'),
      parent: null,
      storage_provider: provider,
    };
    nodeRepo.find.mockResolvedValueOnce([child]);
    nodeRepo.getBuilder.mockReturnValueOnce(createBuilder({ exists: true }));

    await expect(
      service.restoreTrash(['node-1'], user as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(nodeRepo.save).not.toHaveBeenCalledWith([child]);
  });

  it('rejects restore when two trash items would conflict in the same target scope', async () => {
    const first = {
      id: 'node-1',
      type: 'file',
      name: 'hello.txt',
      path: 'node_1',
      depth: 0,
      is_deleted: 1,
      deleted_by: user.id,
      deleted_at: new Date('2026-06-01T00:00:00.000Z'),
      parent: null,
      storage_provider: provider,
    };
    const second = {
      id: 'node-2',
      type: 'file',
      name: 'hello.txt',
      path: 'node_2',
      depth: 0,
      is_deleted: 1,
      deleted_by: user.id,
      deleted_at: new Date('2026-06-01T00:00:00.000Z'),
      parent: null,
      storage_provider: provider,
    };
    nodeRepo.find.mockResolvedValueOnce([first, second]);
    nodeRepo.getBuilder
      .mockReturnValueOnce(createBuilder({ exists: false }))
      .mockReturnValueOnce(createBuilder({ exists: false }));

    await expect(
      service.restoreTrash(['node-1', 'node-2'], user as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(nodeRepo.save).not.toHaveBeenCalledWith([first, second]);
  });

  it('moves a folder and updates descendant path/storage key', async () => {
    const folder = {
      id: 'node-1',
      type: 'folder',
      name: 'Documents',
      path: 'node_1',
      depth: 0,
      storage_key: 'Documents/',
      storage_provider: provider,
      parent: null,
      created_by: user.id,
    };
    const targetParent = {
      id: 'node-3',
      type: 'folder',
      name: 'Archive',
      path: 'node_3',
      depth: 0,
      storage_key: 'Archive/',
      storage_provider: provider,
    };
    const child = {
      id: 'node-2',
      type: 'file',
      path: 'node_1.node_2',
      depth: 1,
      storage_key: 'Documents/hello.txt',
      storage_provider: provider,
    };
    nodeRepo.findOne
      .mockResolvedValueOnce(folder)
      .mockResolvedValueOnce(targetParent);
    nodeRepo.getBuilder.mockReturnValueOnce(createBuilder({ exists: false }));
    nodeRepo.createQueryBuilder.mockReturnValueOnce(
      createBuilder({ many: [child] }),
    );

    const moved = await service.move(
      'node-1',
      { parent_id: 'node-3' },
      user as never,
    );

    expect(storageClient.moveNode).toHaveBeenCalledWith({
      key: 'Documents/',
      name: 'Documents',
      type: 'folder',
      destinationParentKey: 'Archive/',
    });
    expect(moved.path).toBe('node_3.node_1');
    expect(child.path).toBe('node_3.node_1.node_2');
    expect(child.storage_key).toBe('Archive/Documents/hello.txt');
    expect(fileActivityService.recordNodeActivity).toHaveBeenCalledWith({
      node: expect.objectContaining({
        id: 'node-1',
        parent: targetParent,
      }),
      action: 'move',
      actorUserId: user.id,
      metadata: {
        previous_parent_id: null,
        current_parent_id: targetParent.id,
      },
    });
  });

  it('syncs SpiceDB parent relation when moving between shared folders', async () => {
    const oldParent = {
      id: 'node-old-parent',
      type: 'folder',
      name: 'Old',
      path: 'node_old_parent',
      depth: 0,
      storage_key: 'Old/',
      storage_provider: provider,
    };
    const folder = {
      id: 'node-1',
      type: 'folder',
      name: 'Documents',
      path: 'node_old_parent.node_1',
      depth: 1,
      storage_key: 'Old/Documents/',
      storage_provider: provider,
      parent: oldParent,
      created_by: 'owner-2',
    };
    const targetParent = {
      id: 'node-new-parent',
      type: 'folder',
      name: 'Archive',
      path: 'node_new_parent',
      depth: 0,
      storage_key: 'Archive/',
      storage_provider: provider,
    };
    nodeRepo.findOne
      .mockResolvedValueOnce(folder)
      .mockResolvedValueOnce(targetParent);
    nodeRepo.getBuilder.mockReturnValueOnce(createBuilder({ exists: false }));
    storageClient.moveNode.mockResolvedValueOnce({
      key: 'Archive/Documents/',
      name: 'Documents',
      type: 'folder',
    });

    await service.move(
      'node-1',
      { parent_id: targetParent.id },
      user as never,
    );

    expect(spiceDbService.checkNodePermission).toHaveBeenCalledWith(
      folder.id,
      user.id,
      'edit',
    );
    expect(spiceDbService.checkNodePermission).toHaveBeenCalledWith(
      targetParent.id,
      user.id,
      'edit',
    );
    expect(spiceDbService.syncNodeRelationships).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'node-1', parent: targetParent }),
      { previousParentId: oldParent.id },
    );
  });

  it('rejects moving a shared node to user root', async () => {
    const folder = {
      id: 'node-1',
      type: 'folder',
      name: 'Documents',
      path: 'node_1',
      depth: 0,
      storage_key: 'Documents/',
      storage_provider: provider,
      parent: null,
      created_by: 'owner-2',
    };
    nodeRepo.findOne.mockResolvedValueOnce(folder);

    await expect(service.move('node-1', {}, user as never)).rejects.toThrow(
      'Permission denied',
    );
    expect(storageClient.moveNode).not.toHaveBeenCalled();
  });

  it('rolls provider move back when SpiceDB sync fails', async () => {
    const folder = {
      id: 'node-1',
      type: 'folder',
      name: 'Documents',
      path: 'node_1',
      depth: 0,
      storage_key: 'Documents/',
      storage_provider: provider,
      parent: null,
      created_by: user.id,
    };
    const targetParent = {
      id: 'node-3',
      type: 'folder',
      name: 'Archive',
      path: 'node_3',
      depth: 0,
      storage_key: 'Archive/',
      storage_provider: provider,
    };
    nodeRepo.findOne
      .mockResolvedValueOnce(folder)
      .mockResolvedValueOnce(targetParent);
    nodeRepo.getBuilder.mockReturnValueOnce(createBuilder({ exists: false }));
    storageClient.moveNode
      .mockResolvedValueOnce({
        key: 'Archive/Documents/',
        name: 'Documents',
        type: 'folder',
      })
      .mockResolvedValueOnce({
        key: 'Documents/',
        name: 'Documents',
        type: 'folder',
      });
    spiceDbService.syncNodeRelationships.mockRejectedValueOnce(
      new Error('spicedb failed'),
    );

    await expect(
      service.move('node-1', { parent_id: 'node-3' }, user as never),
    ).rejects.toThrow('spicedb failed');
    expect(storageClient.moveNode).toHaveBeenNthCalledWith(2, {
      key: 'Archive/Documents/',
      name: 'Documents',
      type: 'folder',
      destinationParentKey: undefined,
    });
    expect(spiceDbService.deleteNodeParentRelation).toHaveBeenCalledWith(
      'node-1',
      'node-3',
    );
  });

  it('rolls provider move back when move DB save fails', async () => {
    const folder = {
      id: 'node-1',
      type: 'folder',
      name: 'Documents',
      path: 'node_1',
      depth: 0,
      storage_key: 'Documents/',
      storage_provider: provider,
      parent: null,
      created_by: user.id,
    };
    const targetParent = {
      id: 'node-3',
      type: 'folder',
      name: 'Archive',
      path: 'node_3',
      depth: 0,
      storage_key: 'Archive/',
      storage_provider: provider,
    };
    nodeRepo.findOne
      .mockResolvedValueOnce(folder)
      .mockResolvedValueOnce(targetParent);
    nodeRepo.getBuilder.mockReturnValueOnce(createBuilder({ exists: false }));
    storageClient.moveNode
      .mockResolvedValueOnce({
        key: 'Archive/Documents/',
        name: 'Documents',
        type: 'folder',
      })
      .mockResolvedValueOnce({
        key: 'Documents/',
        name: 'Documents',
        type: 'folder',
      });
    nodeRepo.save.mockRejectedValueOnce(new Error('db failed'));

    await expect(
      service.move('node-1', { parent_id: 'node-3' }, user as never),
    ).rejects.toThrow('db failed');
    expect(storageClient.moveNode).toHaveBeenNthCalledWith(2, {
      key: 'Archive/Documents/',
      name: 'Documents',
      type: 'folder',
      destinationParentKey: undefined,
    });
  });

  it('rolls provider folder move back when descendant DB save fails', async () => {
    const folder = {
      id: 'node-1',
      type: 'folder',
      name: 'Documents',
      path: 'node_1',
      depth: 0,
      storage_key: 'Documents/',
      storage_provider: provider,
      parent: null,
      created_by: user.id,
    };
    const targetParent = {
      id: 'node-3',
      type: 'folder',
      name: 'Archive',
      path: 'node_3',
      depth: 0,
      storage_key: 'Archive/',
      storage_provider: provider,
    };
    const child = {
      id: 'node-2',
      type: 'file',
      path: 'node_1.node_2',
      depth: 1,
      storage_key: 'Documents/hello.txt',
      storage_provider: provider,
    };
    nodeRepo.findOne
      .mockResolvedValueOnce(folder)
      .mockResolvedValueOnce(targetParent);
    nodeRepo.getBuilder.mockReturnValueOnce(createBuilder({ exists: false }));
    nodeRepo.createQueryBuilder.mockReturnValueOnce(
      createBuilder({ many: [child] }),
    );
    storageClient.moveNode
      .mockResolvedValueOnce({
        key: 'Archive/Documents/',
        name: 'Documents',
        type: 'folder',
      })
      .mockResolvedValueOnce({
        key: 'Documents/',
        name: 'Documents',
        type: 'folder',
      });
    nodeRepo.save
      .mockResolvedValueOnce(folder)
      .mockRejectedValueOnce(new Error('descendants failed'));

    await expect(
      service.move('node-1', { parent_id: 'node-3' }, user as never),
    ).rejects.toThrow('descendants failed');
    expect(storageClient.moveNode).toHaveBeenNthCalledWith(2, {
      key: 'Archive/Documents/',
      name: 'Documents',
      type: 'folder',
      destinationParentKey: undefined,
    });
  });

  it('rejects moving a node to a parent in another provider', async () => {
    const otherProvider = { ...provider, id: 'provider-2' };
    const file = {
      id: 'node-1',
      type: 'file',
      name: 'hello.txt',
      path: 'node_1',
      depth: 0,
      storage_key: 'hello.txt',
      storage_provider: provider,
      parent: null,
      created_by: user.id,
    };
    const targetParent = {
      id: 'node-3',
      type: 'folder',
      name: 'Other',
      path: 'node_3',
      depth: 0,
      storage_key: 'Other/',
      storage_provider: otherProvider,
    };
    nodeRepo.findOne
      .mockResolvedValueOnce(file)
      .mockResolvedValueOnce(targetParent);

    await expect(
      service.move('node-1', { parent_id: 'node-3' }, user as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(storageClient.moveNode).not.toHaveBeenCalled();
  });

  it('rejects moving a folder into itself', async () => {
    const folder = {
      id: 'node-1',
      type: 'folder',
      name: 'Documents',
      path: 'node_1',
      depth: 0,
      storage_key: 'Documents/',
      storage_provider: provider,
      parent: null,
      created_by: user.id,
    };
    nodeRepo.findOne
      .mockResolvedValueOnce(folder)
      .mockResolvedValueOnce(folder);

    await expect(
      service.move('node-1', { parent_id: 'node-1' }, user as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(storageClient.moveNode).not.toHaveBeenCalled();
  });

  it('rejects moving a folder into its descendant', async () => {
    const folder = {
      id: 'node-1',
      type: 'folder',
      name: 'Documents',
      path: 'node_1',
      depth: 0,
      storage_key: 'Documents/',
      storage_provider: provider,
      parent: null,
      created_by: user.id,
    };
    const descendant = {
      id: 'node-2',
      type: 'folder',
      name: 'Child',
      path: 'node_1.node_2',
      depth: 1,
      storage_key: 'Documents/Child/',
      storage_provider: provider,
      parent: folder,
    };
    nodeRepo.findOne
      .mockResolvedValueOnce(folder)
      .mockResolvedValueOnce(descendant);

    await expect(
      service.move('node-1', { parent_id: 'node-2' }, user as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(storageClient.moveNode).not.toHaveBeenCalled();
  });

  it('copies a folder recursively', async () => {
    const folder = {
      id: 'node-1',
      type: 'folder',
      name: 'Documents',
      path: 'node_1',
      depth: 0,
      storage_key: 'Documents/',
      storage_provider: provider,
      parent: null,
      created_by: user.id,
    };
    const child = {
      id: 'node-2',
      type: 'file',
      name: 'hello.txt',
      path: 'node_1.node_2',
      depth: 1,
      storage_key: 'Documents/hello.txt',
      storage_provider: provider,
      parent: folder,
      mime_type: 'text/plain',
      size: 5,
    };
    nodeRepo.findOne.mockResolvedValueOnce(folder);
    nodeRepo.getBuilder.mockReturnValueOnce(createBuilder({ exists: false }));
    nodeRepo.find.mockResolvedValueOnce([child]);
    storageClient.copyNode.mockImplementation(async (input) => ({
      key:
        input.type === 'folder'
          ? 'Documents Copy/'
          : 'Documents Copy/hello.txt',
      name: input.name,
      type: input.type,
      size: input.type === 'file' ? 5 : 0,
    }));

    const copied = await service.copy(
      'node-1',
      { name: 'Documents Copy' },
      user as never,
    );

    expect(storageClient.copyNode).toHaveBeenCalledTimes(2);
    expect(storageClient.copyNode).toHaveBeenNthCalledWith(1, {
      key: 'Documents/',
      name: 'Documents Copy',
      type: 'folder',
      destinationParentKey: undefined,
    });
    expect(storageClient.copyNode).toHaveBeenNthCalledWith(2, {
      key: 'Documents/hello.txt',
      name: 'hello.txt',
      type: 'file',
      destinationParentKey: 'Documents Copy/',
    });
    expect(copied.name).toBe('Documents Copy');
    expect(fileActivityService.recordNodeActivity).toHaveBeenCalledWith({
      node: folder,
      action: 'copy',
      actorUserId: user.id,
      metadata: {
        copied_node_id: 'node-1',
        copied_node_name: 'Documents Copy',
        destination_parent_id: null,
      },
    });
  });

  it('copies a shared file into a shared folder with parent inheritance only', async () => {
    const file = {
      id: 'node-1',
      type: 'file',
      name: 'hello.txt',
      path: 'node_1',
      depth: 0,
      storage_key: 'hello.txt',
      storage_provider: provider,
      parent: null,
      created_by: 'owner-2',
      mime_type: 'text/plain',
      size: 5,
    };
    const targetParent = {
      id: 'node-3',
      type: 'folder',
      name: 'Shared',
      path: 'node_3',
      depth: 0,
      storage_key: 'Shared/',
      storage_provider: provider,
      created_by: 'owner-3',
    };
    nodeRepo.findOne
      .mockResolvedValueOnce(file)
      .mockResolvedValueOnce(targetParent);
    nodeRepo.getBuilder.mockReturnValueOnce(createBuilder({ exists: false }));
    storageClient.copyNode.mockResolvedValueOnce({
      key: 'Shared/hello.txt',
      name: 'hello.txt',
      type: 'file',
      size: 5,
    });

    const copied = await service.copy(
      'node-1',
      { parent_id: targetParent.id },
      user as never,
    );

    expect(storageClient.copyNode).toHaveBeenCalledWith({
      key: 'hello.txt',
      name: 'hello.txt',
      type: 'file',
      destinationParentKey: 'Shared/',
    });
    expect(copied.path).toBe('node_3.node_1');
    expect(spiceDbService.syncNodeRelationships).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'node-1', parent: targetParent }),
      { syncOwner: false },
    );
  });

  it('rejects copying a node when the copy would exceed the storage quota', async () => {
    const file = {
      id: 'node-1',
      type: 'file',
      name: 'hello.txt',
      path: 'node_1',
      depth: 0,
      storage_key: 'hello.txt',
      storage_provider: provider,
      parent: null,
      created_by: user.id,
      mime_type: 'text/plain',
      size: 5,
    };
    const nameBuilder = createBuilder({ exists: false });
    const usageBuilder = createBuilder();
    usageBuilder.getRawOne.mockResolvedValueOnce({ size: '16106127358' });
    nodeRepo.findOne.mockResolvedValueOnce(file);
    nodeRepo.getBuilder
      .mockReturnValueOnce(nameBuilder)
      .mockReturnValueOnce(usageBuilder);

    await expect(
      service.copy('node-1', { name: 'hello copy.txt' }, user as never),
    ).rejects.toThrow('Storage quota exceeded');

    expect(storageClient.copyNode).not.toHaveBeenCalled();
  });

  it('removes copied storage nodes when SpiceDB sync fails', async () => {
    const folder = {
      id: 'node-1',
      type: 'folder',
      name: 'Documents',
      path: 'node_1',
      depth: 0,
      storage_key: 'Documents/',
      storage_provider: provider,
      parent: null,
      created_by: user.id,
    };
    nodeRepo.findOne.mockResolvedValueOnce(folder);
    nodeRepo.getBuilder.mockReturnValueOnce(createBuilder({ exists: false }));
    spiceDbService.syncNodeRelationships.mockRejectedValueOnce(
      new Error('spicedb failed'),
    );

    await expect(
      service.copy('node-1', { name: 'Documents Copy' }, user as never),
    ).rejects.toThrow('spicedb failed');
    expect(storageClient.deleteNode).toHaveBeenCalledWith('Documents-copy/');
  });

  it('removes copied storage nodes when copy DB save fails', async () => {
    const folder = {
      id: 'node-1',
      type: 'folder',
      name: 'Documents',
      path: 'node_1',
      depth: 0,
      storage_key: 'Documents/',
      storage_provider: provider,
      parent: null,
      created_by: user.id,
    };
    nodeRepo.findOne.mockResolvedValueOnce(folder);
    nodeRepo.getBuilder.mockReturnValueOnce(createBuilder({ exists: false }));
    nodeRepo.save.mockRejectedValueOnce(new Error('db failed'));
    storageClient.copyNode.mockResolvedValueOnce({
      key: 'Documents Copy/',
      name: 'Documents Copy',
      type: 'folder',
      size: 0,
    });

    await expect(
      service.copy('node-1', { name: 'Documents Copy' }, user as never),
    ).rejects.toThrow('db failed');
    expect(storageClient.deleteNode).toHaveBeenCalledWith('Documents Copy/');
  });

  it('removes copied storage nodes when a later child copy fails', async () => {
    const folder = {
      id: 'node-1',
      type: 'folder',
      name: 'Documents',
      path: 'node_1',
      depth: 0,
      storage_key: 'Documents/',
      storage_provider: provider,
      parent: null,
      created_by: user.id,
    };
    const firstChild = {
      id: 'node-2',
      type: 'file',
      name: 'a.txt',
      path: 'node_1.node_2',
      depth: 1,
      storage_key: 'Documents/a.txt',
      storage_provider: provider,
      parent: folder,
      mime_type: 'text/plain',
      size: 1,
    };
    const secondChild = {
      id: 'node-3',
      type: 'file',
      name: 'b.txt',
      path: 'node_1.node_3',
      depth: 1,
      storage_key: 'Documents/b.txt',
      storage_provider: provider,
      parent: folder,
      mime_type: 'text/plain',
      size: 1,
    };
    nodeRepo.findOne.mockResolvedValueOnce(folder);
    nodeRepo.getBuilder.mockReturnValueOnce(createBuilder({ exists: false }));
    nodeRepo.find.mockResolvedValueOnce([firstChild, secondChild]);
    storageClient.copyNode
      .mockResolvedValueOnce({
        key: 'Documents Copy/',
        name: 'Documents Copy',
        type: 'folder',
        size: 0,
      })
      .mockResolvedValueOnce({
        key: 'Documents Copy/a.txt',
        name: 'a.txt',
        type: 'file',
        size: 1,
      })
      .mockRejectedValueOnce(new Error('copy child failed'));

    await expect(
      service.copy('node-1', { name: 'Documents Copy' }, user as never),
    ).rejects.toThrow('copy child failed');
    expect(storageClient.deleteNode).toHaveBeenNthCalledWith(
      1,
      'Documents Copy/a.txt',
    );
    expect(storageClient.deleteNode).toHaveBeenNthCalledWith(
      2,
      'Documents Copy/',
    );
    expect(spiceDbService.deleteNodeRelationships).toHaveBeenNthCalledWith(
      1,
      'node-1',
    );
    expect(spiceDbService.deleteNodeRelationships).toHaveBeenNthCalledWith(
      2,
      'node-2',
    );
  });

  it('rejects copying a node to a parent in another provider', async () => {
    const otherProvider = { ...provider, id: 'provider-2' };
    const file = {
      id: 'node-1',
      type: 'file',
      name: 'hello.txt',
      path: 'node_1',
      depth: 0,
      storage_key: 'hello.txt',
      storage_provider: provider,
      parent: null,
    };
    const targetParent = {
      id: 'node-3',
      type: 'folder',
      name: 'Other',
      path: 'node_3',
      depth: 0,
      storage_key: 'Other/',
      storage_provider: otherProvider,
    };
    nodeRepo.findOne
      .mockResolvedValueOnce(file)
      .mockResolvedValueOnce(targetParent);

    await expect(
      service.copy('node-1', { parent_id: 'node-3' }, user as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(storageClient.copyNode).not.toHaveBeenCalled();
  });

  it('rejects copying a shared node to user root', async () => {
    const file = {
      id: 'node-1',
      type: 'file',
      name: 'hello.txt',
      path: 'node_1',
      depth: 0,
      storage_key: 'hello.txt',
      storage_provider: provider,
      parent: null,
      created_by: 'owner-2',
    };
    nodeRepo.findOne.mockResolvedValueOnce(file);

    await expect(
      service.copy('node-1', { name: 'hello copy.txt' }, user as never),
    ).rejects.toThrow('Permission denied');
    expect(storageClient.copyNode).not.toHaveBeenCalled();
  });

  it('rejects copying a node to user root in another provider', async () => {
    const otherProvider = { ...provider, id: 'provider-2' };
    const file = {
      id: 'node-1',
      type: 'file',
      name: 'hello.txt',
      path: 'node_1',
      depth: 0,
      storage_key: 'hello.txt',
      storage_provider: provider,
      parent: null,
      created_by: user.id,
    };
    nodeRepo.findOne.mockResolvedValueOnce(file);
    storageProviderService.findMyOneById.mockResolvedValueOnce(otherProvider);

    await expect(
      service.copy(
        'node-1',
        { name: 'hello copy.txt', storage_provider_id: otherProvider.id },
        user as never,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(storageClient.copyNode).not.toHaveBeenCalled();
  });

  it('renames a file and rolls provider changes back when DB save fails', async () => {
    const file = {
      id: 'node-1',
      type: 'file',
      name: 'hello.txt',
      path: 'node_1',
      depth: 0,
      storage_key: 'hello.txt',
      storage_provider: provider,
      parent: null,
    };
    nodeRepo.findOne.mockResolvedValueOnce(file);
    nodeRepo.getBuilder.mockReturnValueOnce(createBuilder({ exists: false }));
    storageClient.moveNode
      .mockResolvedValueOnce({
        key: 'renamed.txt',
        name: 'renamed.txt',
        type: 'file',
      })
      .mockResolvedValueOnce({
        key: 'hello.txt',
        name: 'hello.txt',
        type: 'file',
      });
    nodeRepo.save.mockRejectedValueOnce(new Error('db failed'));

    await expect(
      service.rename('node-1', { name: 'renamed.txt' }, user as never),
    ).rejects.toThrow('db failed');
    expect(storageClient.moveNode).toHaveBeenNthCalledWith(2, {
      key: 'renamed.txt',
      name: 'hello.txt',
      type: 'file',
      destinationParentKey: undefined,
    });
  });

  it('rolls provider rename back when SpiceDB sync fails', async () => {
    const file = {
      id: 'node-1',
      type: 'file',
      name: 'hello.txt',
      path: 'node_1',
      depth: 0,
      storage_key: 'hello.txt',
      storage_provider: provider,
      parent: null,
    };
    nodeRepo.findOne.mockResolvedValueOnce(file);
    nodeRepo.getBuilder.mockReturnValueOnce(createBuilder({ exists: false }));
    storageClient.moveNode
      .mockResolvedValueOnce({
        key: 'renamed.txt',
        name: 'renamed.txt',
        type: 'file',
      })
      .mockResolvedValueOnce({
        key: 'hello.txt',
        name: 'hello.txt',
        type: 'file',
      });
    spiceDbService.syncNodeRelationships.mockRejectedValueOnce(
      new Error('spicedb failed'),
    );

    await expect(
      service.rename('node-1', { name: 'renamed.txt' }, user as never),
    ).rejects.toThrow('spicedb failed');
    expect(storageClient.moveNode).toHaveBeenNthCalledWith(2, {
      key: 'renamed.txt',
      name: 'hello.txt',
      type: 'file',
      destinationParentKey: undefined,
    });
  });

  it('rolls provider folder rename back when descendant DB save fails', async () => {
    const folder = {
      id: 'node-1',
      type: 'folder',
      name: 'Documents',
      path: 'node_1',
      depth: 0,
      storage_key: 'Documents/',
      storage_provider: provider,
      parent: null,
    };
    const child = {
      id: 'node-2',
      type: 'file',
      path: 'node_1.node_2',
      depth: 1,
      storage_key: 'Documents/hello.txt',
      storage_provider: provider,
    };
    nodeRepo.findOne.mockResolvedValueOnce(folder);
    nodeRepo.getBuilder.mockReturnValueOnce(createBuilder({ exists: false }));
    nodeRepo.createQueryBuilder.mockReturnValueOnce(
      createBuilder({ many: [child] }),
    );
    storageClient.moveNode
      .mockResolvedValueOnce({
        key: 'Renamed/',
        name: 'Renamed',
        type: 'folder',
      })
      .mockResolvedValueOnce({
        key: 'Documents/',
        name: 'Documents',
        type: 'folder',
      });
    nodeRepo.save
      .mockResolvedValueOnce(folder)
      .mockRejectedValueOnce(new Error('descendants failed'));

    await expect(
      service.rename('node-1', { name: 'Renamed' }, user as never),
    ).rejects.toThrow('descendants failed');
    expect(storageClient.moveNode).toHaveBeenNthCalledWith(2, {
      key: 'Renamed/',
      name: 'Documents',
      type: 'folder',
      destinationParentKey: undefined,
    });
  });

  it('permanently deletes expired soft-deleted nodes from storage and DB', async () => {
    const deletedFile = {
      id: 'node-1',
      type: 'file',
      storage_key: 'old.txt',
      storage_provider: provider,
      is_deleted: 1,
      deleted_at: new Date('2026-05-10T00:00:00.000Z'),
    };
    nodeRepo.find.mockResolvedValueOnce([deletedFile]);

    await service.cleanDeletedNodes();

    const deletedAtOperator = nodeRepo.find.mock.calls[0][0].where.deleted_at;
    expect(deletedAtOperator._type).toBe('lessThanOrEqual');
    expect(storageClient.deleteNode).toHaveBeenCalledWith('old.txt');
    expect(nodeRepo.delete).toHaveBeenCalledWith(['node-1']);
  });

  it('permanently deletes selected trash nodes and descendants with the cleanup path', async () => {
    const folder = {
      id: 'node-1',
      type: 'folder',
      storage_key: 'Documents/',
      storage_provider: provider,
      path: 'node_1',
      depth: 0,
      is_deleted: 1,
      deleted_at: new Date('2026-06-01T00:00:00.000Z'),
    };
    const child = {
      id: 'node-2',
      type: 'file',
      storage_key: 'Documents/hello.txt',
      storage_provider: provider,
      path: 'node_1.node_2',
      depth: 1,
      is_deleted: 1,
      deleted_at: new Date('2026-06-01T00:00:00.000Z'),
    };
    nodeRepo.find.mockResolvedValueOnce([folder]);
    nodeRepo.createQueryBuilder.mockReturnValueOnce(
      createBuilder({ many: [child] }),
    );

    await service.permanentDeleteTrash(['node-1'], user as never);

    expect(storageClient.deleteNode).toHaveBeenNthCalledWith(
      1,
      'Documents/hello.txt',
    );
    expect(storageClient.deleteNode).toHaveBeenNthCalledWith(2, 'Documents/');
    expect(nodeRepo.delete).toHaveBeenNthCalledWith(1, ['node-2']);
    expect(nodeRepo.delete).toHaveBeenNthCalledWith(2, ['node-1']);
  });

  it('permanently deletes expired descendants when deleting a retained trash folder', async () => {
    const folder = {
      id: 'node-1',
      type: 'folder',
      storage_key: 'Documents/',
      storage_provider: provider,
      path: 'node_1',
      depth: 0,
      is_deleted: 1,
      deleted_at: new Date('2026-06-01T00:00:00.000Z'),
    };
    const expiredChild = {
      id: 'node-2',
      type: 'file',
      storage_key: 'Documents/old.txt',
      storage_provider: provider,
      path: 'node_1.node_2',
      depth: 1,
      is_deleted: 1,
      deleted_at: new Date('2026-05-01T00:00:00.000Z'),
    };
    const descendantsBuilder = createBuilder({ many: [expiredChild] });
    nodeRepo.find.mockResolvedValueOnce([folder]);
    nodeRepo.createQueryBuilder.mockReturnValueOnce(descendantsBuilder);

    await service.permanentDeleteTrash(['node-1'], user as never);

    expect(descendantsBuilder.andWhere).toHaveBeenCalledWith(
      'node.is_deleted = 1',
    );
    expect(descendantsBuilder.andWhere).not.toHaveBeenCalledWith(
      'node.deleted_at >= :deleted_at',
      expect.anything(),
    );
    expect(nodeRepo.delete).toHaveBeenNthCalledWith(1, ['node-2']);
    expect(nodeRepo.delete).toHaveBeenNthCalledWith(2, ['node-1']);
  });

  it('empties trash for the current user with optional provider filter', async () => {
    const deletedFile = {
      id: 'node-1',
      type: 'file',
      storage_key: 'old.txt',
      storage_provider: provider,
      path: 'node_1',
      depth: 0,
      is_deleted: 1,
      deleted_at: new Date('2026-06-01T00:00:00.000Z'),
    };
    const builder = createBuilder({ many: [deletedFile] });
    nodeRepo.getBuilder.mockReturnValueOnce(builder);

    await service.emptyTrash(
      {
        page: 1,
        limit: 10,
        sort_by: 'deleted_at',
        sort_order: 'DESC',
        storage_provider_id: provider.id,
      },
      user as never,
    );

    expect(builder.where).toHaveBeenCalledWith(
      'node.created_by = :created_by',
      {
        created_by: user.id,
      },
    );
    expect(builder.andWhere).toHaveBeenCalledWith(
      'storage_provider.id = :storage_provider_id',
      { storage_provider_id: provider.id },
    );
    expect(storageClient.deleteNode).toHaveBeenCalledWith('old.txt');
    expect(nodeRepo.delete).toHaveBeenCalledWith(['node-1']);
  });

  it('empties retained trash folders with expired deleted descendants', async () => {
    const folder = {
      id: 'node-1',
      type: 'folder',
      storage_key: 'Documents/',
      storage_provider: provider,
      path: 'node_1',
      depth: 0,
      is_deleted: 1,
      deleted_at: new Date('2026-06-01T00:00:00.000Z'),
    };
    const expiredChild = {
      id: 'node-2',
      type: 'file',
      storage_key: 'Documents/old.txt',
      storage_provider: provider,
      path: 'node_1.node_2',
      depth: 1,
      is_deleted: 1,
      deleted_at: new Date('2026-05-01T00:00:00.000Z'),
    };
    const trashBuilder = createBuilder({ many: [folder] });
    const descendantsBuilder = createBuilder({ many: [expiredChild] });
    nodeRepo.getBuilder.mockReturnValueOnce(trashBuilder);
    nodeRepo.createQueryBuilder.mockReturnValueOnce(descendantsBuilder);

    await service.emptyTrash(
      { storage_provider_id: provider.id },
      user as never,
    );

    expect(descendantsBuilder.andWhere).toHaveBeenCalledWith(
      'node.is_deleted = 1',
    );
    expect(descendantsBuilder.andWhere).not.toHaveBeenCalledWith(
      'node.deleted_at >= :deleted_at',
      expect.anything(),
    );
    expect(nodeRepo.delete).toHaveBeenNthCalledWith(1, ['node-2']);
    expect(nodeRepo.delete).toHaveBeenNthCalledWith(2, ['node-1']);
  });

  it('empties trash folders with deleted descendants created by shared editors', async () => {
    const folder = {
      id: 'node-1',
      type: 'folder',
      storage_key: 'Documents/',
      storage_provider: provider,
      path: 'node_1',
      depth: 0,
      is_deleted: 1,
      deleted_at: new Date('2026-06-01T00:00:00.000Z'),
      created_by: user.id,
    };
    const sharedEditorFile = {
      id: 'node-2',
      type: 'file',
      storage_key: 'Documents/shared.txt',
      storage_provider: provider,
      path: 'node_1.node_2',
      depth: 1,
      is_deleted: 1,
      deleted_at: new Date('2026-06-01T00:00:00.000Z'),
      created_by: 'shared-editor-id',
    };
    const trashBuilder = createBuilder({ many: [folder] });
    const descendantsBuilder = createBuilder({ many: [sharedEditorFile] });
    nodeRepo.getBuilder.mockReturnValueOnce(trashBuilder);
    nodeRepo.createQueryBuilder.mockReturnValueOnce(descendantsBuilder);

    await service.emptyTrash({ storage_provider_id: provider.id }, user as never);

    expect(descendantsBuilder.where).toHaveBeenCalledWith('1 = 1');
    expect(descendantsBuilder.where).not.toHaveBeenCalledWith(
      'node.created_by = :created_by',
      expect.anything(),
    );
    expect(storageClient.deleteNode).toHaveBeenNthCalledWith(
      1,
      'Documents/shared.txt',
    );
    expect(storageClient.deleteNode).toHaveBeenNthCalledWith(2, 'Documents/');
    expect(nodeRepo.delete).toHaveBeenNthCalledWith(1, ['node-2']);
    expect(nodeRepo.delete).toHaveBeenNthCalledWith(2, ['node-1']);
  });

  it('keeps DB records when cleanup cannot delete provider objects', async () => {
    const deletedFile = {
      id: 'node-1',
      type: 'file',
      storage_key: 'old.txt',
      storage_provider: provider,
      is_deleted: 1,
      deleted_at: new Date('2026-05-10T00:00:00.000Z'),
    };
    nodeRepo.find.mockResolvedValueOnce([deletedFile]);
    storageClient.deleteNode.mockRejectedValueOnce(
      new Error('provider failed'),
    );

    await service.cleanDeletedNodes();

    expect(nodeRepo.delete).not.toHaveBeenCalled();
  });

  it('permanently deletes DB records when cleanup provider reports node is already missing', async () => {
    const deletedFile = {
      id: 'node-1',
      type: 'file',
      storage_key: 'old.txt',
      storage_provider: provider,
      is_deleted: 1,
      deleted_at: new Date('2026-05-10T00:00:00.000Z'),
    };
    nodeRepo.find.mockResolvedValueOnce([deletedFile]);
    storageClient.deleteNode.mockRejectedValueOnce(
      Object.assign(new Error('object not found'), { status: 404 }),
    );

    await service.cleanDeletedNodes();

    expect(nodeRepo.delete).toHaveBeenCalledWith(['node-1']);
  });

  it('does not permanently delete a cleanup subtree when child provider delete fails', async () => {
    const parent = {
      id: 'node-1',
      type: 'folder',
      storage_key: 'Documents/',
      storage_provider: provider,
      path: 'node_1',
      depth: 0,
      is_deleted: 1,
      deleted_at: new Date('2026-05-10T00:00:00.000Z'),
    };
    const child = {
      id: 'node-2',
      type: 'file',
      storage_key: 'Documents/hello.txt',
      storage_provider: provider,
      path: 'node_1.node_2',
      depth: 1,
      is_deleted: 1,
      deleted_at: new Date('2026-05-10T00:00:00.000Z'),
    };
    nodeRepo.find.mockResolvedValueOnce([parent, child]);
    storageClient.deleteNode.mockImplementation(async (key: string) => {
      if (key === 'Documents/hello.txt') {
        throw new Error('provider failed');
      }
    });

    await service.cleanDeletedNodes();

    expect(storageClient.deleteNode).toHaveBeenNthCalledWith(
      1,
      'Documents/hello.txt',
    );
    expect(storageClient.deleteNode).toHaveBeenNthCalledWith(2, 'Documents/');
    expect(nodeRepo.delete).not.toHaveBeenCalled();
  });

  it('does not permanently delete a cleanup subtree when parent provider delete fails', async () => {
    const parent = {
      id: 'node-1',
      type: 'folder',
      storage_key: 'Documents/',
      storage_provider: provider,
      path: 'node_1',
      depth: 0,
      is_deleted: 1,
      deleted_at: new Date('2026-05-10T00:00:00.000Z'),
    };
    const child = {
      id: 'node-2',
      type: 'file',
      storage_key: 'Documents/hello.txt',
      storage_provider: provider,
      path: 'node_1.node_2',
      depth: 1,
      is_deleted: 1,
      deleted_at: new Date('2026-05-10T00:00:00.000Z'),
    };
    nodeRepo.find.mockResolvedValueOnce([parent, child]);
    storageClient.deleteNode.mockImplementation(async (key: string) => {
      if (key === 'Documents/') {
        throw new Error('provider failed');
      }
    });

    await service.cleanDeletedNodes();

    expect(storageClient.deleteNode).toHaveBeenNthCalledWith(
      1,
      'Documents/hello.txt',
    );
    expect(storageClient.deleteNode).toHaveBeenNthCalledWith(2, 'Documents/');
    expect(nodeRepo.delete).not.toHaveBeenCalled();
  });

  it('permanently deletes cleanup rows by deepest depth first', async () => {
    const parent = {
      id: 'node-1',
      type: 'folder',
      storage_key: 'Documents/',
      storage_provider: provider,
      path: 'node_1',
      depth: 0,
      is_deleted: 1,
      deleted_at: new Date('2026-05-10T00:00:00.000Z'),
    };
    const child = {
      id: 'node-2',
      type: 'file',
      storage_key: 'Documents/hello.txt',
      storage_provider: provider,
      path: 'node_1.node_2',
      depth: 1,
      is_deleted: 1,
      deleted_at: new Date('2026-05-10T00:00:00.000Z'),
    };
    nodeRepo.find.mockResolvedValueOnce([parent, child]);

    await service.cleanDeletedNodes();

    expect(nodeRepo.delete).toHaveBeenNthCalledWith(1, ['node-2']);
    expect(nodeRepo.delete).toHaveBeenNthCalledWith(2, ['node-1']);
  });

  it('keeps DB cleanup rows when SpiceDB relationship deletion fails', async () => {
    const deletedFile = {
      id: 'node-1',
      type: 'file',
      storage_key: 'old.txt',
      storage_provider: provider,
      is_deleted: 1,
      deleted_at: new Date('2026-05-10T00:00:00.000Z'),
      depth: 0,
    };
    nodeRepo.find.mockResolvedValueOnce([deletedFile]);
    spiceDbService.deleteNodeRelationships.mockRejectedValueOnce(
      new Error('spicedb failed'),
    );

    await expect(service.cleanDeletedNodes()).rejects.toThrow('spicedb failed');
    expect(storageClient.deleteNode).not.toHaveBeenCalled();
    expect(nodeRepo.delete).not.toHaveBeenCalled();
  });
});
