import { ExternalNodeSyncService } from './external-node-sync.service';
import { EXTERNAL_NODE_ACTIVE_STATUS } from './external-node.constants';

const APP_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_USER_ID = '33333333-3333-4333-8333-333333333333';

describe('ExternalNodeSyncService', () => {
  let service: ExternalNodeSyncService;
  let externalMinioService: {
    getAppConfigs: jest.Mock;
    listObjects: jest.Mock;
    getObjectTags: jest.Mock;
    statObject: jest.Mock;
  };
  let appRepo: {
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
  };
  let nodeRepo: {
    findOne: jest.Mock;
    find: jest.Mock;
    exists: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    createQueryBuilder: jest.Mock;
    getBuilder: jest.Mock;
  };
  let externalUserAppRepo: {
    getBuilder: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    upsert: jest.Mock;
  };
  let userRepo: {
    exists: jest.Mock;
  };
  let dataSource: {
    transaction: jest.Mock;
  };
  let apps: Map<string, any>;
  let nodes: Map<string, any>;
  let userApps: Map<string, any>;
  let staleExecute: jest.Mock;

  beforeEach(() => {
    apps = new Map();
    nodes = new Map();
    userApps = new Map();
    externalMinioService = {
      getAppConfigs: jest
        .fn()
        .mockReturnValue([{ bucket: 'bucket-a', name: 'App A' }]),
      listObjects: jest.fn(() =>
        objectStream([{ name: 'folder/file.txt', size: 5, etag: 'etag' }]),
      ),
      getObjectTags: jest.fn().mockResolvedValue({
        app_id: APP_ID,
        user_id: USER_ID,
      }),
      statObject: jest.fn().mockResolvedValue({
        size: 5,
        etag: 'etag',
        lastModified: new Date('2026-06-01T00:00:00.000Z'),
        metaData: { 'content-type': 'text/plain' },
      }),
    };
    appRepo = {
      findOne: jest.fn(async ({ where }) => {
        if (where.id) {
          return apps.get(where.id) ?? null;
        }
        return (
          Array.from(apps.values()).find(
            (item) => item.bucket_name === where.bucket_name,
          ) ?? null
        );
      }),
      create: jest.fn((data) => ({ ...data })),
      save: jest.fn(async (item) => {
        apps.set(item.id, item);
        return item;
      }),
    };
    nodeRepo = {
      findOne: jest.fn(async ({ where }) => nodes.get(nodeKey(where)) ?? null),
      find: jest.fn(async ({ where, order }) => {
        let result = Array.from(nodes.values()).filter((item) =>
          matchesWhere(item, where),
        );
        if (order?.depth === 'DESC') {
          result = result.sort((a, b) => b.depth - a.depth);
        }
        return result;
      }),
      exists: jest.fn(async ({ where }) =>
        Array.from(nodes.values()).some((item) => matchesWhere(item, where)),
      ),
      create: jest.fn((data) => ({ id: `external-node-${nodes.size + 1}`, ...data })),
      save: jest.fn(async (item) => {
        nodes.set(nodeKey(item), item);
        return item;
      }),
      createQueryBuilder: jest.fn(() => createStaleBuilder()),
      getBuilder: jest.fn(() => createNodeAggregateBuilder()),
    };
    externalUserAppRepo = {
      getBuilder: jest.fn(() => createUserAppBuilder()),
      create: jest.fn((data) => ({
        id: `external-user-app-${userApps.size + 1}`,
        ...data,
      })),
      save: jest.fn(async (item) => {
        userApps.set(userAppKey(item.user_id, item.app.id), item);
        return item;
      }),
      upsert: jest.fn(async (item) => {
        const existing = userApps.get(userAppKey(item.user_id, item.app_id));
        userApps.set(userAppKey(item.user_id, item.app_id), {
          ...existing,
          ...item,
        });
      }),
    };
    userRepo = {
      exists: jest.fn().mockResolvedValue(true),
    };
    dataSource = {
      transaction: jest.fn(async (callback) => callback(createManager())),
    };
    staleExecute = jest.fn(async () => ({ affected: 0 }));
    service = new ExternalNodeSyncService(
      externalMinioService as never,
      appRepo as never,
      nodeRepo as never,
      externalUserAppRepo as never,
      userRepo as never,
      dataSource as never,
    );
  });

  it('creates app and node rows from valid tags', async () => {
    const result = await service.syncAll();

    expect(result.synced).toBe(1);
    expect(apps.get(APP_ID)).toEqual(
      expect.objectContaining({
        id: APP_ID,
        name: 'App A',
        bucket_name: 'bucket-a',
        status: EXTERNAL_NODE_ACTIVE_STATUS,
      }),
    );
    expect(findNode('folder/')).toEqual(
      expect.objectContaining({
        type: 'folder',
        user_id: USER_ID,
        bucket_name: 'bucket-a',
        object_key: 'folder/',
        name: 'folder',
        depth: 0,
        status: EXTERNAL_NODE_ACTIVE_STATUS,
      }),
    );
    expect(findNode('folder/file.txt')).toEqual(
      expect.objectContaining({
        type: 'file',
        user_id: USER_ID,
        bucket_name: 'bucket-a',
        object_key: 'folder/file.txt',
        name: 'file.txt',
        extension: 'txt',
        mime_type: 'text/plain',
        parent: expect.objectContaining({ object_key: 'folder/' }),
        depth: 1,
        status: EXTERNAL_NODE_ACTIVE_STATUS,
      }),
    );
    expect(findUserApp(USER_ID, APP_ID)).toEqual(
      expect.objectContaining({
        user_id: USER_ID,
        app_id: APP_ID,
        app: expect.objectContaining({ id: APP_ID }),
        active_file_count: 1,
        status: EXTERNAL_NODE_ACTIVE_STATUS,
      }),
    );
    expect(dataSource.transaction).toHaveBeenCalledTimes(2);
    expect(externalUserAppRepo.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: USER_ID,
        app_id: APP_ID,
        active_file_count: 1,
        status: EXTERNAL_NODE_ACTIVE_STATUS,
      }),
      ['user_id', 'app_id'],
    );
  });

  it('skips rows with missing or invalid tags', async () => {
    externalMinioService.getObjectTags.mockResolvedValueOnce({
      app_id: 'bad',
      user_id: USER_ID,
    });

    const result = await service.syncAll();

    expect(result.skipped).toBe(1);
    expect(nodeRepo.save).not.toHaveBeenCalled();
  });

  it('skips unknown users', async () => {
    userRepo.exists.mockResolvedValueOnce(false);

    const result = await service.syncAll();

    expect(result.skipped).toBe(1);
    expect(nodeRepo.save).not.toHaveBeenCalled();
  });

  it('marks stale rows inactive after a successful scan', async () => {
    staleExecute.mockResolvedValueOnce({ affected: 2 });

    const result = await service.syncAll();

    expect(result.inactivated).toBe(2);
    expect(staleExecute).toHaveBeenCalled();
  });

  it('does not mark stale rows when object scan fails', async () => {
    externalMinioService.listObjects.mockReturnValueOnce(failingObjectStream());

    await expect(service.syncAll()).rejects.toThrow('scan failed');

    expect(staleExecute).not.toHaveBeenCalled();
  });

  it('does not duplicate virtual folders when syncing again', async () => {
    await service.syncAll();
    const countAfterFirstSync = nodes.size;

    await service.syncAll();

    expect(nodes.size).toBe(countAfterFirstSync);
    expect(findNode('folder/')).toEqual(
      expect.objectContaining({ type: 'folder' }),
    );
    expect(findNode('folder/file.txt')).toEqual(
      expect.objectContaining({ type: 'file' }),
    );
    expect(findUserApp(USER_ID, APP_ID)).toEqual(
      expect.objectContaining({ active_file_count: 1 }),
    );
  });

  it('syncs created webhook events by reading tags and stat from MinIO', async () => {
    const result = await service.syncEvent({
      eventName: 's3:ObjectCreated:Put',
      bucket: 'bucket-a',
      objectKey: 'folder/file.txt',
    });

    expect(result).toEqual(
      expect.objectContaining({ scanned: 1, synced: 1, skipped: 0 }),
    );
    expect(externalMinioService.getObjectTags).toHaveBeenCalledWith(
      'bucket-a',
      'folder/file.txt',
    );
    expect(findNode('folder/file.txt')).toEqual(
      expect.objectContaining({ type: 'file', status: EXTERNAL_NODE_ACTIVE_STATUS }),
    );
    expect(findUserApp(USER_ID, APP_ID)).toEqual(
      expect.objectContaining({ active_file_count: 1 }),
    );
  });

  it('syncs PutTagging webhook events by reading the latest tags', async () => {
    const result = await service.syncEvent({
      eventName: 's3:ObjectCreated:PutTagging',
      bucket: 'bucket-a',
      objectKey: 'folder/file.txt',
    });

    expect(result).toEqual(
      expect.objectContaining({ scanned: 1, synced: 1, skipped: 0 }),
    );
    expect(externalMinioService.getObjectTags).toHaveBeenCalledWith(
      'bucket-a',
      'folder/file.txt',
    );
    expect(findNode('folder/file.txt')).toEqual(
      expect.objectContaining({
        tags: expect.objectContaining({ app_id: APP_ID, user_id: USER_ID }),
      }),
    );
  });

  it('inactivates previous object visibility when webhook tags move to another user', async () => {
    await service.syncAll();
    externalMinioService.getObjectTags.mockResolvedValueOnce({
      app_id: APP_ID,
      user_id: OTHER_USER_ID,
    });

    const result = await service.syncEvent({
      eventName: 's3:ObjectCreated:PutTagging',
      bucket: 'bucket-a',
      objectKey: 'folder/file.txt',
    });

    expect(result).toEqual(
      expect.objectContaining({ scanned: 1, synced: 1, inactivated: 2 }),
    );
    expect(findNode('folder/file.txt')).toEqual(
      expect.objectContaining({ status: 'inactive' }),
    );
    expect(findNode('folder/')).toEqual(
      expect.objectContaining({ status: 'inactive' }),
    );
    expect(findNodeForUser('folder/file.txt', OTHER_USER_ID)).toEqual(
      expect.objectContaining({
        user_id: OTHER_USER_ID,
        status: EXTERNAL_NODE_ACTIVE_STATUS,
      }),
    );
    expect(findUserApp(USER_ID, APP_ID)).toEqual(
      expect.objectContaining({
        active_file_count: 0,
        status: 'inactive',
      }),
    );
    expect(findUserApp(OTHER_USER_ID, APP_ID)).toEqual(
      expect.objectContaining({
        active_file_count: 1,
        status: EXTERNAL_NODE_ACTIVE_STATUS,
      }),
    );
  });

  it('inactivates existing object visibility when webhook tags become invalid', async () => {
    await service.syncAll();
    externalMinioService.getObjectTags.mockResolvedValueOnce({
      app_id: APP_ID,
      user_id: 'bad',
    });

    const result = await service.syncEvent({
      eventName: 's3:ObjectCreated:PutTagging',
      bucket: 'bucket-a',
      objectKey: 'folder/file.txt',
    });

    expect(result).toEqual(
      expect.objectContaining({ scanned: 1, skipped: 1, inactivated: 2 }),
    );
    expect(externalMinioService.statObject).toHaveBeenCalledTimes(1);
    expect(findNode('folder/file.txt')).toEqual(
      expect.objectContaining({ status: 'inactive' }),
    );
    expect(findUserApp(USER_ID, APP_ID)).toEqual(
      expect.objectContaining({
        active_file_count: 0,
        status: 'inactive',
      }),
    );
  });

  it('marks deleted webhook files inactive and prunes empty folders', async () => {
    await service.syncAll();

    const result = await service.syncEvent({
      eventName: 's3:ObjectRemoved:Delete',
      bucket: 'bucket-a',
      objectKey: 'folder/file.txt',
    });

    expect(result.inactivated).toBe(2);
    expect(findNode('folder/file.txt')).toEqual(
      expect.objectContaining({ status: 'inactive' }),
    );
    expect(findNode('folder/')).toEqual(
      expect.objectContaining({ status: 'inactive' }),
    );
    expect(findUserApp(USER_ID, APP_ID)).toEqual(
      expect.objectContaining({
        active_file_count: 0,
        status: 'inactive',
      }),
    );
  });

  it('keeps non-empty folders active when one child is deleted', async () => {
    externalMinioService.listObjects.mockReturnValueOnce(
      objectStream([
        { name: 'folder/file.txt', size: 5, etag: 'etag' },
        { name: 'folder/other.txt', size: 5, etag: 'etag-2' },
      ]),
    );
    await service.syncAll();

    await service.syncEvent({
      eventName: 's3:ObjectRemoved:Delete',
      bucket: 'bucket-a',
      objectKey: 'folder/file.txt',
    });

    expect(findNode('folder/')).toEqual(
      expect.objectContaining({ status: EXTERNAL_NODE_ACTIVE_STATUS }),
    );
    expect(findNode('folder/other.txt')).toEqual(
      expect.objectContaining({ status: EXTERNAL_NODE_ACTIVE_STATUS }),
    );
    expect(findUserApp(USER_ID, APP_ID)).toEqual(
      expect.objectContaining({
        active_file_count: 1,
        status: EXTERNAL_NODE_ACTIVE_STATUS,
      }),
    );
  });

  it('does not count virtual folders as visible app files', async () => {
    userApps.set(userAppKey(USER_ID, APP_ID), {
      id: 'membership-1',
      user_id: USER_ID,
      app_id: APP_ID,
      app: { id: APP_ID, bucket_name: 'bucket-a' },
      active_file_count: 1,
      status: EXTERNAL_NODE_ACTIVE_STATUS,
    });
    nodes.set(
      nodeKey({
        bucket_name: 'bucket-a',
        object_key: 'folder/',
        user_id: USER_ID,
      }),
      {
        id: 'folder-1',
        app: { id: APP_ID },
        type: 'folder',
        user_id: USER_ID,
        bucket_name: 'bucket-a',
        object_key: 'folder/',
        status: EXTERNAL_NODE_ACTIVE_STATUS,
      },
    );
    externalMinioService.listObjects.mockReturnValueOnce(objectStream([]));

    await service.syncAll();

    expect(findUserApp(USER_ID, APP_ID)).toEqual(
      expect.objectContaining({
        active_file_count: 0,
        status: 'inactive',
      }),
    );
  });

  it('skips unsupported webhook events', async () => {
    const result = await service.syncEvent({
      eventName: 's3:ObjectAccessed:Get',
      bucket: 'bucket-a',
      objectKey: 'folder/file.txt',
    });

    expect(result.skipped).toBe(1);
    expect(nodeRepo.save).not.toHaveBeenCalled();
  });

  function createStaleBuilder() {
    return {
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      execute: staleExecute,
    };
  }

  function createManager() {
    return {
      getRepository: jest.fn((entity) => {
        if (entity.name === 'ExternalAppEntity') {
          return appRepo;
        }
        if (entity.name === 'ExternalNodeEntity') {
          return {
            ...nodeRepo,
            createQueryBuilder: nodeRepo.getBuilder,
          };
        }
        if (entity.name === 'ExternalUserAppEntity') {
          return {
            ...externalUserAppRepo,
            createQueryBuilder: externalUserAppRepo.getBuilder,
          };
        }
        throw new Error(`Unexpected repository ${entity.name}`);
      }),
    };
  }

  function createNodeAggregateBuilder() {
    const state: { bucketName?: string; userId?: string } = {};
    const builder = {
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn((_condition, params) => {
        state.bucketName = params?.bucket_name;
        return builder;
      }),
      andWhere: jest.fn((condition, params) => {
        if (condition.includes('node.user_id')) {
          state.userId = params?.user_id;
        }
        return builder;
      }),
      groupBy: jest.fn().mockReturnThis(),
      addGroupBy: jest.fn().mockReturnThis(),
      getRawMany: jest.fn(async () => getActiveFileCountRows(state)),
    };
    return builder;
  }

  function createUserAppBuilder() {
    const state: { bucketName?: string; userId?: string } = {};
    const builder = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn((_condition, params) => {
        state.bucketName = params?.bucket_name;
        return builder;
      }),
      andWhere: jest.fn((_condition, params) => {
        state.userId = params?.user_id;
        return builder;
      }),
      getMany: jest.fn(async () =>
        Array.from(userApps.values()).filter(
          (item) =>
            item.app.bucket_name === state.bucketName &&
            (!state.userId || item.user_id === state.userId),
        ),
      ),
    };
    return builder;
  }

  function getActiveFileCountRows(state: { bucketName?: string; userId?: string }) {
    const counts = new Map<string, { user_id: string; app_id: string; active_file_count: number }>();
    for (const node of nodes.values()) {
      if (
        node.bucket_name !== state.bucketName ||
        node.status !== EXTERNAL_NODE_ACTIVE_STATUS ||
        node.type !== 'file' ||
        (state.userId && node.user_id !== state.userId)
      ) {
        continue;
      }
      const appId = node.app.id;
      const key = userAppKey(node.user_id, appId);
      const current = counts.get(key) ?? {
        user_id: node.user_id,
        app_id: appId,
        active_file_count: 0,
      };
      current.active_file_count++;
      counts.set(key, current);
    }
    return Array.from(counts.values()).map((item) => ({
      ...item,
      active_file_count: String(item.active_file_count),
    }));
  }

  function findNode(objectKey: string) {
    return findNodeForUser(objectKey, USER_ID);
  }

  function findNodeForUser(objectKey: string, userId: string) {
    return nodes.get(`${'bucket-a'}:${objectKey}:${userId}`);
  }

  function findUserApp(userId: string, appId: string) {
    return userApps.get(userAppKey(userId, appId));
  }
});

async function* objectStream(items: unknown[]) {
  for (const item of items) {
    yield item;
  }
}

async function* failingObjectStream() {
  throw new Error('scan failed');
}

function nodeKey(value: {
  bucket_name: string;
  object_key: string;
  user_id: string;
}) {
  return `${value.bucket_name}:${value.object_key}:${value.user_id}`;
}

function userAppKey(userId: string, appId: string) {
  return `${userId}:${appId}`;
}

function matchesWhere(item: any, where: any) {
  return Object.entries(where).every(([key, value]) => {
    if (key === 'parent') {
      return item.parent?.id === (value as { id: string }).id;
    }
    return item[key] === value;
  });
}
