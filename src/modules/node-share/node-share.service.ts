import { Injectable } from '@nestjs/common';
import { NodeShareEntity } from 'src/common/entities/node-share.entity';
import { NodeEntity, NodeType } from 'src/common/entities/node.entity';
import { NodeShareRepository } from 'src/common/repositories/node-share.repository';
import { NodeRepository } from 'src/common/repositories/node.repository';
import { getPagination, throwError } from 'src/common/helpers';
import { UserEntity } from 'src/common/entities/user.entity';
import { UserRepository } from 'src/common/repositories/user.repository';
import { StorageProviderEntity } from 'src/common/entities/storage-provider.entity';
import { SpiceDbService } from 'src/spicedb/spicedb.service';
import { SpiceDbNodePermission } from 'src/spicedb/spicedb.types';
import { NodeShareGrantDto } from './dto/node-share-grant.dto';
import { NodeShareRevokeDto } from './dto/node-share-revoke.dto';
import { NodeShareListDto } from './dto/node-share-list.dto';
import { NodeShareUserListDto } from './dto/node-share-user-list.dto';
import { FileActivityService } from '../file-activity/file-activity.service';

const ACTIVE_STATUS = 'active';
const REVOKED_STATUS = 'revoked';

type NodeShareWithSharedUser = NodeShareEntity & {
  shared_user?: UserEntity;
};

export interface NodeShareBreadcrumbItem {
  id: string;
  name: string;
  type: NodeType;
  parent_id: string | null;
  depth: number;
}

@Injectable()
export class NodeShareService {
  constructor(
    private readonly nodeShareRepo: NodeShareRepository,
    private readonly nodeRepo: NodeRepository,
    private readonly userRepo: UserRepository,
    private readonly spiceDbService: SpiceDbService,
    private readonly fileActivityService: FileActivityService,
  ) {}

  async grant(data: NodeShareGrantDto, user: UserEntity) {
    const node = await this.findActiveNode(data.node_id);
    if (node.created_by === data.share_with_user_id) {
      return throwError('Cannot share node to owner');
    }
    if (user.id === data.share_with_user_id) {
      return throwError('Cannot share node to yourself');
    }
    await this.findActiveUser(data.share_with_user_id);
    await this.requireNodePermission(node.id, user.id, 'share');

    const existing = await this.findShare(
      data.node_id,
      data.share_with_user_id,
    );
    const oldActiveRole =
      existing?.status === ACTIVE_STATUS && this.isShareRole(existing.role)
        ? existing.role
        : null;

    if (oldActiveRole && oldActiveRole !== data.role) {
      await this.spiceDbService.deleteNodeRelation(
        node.id,
        oldActiveRole,
        data.share_with_user_id,
      );
    }

    try {
      await this.spiceDbService.touchNodeRelation(
        node.id,
        data.role,
        data.share_with_user_id,
      );
    } catch (error) {
      if (oldActiveRole && oldActiveRole !== data.role) {
        await this.restoreRelationshipQuietly(
          node.id,
          oldActiveRole,
          data.share_with_user_id,
        );
      }
      throw error;
    }

    try {
      const item =
        existing ??
        this.nodeShareRepo.create({
          node,
          owner_user_id: node.created_by ?? user.id,
          share_with_user_id: data.share_with_user_id,
          created_by: user.id,
        });
      item.node = node;
      item.owner_user_id = node.created_by ?? user.id;
      item.share_with_user_id = data.share_with_user_id;
      item.role = data.role;
      item.status = ACTIVE_STATUS;
      item.revoked_by = null;
      item.revoked_at = null;
      item.metadata = data.metadata ?? null;
      item.updated_by = user.id;
      const saved = await this.nodeShareRepo.save(item);
      await this.fileActivityService.recordNodeActivity({
        node,
        action: 'share_grant',
        actorUserId: user.id,
        metadata: {
          share_with_user_id: data.share_with_user_id,
          role: data.role,
          previous_role: oldActiveRole,
        },
      });
      return this.toShareResponse(saved);
    } catch (error) {
      await this.spiceDbService.deleteNodeRelationshipQuietly({
        resourceType: 'node',
        resourceId: node.id,
        relation: data.role,
        subjectType: 'user',
        subjectId: data.share_with_user_id,
      });
      if (oldActiveRole && oldActiveRole !== data.role) {
        await this.restoreRelationshipQuietly(
          node.id,
          oldActiveRole,
          data.share_with_user_id,
        );
      }
      throw error;
    }
  }

