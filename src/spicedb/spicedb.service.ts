import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v1 } from '@authzed/authzed-node';
import { NodeEntity } from 'src/common/entities/node.entity';
import {
  SpiceDbNodePermission,
  SpiceDbNodeRelation,
  SpiceDbRelationshipInput,
} from './spicedb.types';

const NODE_OBJECT_TYPE = 'node';
const USER_OBJECT_TYPE = 'user';

@Injectable()
export class SpiceDbService {
  private readonly logger = new Logger(SpiceDbService.name);
  private readonly client: v1.ZedPromiseClientInterface;

  constructor(private readonly configService: ConfigService) {
    const token = this.configService.getOrThrow<string>('SPICEDB_TOKEN');
    const endpoint =
      this.configService.get<string>('SPICEDB_ENDPOINT') || 'localhost:50051';
    const insecure =
      this.isTruthyEnv(this.configService.get<string>('SPICEDB_INSECURE')) ||
      endpoint.startsWith('localhost') ||
      endpoint.startsWith('127.0.0.1');
    const security = this.getClientSecurity(endpoint, insecure);

    this.client = v1.NewClient(token, endpoint, security).promises;
  }

  async touchRelationship(input: SpiceDbRelationshipInput) {
    await this.writeRelationship(input, v1.RelationshipUpdate_Operation.TOUCH);
  }

  async deleteRelationship(input: SpiceDbRelationshipInput) {
    await this.deleteRelationships(input);
  }

  async checkNodePermission(
    nodeId: string,
    userId: string,
    permission: SpiceDbNodePermission,
  ) {
    const response = await this.client.checkPermission(
      v1.CheckPermissionRequest.create({
        resource: this.objectRef(NODE_OBJECT_TYPE, nodeId),
        permission,
        subject: {
          object: this.objectRef(USER_OBJECT_TYPE, userId),
          optionalRelation: '',
        },
      }),
    );
    return (
      response.permissionship ===
      v1.CheckPermissionResponse_Permissionship.HAS_PERMISSION
    );
  }

  async lookupNodeResources(
    userId: string,
    permission: SpiceDbNodePermission,
    limit = 0,
  ) {
    const responses = await this.client.lookupResources(
      v1.LookupResourcesRequest.create({
        resourceObjectType: NODE_OBJECT_TYPE,
        permission,
        subject: {
          object: this.objectRef(USER_OBJECT_TYPE, userId),
          optionalRelation: '',
        },
        optionalLimit: limit,
      }),
    );
    return responses.map((item) => item.resourceObjectId);
  }

  async syncNodeRelationships(
    node: NodeEntity,
    options: {
      previousParentId?: string | null;
      replaceParent?: boolean;
      syncOwner?: boolean;
    } = {},
  ) {
    if (options.syncOwner !== false && node.created_by) {
      await this.touchNodeRelation(node.id, 'owner', node.created_by);
    }
    if (options.replaceParent) {
      await this.deleteNodeRelationSubjects(
        node.id,
        'parent',
        NODE_OBJECT_TYPE,
      );
    }
    if (node.parent?.id) {
      await this.touchNodeParentRelation(node.id, node.parent.id);
    }
    if (
      options.previousParentId &&
      options.previousParentId !== node.parent?.id
    ) {
      await this.deleteNodeParentRelation(node.id, options.previousParentId);
    }
  }

  async deleteNodeRelationships(nodeId: string) {
    await this.deleteRelationships({
      resourceType: NODE_OBJECT_TYPE,
      resourceId: nodeId,
      relation: '',
      subjectType: '',
      subjectId: '',
    });
  }

  async deleteNodeRelationshipQuietly(input: SpiceDbRelationshipInput) {
    try {
      await this.deleteRelationship(input);
    } catch (error) {
      this.logger.error('Failed to delete SpiceDB relationship', error);
    }
  }

  async touchNodeRelation(
    nodeId: string,
    relation: Exclude<SpiceDbNodeRelation, 'parent'>,
    userId: string,
  ) {
    await this.touchRelationship({
      resourceType: NODE_OBJECT_TYPE,
      resourceId: nodeId,
      relation,
      subjectType: USER_OBJECT_TYPE,
      subjectId: userId,
    });
  }

  async deleteNodeRelation(
    nodeId: string,
    relation: Exclude<SpiceDbNodeRelation, 'parent'>,
    userId: string,
  ) {
    await this.deleteRelationship({
      resourceType: NODE_OBJECT_TYPE,
      resourceId: nodeId,
      relation,
      subjectType: USER_OBJECT_TYPE,
      subjectId: userId,
    });
  }

  async touchNodeParentRelation(nodeId: string, parentId: string) {
    await this.touchRelationship({
      resourceType: NODE_OBJECT_TYPE,
      resourceId: nodeId,
      relation: 'parent',
      subjectType: NODE_OBJECT_TYPE,
      subjectId: parentId,
    });
  }

  async deleteNodeParentRelation(nodeId: string, parentId: string) {
    await this.deleteRelationship({
      resourceType: NODE_OBJECT_TYPE,
      resourceId: nodeId,
      relation: 'parent',
      subjectType: NODE_OBJECT_TYPE,
      subjectId: parentId,
    });
  }

  private async writeRelationship(
    input: SpiceDbRelationshipInput,
    operation: v1.RelationshipUpdate_Operation,
  ) {
    await this.client.writeRelationships(
      v1.WriteRelationshipsRequest.create({
        updates: [
          v1.RelationshipUpdate.create({
            operation,
            relationship: this.relationship(input),
          }),
        ],
        optionalPreconditions: [],
      }),
    );
  }

  private async deleteNodeRelationSubjects(
    nodeId: string,
    relation: SpiceDbNodeRelation,
    subjectType: string,
  ) {
    await this.deleteRelationships({
      resourceType: NODE_OBJECT_TYPE,
      resourceId: nodeId,
      relation,
      subjectType,
      subjectId: '',
    });
  }

  private async deleteRelationships(input: SpiceDbRelationshipInput) {
    await this.client.deleteRelationships(
      v1.DeleteRelationshipsRequest.create({
        relationshipFilter: {
          resourceType: input.resourceType,
          optionalResourceId: input.resourceId,
          optionalResourceIdPrefix: '',
          optionalRelation: input.relation,
          optionalSubjectFilter: input.subjectType
            ? {
                subjectType: input.subjectType,
                optionalSubjectId: input.subjectId,
              }
            : undefined,
        },
        optionalPreconditions: [],
        optionalLimit: 0,
        optionalAllowPartialDeletions: false,
      }),
    );
  }

  private relationship(input: SpiceDbRelationshipInput) {
    return v1.Relationship.create({
      resource: this.objectRef(input.resourceType, input.resourceId),
      relation: input.relation,
      subject: {
        object: this.objectRef(input.subjectType, input.subjectId),
        optionalRelation: '',
      },
    });
  }

  private objectRef(objectType: string, objectId: string) {
    return v1.ObjectReference.create({
      objectType,
      objectId,
    });
  }

  private getClientSecurity(endpoint: string, insecure: boolean) {
    if (!insecure) {
      return v1.ClientSecurity.SECURE;
    }
    return endpoint.startsWith('localhost:')
      ? v1.ClientSecurity.INSECURE_LOCALHOST_ALLOWED
      : v1.ClientSecurity.INSECURE_PLAINTEXT_CREDENTIALS;
  }

  private isTruthyEnv(value: string | undefined) {
    return ['1', 'true', 'yes', 'on'].includes(
      (value || '').trim().toLowerCase(),
    );
  }
}
