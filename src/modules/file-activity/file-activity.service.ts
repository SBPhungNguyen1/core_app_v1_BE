import { Injectable, Logger } from '@nestjs/common';
import { DATE_F_ISO, DATE_F_VN } from 'src/common/constants';
import { FileActivityAction } from 'src/common/entities/file-activity.entity';
import { NodeEntity } from 'src/common/entities/node.entity';
import { UserEntity } from 'src/common/entities/user.entity';
import { FileActivityRepository } from 'src/common/repositories/file-activity.repository';
import { NodeRepository } from 'src/common/repositories/node.repository';
import { getPagination, parseDateRange, throwError } from 'src/common/helpers';
import { SpiceDbService } from 'src/spicedb/spicedb.service';
import { FileActivityListDto } from './dto/file-activity-list.dto';

export interface RecordNodeActivityInput {
  node: NodeEntity;
  action: FileActivityAction;
  actorUserId: string;
  metadata?: Record<string, any> | null;
}

@Injectable()
export class FileActivityService {
  constructor(
    private readonly fileActivityRepo: FileActivityRepository,
    private readonly nodeRepo: NodeRepository,
    private readonly spiceDbService: SpiceDbService,
  ) {}

  private readonly logger = new Logger(FileActivityService.name);

  async recordNodeActivity(input: RecordNodeActivityInput) {
    try {
      const item = this.fileActivityRepo.create({
        node: input.node,
        node_id: input.node.id,
        action: input.action,
        actor_user_id: input.actorUserId,
        node_name: input.node.name,
        node_type: input.node.type,
        parent_id: input.node.parent?.id ?? null,
        storage_provider_id: input.node.storage_provider?.id ?? null,
        metadata: input.metadata ?? null,
        created_by: input.actorUserId,
      });
      return await this.fileActivityRepo.save(item);
    } catch (error) {
      this.logger.warn(
        `Failed to record ${input.action} activity for node ${input.node.id}`,
        error as Error,
      );
      return null;
    }
  }

  async listByNode(
    nodeId: string,
    data: FileActivityListDto,
    user: UserEntity,
  ) {
    await this.findActiveNodeByPermission(nodeId, user);

    const builder = this.fileActivityRepo
      .getBuilder('activity')
      .where('activity.node_id = :node_id', { node_id: nodeId });

    if (data.action) {
      builder.andWhere('activity.action = :action', { action: data.action });
    }
    if (data.actor_user_id) {
      builder.andWhere('activity.actor_user_id = :actor_user_id', {
        actor_user_id: data.actor_user_id,
      });
    }
    if (data.date_range) {
      const dateRange = parseDateRange(data.date_range, {
        format: DATE_F_VN,
        separator: ' - ',
      });
      if (!dateRange) {
        return throwError('Invalid date_range');
      }
      const { start, end } = dateRange;
      builder.andWhere('activity.created_at BETWEEN :start AND :end', {
        start: new Date(start.format(DATE_F_ISO) + ' 00:00:00'),
        end: new Date(end.format(DATE_F_ISO) + ' 23:59:59'),
      });
    }

    return getPagination(
      builder,
      data.page,
      data.limit,
      `activity.${this.getSafeSortBy(data.sort_by)}`,
      data.sort_order,
    );
  }

  private async findActiveNodeByPermission(nodeId: string, user: UserEntity) {
    const node = await this.nodeRepo.findOne({
      where: { id: nodeId, is_deleted: 0 },
    });
    if (!node) {
      return throwError('Data not found');
    }
    const hasPermission = await this.spiceDbService.checkNodePermission(
      nodeId,
      user.id,
      'view',
    );
    if (!hasPermission) {
      return throwError('Permission denied');
    }
    return node;
  }

  private getSafeSortBy(sortBy: string) {
    return ['action', 'actor_user_id', 'created_at', 'updated_at'].includes(
      sortBy,
    )
      ? sortBy
      : 'created_at';
  }
}