  async revoke(data: NodeShareRevokeDto, user: UserEntity) {
    const node = await this.findActiveNode(data.node_id);
    await this.requireNodePermission(node.id, user.id, 'share');
    const item = await this.findActiveShare(
      data.node_id,
      data.share_with_user_id,
    );

    await this.spiceDbService.deleteNodeRelation(
      node.id,
      this.requireShareRole(item.role),
      data.share_with_user_id,
    );

    try {
      item.status = REVOKED_STATUS;
      item.revoked_by = user.id;
      item.revoked_at = new Date();
      item.updated_by = user.id;
      const saved = await this.nodeShareRepo.save(item);
      await this.fileActivityService.recordNodeActivity({
        node,
        action: 'share_revoke',
        actorUserId: user.id,
        metadata: {
          share_with_user_id: data.share_with_user_id,
          role: this.requireShareRole(item.role),
          revoked_at: item.revoked_at.toISOString(),
        },
      });
      return this.toShareResponse(saved);
    } catch (error) {
      await this.restoreRelationshipQuietly(
        node.id,
        this.requireShareRole(item.role),
        data.share_with_user_id,
      );
      throw error;
    }
  }

  async checkPermissions(
    nodeId: string,
    user: UserEntity,
    permission?: SpiceDbNodePermission,
  ) {
    await this.findActiveNode(nodeId);
    const permissions: SpiceDbNodePermission[] = permission
      ? [permission]
      : ['view', 'edit', 'delete', 'share'];
    const result: Record<SpiceDbNodePermission, boolean> = {
      view: false,
      edit: false,
      delete: false,
      share: false,
    };
    const checks = await Promise.all(
      permissions.map(async (item) => ({
        permission: item,
        allowed: await this.spiceDbService.checkNodePermission(
          nodeId,
          user.id,
          item,
        ),
      })),
    );
    for (const item of checks) {
      result[item.permission] = item.allowed;
    }
    return permission ? { [permission]: result[permission] } : result;
  }

  async sharedList(data: NodeShareListDto, user: UserEntity) {
    if (data.parent_id) {
      return this.sharedChildrenList(data, user);
    }

    const allowedNodeIds = await this.spiceDbService.lookupNodeResources(
      user.id,
      'view',
    );
    if (allowedNodeIds.length === 0) {
      return { items: [], total: 0, breadcrumb: [] };
    }

    const builder = this.nodeShareRepo
      .getBuilder('share')
      .leftJoinAndSelect('share.node', 'node')
      .leftJoinAndSelect('node.parent', 'parent')
      .leftJoinAndSelect('node.storage_provider', 'storage_provider')
      .where('share.share_with_user_id = :user_id', { user_id: user.id })
      .andWhere('share.status = :status', { status: ACTIVE_STATUS })
      .andWhere('node.is_deleted = 0')
      .andWhere('node.id IN (:...allowed_node_ids)', {
        allowed_node_ids: allowedNodeIds,
      });

    if (data.type) {
      builder.andWhere('node.type = :type', { type: data.type });
    }
    if (data.name) {
      builder.andWhere('node.name LIKE :name', { name: `%${data.name}%` });
    }

    const result = await getPagination(
      builder,
      data.page,
      data.limit,
      this.getShareSortBy(data.sort_by),
      data.sort_order,
    );
    return {
      ...result,
      items: result.items.map((item) =>
        this.toSharedNodeResponse(item.node, item),
      ),
      breadcrumb: [],
    };
  }

  async sharedUsers(
    nodeId: string,
    data: NodeShareUserListDto,
    user: UserEntity,
  ) {
    const node = await this.findActiveNode(nodeId);
    await this.requireNodePermission(node.id, user.id, 'share');

    const builder = this.nodeShareRepo
      .getBuilder('share')
      .leftJoinAndMapOne(
        'share.shared_user',
        UserEntity,
        'shared_user',
        'shared_user.id = share.share_with_user_id',
      )
      .select([
        'share.id',
        'share.role',
        'share.metadata',
        'share.created_at',
        'share.updated_at',
        'shared_user.id',
        'shared_user.name',
        'shared_user.username',
        'shared_user.email',
        'shared_user.status',
      ])
      .where('share.node_id = :node_id', { node_id: node.id })
      .andWhere('share.status = :status', { status: ACTIVE_STATUS });

    if (data.role) {
      builder.andWhere('share.role = :role', { role: data.role });
    }
    if (data.name) {
      builder.andWhere('shared_user.name LIKE :name', {
        name: `%${data.name}%`,
      });
    }
    if (data.username) {
      builder.andWhere('shared_user.username LIKE :username', {
        username: `%${data.username}%`,
      });
    }
    if (data.email) {
      builder.andWhere('shared_user.email LIKE :email', {
        email: `%${data.email}%`,
      });
    }

    const result = await getPagination(
      builder,
      data.page,
      data.limit,
      this.getSharedUserSortBy(data.sort_by),
      data.sort_order,
    );
    return {
      ...result,
      items: result.items.map((item) =>
        this.toSharedUserResponse(item as NodeShareWithSharedUser),
      ),
    };
  }

