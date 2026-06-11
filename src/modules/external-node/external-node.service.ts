import { Injectable } from '@nestjs/common';
import { Readable } from 'stream';
import { ExternalAppEntity } from 'src/common/entities/external-app.entity';
import {
  ExternalNodeEntity,
  ExternalNodeType,
} from 'src/common/entities/external-node.entity';
import { UserEntity } from 'src/common/entities/user.entity';
import { ExternalNodeRepository } from 'src/common/repositories/external-node.repository';
import { ExternalUserAppRepository } from 'src/common/repositories/external-user-app.repository';
import { getPagination, throwError } from 'src/common/helpers';
import { EXTERNAL_NODE_ACTIVE_STATUS } from './external-node.constants';
import { ExternalMinioService } from './external-minio.service';
import { ExternalNodeListDto } from './dto/external-node-list.dto';

export interface ExternalAppResponse {
  id: string;
  name: string;
  bucket_name: string;
  status: string;
  last_synced_at: Date | null;
}

export interface ExternalNodeResponse {
  id: string;
  app: ExternalAppResponse | null;
  type: ExternalNodeType;
  user_id: string;
  bucket_name: string;
  object_key: string;
  path: string | null;
  depth: number;
  parent_id: string | null;
  name: string;
  extension: string;
  mime_type: string;
  size: number;
  checksum: string | null;
  source_last_modified_at: Date | null;
  tags: Record<string, string> | null;
  metadata: Record<string, any> | null;
  status: string;
  last_synced_at: Date | null;
  inactive_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

@Injectable()
export class ExternalNodeService {
  constructor(
    private readonly externalNodeRepo: ExternalNodeRepository,
    private readonly externalUserAppRepo: ExternalUserAppRepository,
    private readonly externalMinioService: ExternalMinioService,
  ) {}

  async apps(user: UserEntity) {
    const items = await this.externalUserAppRepo
      .getBuilder('membership')
      .innerJoinAndSelect('membership.app', 'app')
      .where('membership.user_id = :user_id', { user_id: user.id })
      .andWhere('membership.status = :status', {
        status: EXTERNAL_NODE_ACTIVE_STATUS,
      })
      .andWhere('membership.active_file_count > 0')
      .andWhere('app.status = :app_status', {
        app_status: EXTERNAL_NODE_ACTIVE_STATUS,
      })
      .orderBy('app.name', 'ASC')
      .getMany();
    return items.map((item) => this.toAppResponse(item.app));
  }

  async list(data: ExternalNodeListDto, user: UserEntity) {
    const builder = this.externalNodeRepo
      .getBuilder('node')
      .leftJoinAndSelect('node.app', 'app')
      .leftJoinAndSelect('node.parent', 'parent')
      .where('node.user_id = :user_id', { user_id: user.id })
      .andWhere('node.status = :status', {
        status: EXTERNAL_NODE_ACTIVE_STATUS,
      });

    if (data.parent_id) {
      await this.findActiveFolder(data.parent_id, user);
      builder.andWhere('parent.id = :parent_id', { parent_id: data.parent_id });
    } else {
      builder.andWhere('node.parent_id IS NULL');
    }
    if (data.app_id) {
      builder.andWhere('app.id = :app_id', { app_id: data.app_id });
    }
    if (data.name) {
      builder.andWhere('node.name LIKE :name', { name: `%${data.name}%` });
    }
    if (data.type) {
      builder.andWhere('node.type = :type', { type: data.type });
    }

    const result = await getPagination(
      builder,
      data.page,
      data.limit,
      `node.${this.getSafeSortBy(data.sort_by)}`,
      data.sort_order,
    );
    return {
      ...result,
      items: result.items.map((item) => this.toNodeResponse(item)),
    };
  }

  async detail(id: string, user: UserEntity) {
    return this.toNodeResponse(await this.findActiveNode(id, user));
  }

  async download(
    id: string,
    user: UserEntity,
  ): Promise<{ node: ExternalNodeResponse; stream: Readable }> {
    const item = await this.findActiveNode(id, user);
    if (item.type !== 'file') {
      return throwError('Invalid file');
    }
    return {
      node: this.toNodeResponse(item),
      stream: await this.externalMinioService.getObjectStream(
        item.bucket_name,
        item.object_key,
      ),
    };
  }

  private async findActiveNode(id: string, user: UserEntity) {
    const item = await this.externalNodeRepo.findOne({
      where: {
        id,
        user_id: user.id,
        status: EXTERNAL_NODE_ACTIVE_STATUS,
      },
      relations: { app: true, parent: true },
    });
    if (!item) {
      return throwError('Data not found');
    }
    return item;
  }

  private async findActiveFolder(id: string, user: UserEntity) {
    const item = await this.externalNodeRepo.findOne({
      where: {
        id,
        user_id: user.id,
        type: 'folder',
        status: EXTERNAL_NODE_ACTIVE_STATUS,
      },
    });
    if (!item) {
      return throwError('Data not found');
    }
    return item;
  }

  private toAppResponse(item: ExternalAppEntity): ExternalAppResponse {
    return {
      id: item.id,
      name: item.name,
      bucket_name: item.bucket_name,
      status: item.status,
      last_synced_at: item.last_synced_at,
    };
  }

  private toNodeResponse(item: ExternalNodeEntity): ExternalNodeResponse {
    return {
      id: item.id,
      app: item.app ? this.toAppResponse(item.app) : null,
      type: item.type,
      user_id: item.user_id,
      bucket_name: item.bucket_name,
      object_key: item.object_key,
      path: item.path,
      depth: item.depth,
      parent_id: item.parent?.id ?? null,
      name: item.name,
      extension: item.extension,
      mime_type: item.mime_type,
      size: Number(item.size),
      checksum: item.checksum,
      source_last_modified_at: item.source_last_modified_at,
      tags: item.tags,
      metadata: item.metadata,
      status: item.status,
      last_synced_at: item.last_synced_at,
      inactive_at: item.inactive_at,
      created_at: item.created_at,
      updated_at: item.updated_at,
    };
  }

  private getSafeSortBy(sortBy: string) {
    return [
      'name',
      'type',
      'depth',
      'size',
      'source_last_modified_at',
      'last_synced_at',
      'created_at',
      'updated_at',
    ].includes(sortBy)
      ? sortBy
      : 'created_at';
  }
}
