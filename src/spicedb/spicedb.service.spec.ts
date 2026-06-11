import { ConfigService } from '@nestjs/config';

const mockSpiceDbClient = {
  writeRelationships: jest.fn(),
  deleteRelationships: jest.fn(),
  checkPermission: jest.fn(),
};

jest.mock('@authzed/authzed-node', () => ({
  v1: {
    ClientSecurity: {
      SECURE: 'secure',
      INSECURE_LOCALHOST_ALLOWED: 'insecure',
    },
    RelationshipUpdate_Operation: {
      TOUCH: 2,
      DELETE: 3,
    },
    CheckPermissionResponse_Permissionship: {
      HAS_PERMISSION: 2,
      NO_PERMISSION: 1,
    },
    NewClient: jest.fn(() => ({ promises: mockSpiceDbClient })),
    ObjectReference: { create: jest.fn((value) => value) },
    Relationship: { create: jest.fn((value) => value) },
    RelationshipUpdate: { create: jest.fn((value) => value) },
    WriteRelationshipsRequest: { create: jest.fn((value) => value) },
    DeleteRelationshipsRequest: { create: jest.fn((value) => value) },
    CheckPermissionRequest: { create: jest.fn((value) => value) },
  },
}));

import { v1 } from '@authzed/authzed-node';
import { SpiceDbService } from './spicedb.service';

describe('SpiceDbService', () => {
  let service: SpiceDbService;

  beforeEach(() => {
    jest.clearAllMocks();
    mockSpiceDbClient.writeRelationships.mockResolvedValue({});
    mockSpiceDbClient.deleteRelationships.mockResolvedValue({});
    mockSpiceDbClient.checkPermission.mockResolvedValue({
      permissionship: v1.CheckPermissionResponse_Permissionship.HAS_PERMISSION,
    });
    service = new SpiceDbService({
      getOrThrow: jest.fn((key: string) => {
        if (key === 'SPICEDB_TOKEN') {
          return 'token';
        }
        return '';
      }),
      get: jest.fn((key: string) => {
        if (key === 'SPICEDB_ENDPOINT') {
          return 'localhost:50051';
        }
        if (key === 'SPICEDB_INSECURE') {
          return 'true';
        }
        return undefined;
      }),
    } as unknown as ConfigService);
  });

  it('creates an insecure localhost client from config', () => {
    expect(v1.NewClient).toHaveBeenCalledWith(
      'token',
      'localhost:50051',
      v1.ClientSecurity.INSECURE_LOCALHOST_ALLOWED,
    );
  });

  it('touches node user relationships', async () => {
    await service.touchNodeRelation('node-1', 'viewer', 'user-2');

    expect(mockSpiceDbClient.writeRelationships).toHaveBeenCalledWith({
      updates: [
        {
          operation: v1.RelationshipUpdate_Operation.TOUCH,
          relationship: {
            resource: { objectType: 'node', objectId: 'node-1' },
            relation: 'viewer',
            subject: {
              object: { objectType: 'user', objectId: 'user-2' },
              optionalRelation: '',
            },
          },
        },
      ],
      optionalPreconditions: [],
    });
  });

  it('deletes node user relationships', async () => {
    await service.deleteNodeRelation('node-1', 'editor', 'user-2');

    expect(mockSpiceDbClient.deleteRelationships).toHaveBeenCalledWith({
      relationshipFilter: {
        resourceType: 'node',
        optionalResourceId: 'node-1',
        optionalResourceIdPrefix: '',
        optionalRelation: 'editor',
        optionalSubjectFilter: {
          subjectType: 'user',
          optionalSubjectId: 'user-2',
        },
      },
      optionalPreconditions: [],
      optionalLimit: 0,
      optionalAllowPartialDeletions: false,
    });
  });

  it('checks node permissions', async () => {
    await expect(
      service.checkNodePermission('node-1', 'user-2', 'view'),
    ).resolves.toBe(true);
    expect(mockSpiceDbClient.checkPermission).toHaveBeenCalledWith({
      resource: { objectType: 'node', objectId: 'node-1' },
      permission: 'view',
      subject: {
        object: { objectType: 'user', objectId: 'user-2' },
        optionalRelation: '',
      },
    });
  });

  it('syncs owner and parent relationships for a node', async () => {
    await service.syncNodeRelationships({
      id: 'node-2',
      created_by: 'user-1',
      parent: { id: 'node-1' },
    } as never);

    expect(mockSpiceDbClient.writeRelationships).toHaveBeenCalledTimes(2);
    expect(mockSpiceDbClient.deleteRelationships).not.toHaveBeenCalled();
  });

  it('touches the new parent before deleting the previous parent', async () => {
    await service.syncNodeRelationships(
      {
        id: 'node-2',
        created_by: 'user-1',
        parent: { id: 'node-new' },
      } as never,
      { previousParentId: 'node-old' },
    );

    expect(mockSpiceDbClient.writeRelationships).toHaveBeenLastCalledWith(
      expect.objectContaining({
        updates: [
          expect.objectContaining({
            relationship: expect.objectContaining({
              relation: 'parent',
              subject: expect.objectContaining({
                object: { objectType: 'node', objectId: 'node-new' },
              }),
            }),
          }),
        ],
      }),
    );
    expect(mockSpiceDbClient.deleteRelationships).toHaveBeenCalledWith(
      expect.objectContaining({
        relationshipFilter: expect.objectContaining({
          optionalResourceId: 'node-2',
          optionalRelation: 'parent',
          optionalSubjectFilter: expect.objectContaining({
            subjectType: 'node',
            optionalSubjectId: 'node-old',
          }),
        }),
      }),
    );
  });

  it('can replace existing parent subjects for backfill', async () => {
    await service.syncNodeRelationships(
      {
        id: 'node-2',
        created_by: 'user-1',
        parent: { id: 'node-1' },
      } as never,
      { replaceParent: true },
    );

    expect(mockSpiceDbClient.deleteRelationships).toHaveBeenCalledWith(
      expect.objectContaining({
        relationshipFilter: expect.objectContaining({
          optionalResourceId: 'node-2',
          optionalRelation: 'parent',
          optionalSubjectFilter: expect.objectContaining({
            subjectType: 'node',
            optionalSubjectId: '',
          }),
        }),
      }),
    );
  });
});