  private async sharedChildrenList(data: NodeShareListDto, user: UserEntity) {
    const parent = await this.findActiveNode(data.parent_id!);
    await this.requireNodePermission(data.parent_id!, user.id, 'view');

    const builder = this.nodeRepo
      .getBuilder('node')
      .leftJoinAndSelect('node.parent', 'parent')
      .leftJoinAndSelect('node.storage_provider', 'storage_provider')
      .where('parent.id = :parent_id', { parent_id: data.parent_id })
      .andWhere('node.is_deleted = 0');

    if (data.type) {
      builder.andWhere('node.type = :type', { type: data.type });
    }
    if (data.name) {
      builder.andWhere('node.name LIKE :name', { name: `%${data.name}%` });
    }

    const result = await getPagination(
      builder,
      data.page,
      data.limit,
      `node.${this.getNodeSortBy(data.sort_by)}`,
      data.sort_order,
    );
    return {
      ...result,
      items: result.items.map((item) => this.toSharedNodeResponse(item)),
      breadcrumb: await this.getNodeBreadcrumb(parent),
    };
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

  private async findActiveNode(id: string) {
    const item = await this.nodeRepo.findOne({
      where: { id, is_deleted: 0 },
      relations: { parent: true, storage_provider: true },
    });
    if (!item) {
      return throwError('Data not found');
    }
    return item;
  }

  private async findActiveUser(id: string) {
    const item = await this.userRepo.findOne({
      where: { id, status: 1 },
    });
    if (!item) {
      return throwError('User not found');
    }
    return item;
  }

  private async findShare(nodeId: string, shareWithUserId: string) {
    return this.nodeShareRepo.findOne({
      where: {
        node: { id: nodeId },
        share_with_user_id: shareWithUserId,
      },
      relations: { node: true },
    });
  }

  private async findActiveShare(nodeId: string, shareWithUserId: string) {
    const item = await this.nodeShareRepo.findOne({
      where: {
        node: { id: nodeId },
        share_with_user_id: shareWithUserId,
        status: ACTIVE_STATUS,
      },
      relations: { node: true },
    });
    if (!item) {
      return throwError('Data not found');
    }
    return item;
  }

  private async restoreRelationshipQuietly(
    nodeId: string,
    role: 'viewer' | 'editor',
    userId: string,
  ) {
    try {
      await this.spiceDbService.touchNodeRelation(nodeId, role, userId);
    } catch {
      return;
    }
  }

  private toShareResponse(item: NodeShareEntity) {
    return {
      ...item,
      node: item.node ? this.toNodeRelationResponse(item.node) : undefined,
    };
  }

  private toSharedNodeResponse(node: NodeEntity, share?: NodeShareEntity) {
    return {
      ...node,
      parent: this.toNodeRelationResponse(node.parent),
      storage_provider: this.toNodeRelationResponse(node.storage_provider),
      share: share
        ? {
            id: share.id,
            role: share.role,
            status: share.status,
            owner_user_id: share.owner_user_id,
            share_with_user_id: share.share_with_user_id,
            created_at: share.created_at,
            updated_at: share.updated_at,
          }
        : null,
    };
  }

  private toSharedUserResponse(item: NodeShareWithSharedUser) {
    const user = item.shared_user;
    return {
      id: user?.id,
      name: user?.name,
      username: user?.username,
      email: user?.email,
      status: user?.status,
      share: {
        id: item.id,
        role: item.role,
        metadata: item.metadata,
        created_at: item.created_at,
        updated_at: item.updated_at,
      },
    };
  }

  private async getNodeBreadcrumb(
    item: NodeEntity,
  ): Promise<NodeShareBreadcrumbItem[]> {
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

  private toNodeBreadcrumbResponse(item: NodeEntity): NodeShareBreadcrumbItem {
    return {
      id: item.id,
      name: item.name,
      type: item.type,
      parent_id: item.parent?.id ?? null,
      depth: item.depth,
    };
  }

  private isShareRole(role: string): role is 'viewer' | 'editor' {
    return role === 'viewer' || role === 'editor';
  }

  private requireShareRole(role: string) {
    if (this.isShareRole(role)) {
      return role;
    }
    return throwError('Invalid share role');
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

  private getShareSortBy(sortBy: string) {
    if (['role', 'status', 'created_at', 'updated_at'].includes(sortBy)) {
      return `share.${sortBy}`;
    }
    return `node.${this.getNodeSortBy(sortBy)}`;
  }

  private getNodeSortBy(sortBy: string) {
    return ['name', 'type', 'size', 'created_at', 'updated_at'].includes(sortBy)
      ? sortBy
      : 'created_at';
  }

  private getSharedUserSortBy(sortBy: string) {
    if (['role', 'created_at', 'updated_at'].includes(sortBy)) {
      return `share.${sortBy}`;
    }
    if (['name', 'username', 'email', 'status'].includes(sortBy)) {
      return `shared_user.${sortBy}`;
    }
    return 'share.created_at';
  }
}
