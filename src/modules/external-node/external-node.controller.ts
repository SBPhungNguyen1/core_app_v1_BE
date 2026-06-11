import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  StreamableFile,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { Public } from 'src/common/decorators/is-public.decorator';
import { SkipResponseTransform } from 'src/common/decorators/skip-response-transform.decorator';
import { UserEntity } from 'src/common/entities/user.entity';
import { ExternalNodeListDto } from './dto/external-node-list.dto';
import { ExternalNodeQueueService } from './external-node-queue.service';
import { ExternalNodeService } from './external-node.service';

type MinioWebhookPayload = {
  EventName?: string;
  Key?: string;
  Records?: Array<{
    eventName?: string;
    s3?: {
      bucket?: { name?: string };
      object?: { key?: string };
    };
  }>;
};

@Controller('external-nodes')
@ApiTags('External Nodes')
@ApiBearerAuth()
export class ExternalNodeController {
  constructor(
    private readonly externalNodeService: ExternalNodeService,
    private readonly externalNodeQueueService: ExternalNodeQueueService,
    private readonly configService: ConfigService,
  ) {}

  @Get('apps')
  @ApiOperation({ summary: 'List external apps for current user' })
  async apps(@CurrentUser() user: UserEntity) {
    return this.externalNodeService.apps(user);
  }

  @Get()
  @ApiOperation({ summary: 'List external nodes for current user' })
  async list(
    @Query() data: ExternalNodeListDto,
    @CurrentUser() user: UserEntity,
  ) {
    const result = await this.externalNodeService.list(
      this.normalizeListQuery(data),
      user,
    );
    return {
      ...result,
      page: data.page,
      limit: data.limit,
    };
  }

  @Get(':id/detail')
  @ApiOperation({ summary: 'Get external node detail' })
  async detail(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: UserEntity,
  ) {
    return this.externalNodeService.detail(id, user);
  }

  @Get(':id/download')
  @ApiOperation({ summary: 'Download external node file' })
  @SkipResponseTransform()
  async download(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: UserEntity,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.externalNodeService.download(id, user);
    response.set({
      'Content-Type': result.node.mime_type || 'application/octet-stream',
      'Content-Disposition': buildAttachmentContentDisposition(
        result.node.name,
      ),
    });
    return new StreamableFile(result.stream);
  }

  @Public()
  @Post('webhook/sync')
  @ApiOperation({ summary: 'Enqueue external node sync from MinIO webhook' })
  async webhookSync(
    @Headers('authorization') authorization: string | undefined,
    @Body() data: MinioWebhookPayload,
  ) {
    const secret = getBearerToken(authorization);
    if (
      !secret ||
      secret !== this.configService.get<string>('EXTERNAL_MINIO_WEBHOOK_SECRET')
    ) {
      throw new UnauthorizedException();
    }

    const events = parseMinioWebhookEvents(data);
    for (const event of events) {
      await this.externalNodeQueueService.enqueueSyncEvent(event);
    }
    return { enqueued: events.length };
  }

  private normalizeListQuery(data: ExternalNodeListDto): ExternalNodeListDto {
    return {
      ...data,
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access
      parent_id: data.parent_id?.trim() || undefined,
    };
  }
}

function buildAttachmentContentDisposition(filename: string) {
  const fallback = filename
    .replace(/[\r\n"]/g, '_')
    .replace(/[^\x20-\x7E]/g, '_')
    .trim();
  const safeFallback = fallback || 'download';
  return `attachment; filename="${safeFallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

function getBearerToken(authorization?: string) {
  const [scheme, token] = (authorization ?? '').split(' ');
  return scheme?.toLowerCase() === 'bearer' && token ? token : undefined;
}

function parseMinioWebhookEvents(data: MinioWebhookPayload) {
  const records = Array.isArray(data.Records) ? data.Records : [];
  const fallback = parseTopLevelMinioKey(data.Key);
  if (records.length > 0) {
    return records
      .map((record) => ({
        eventName: record.eventName ?? data.EventName ?? '',
        bucket: record.s3?.bucket?.name ?? fallback?.bucket ?? '',
        objectKey: decodeMinioObjectKey(
          record.s3?.object?.key ?? fallback?.objectKey ?? '',
        ),
        rawEvent: record as Record<string, any>,
      }))
      .filter((event) => event.eventName && event.bucket && event.objectKey);
  }

  if (!data.EventName || !fallback) {
    return [];
  }
  return [
    {
      eventName: data.EventName,
      bucket: fallback.bucket,
      objectKey: decodeMinioObjectKey(fallback.objectKey),
      rawEvent: data as Record<string, any>,
    },
  ];
}

function parseTopLevelMinioKey(key?: string) {
  if (!key) {
    return null;
  }
  const separatorIndex = key.indexOf('/');
  if (separatorIndex <= 0 || separatorIndex === key.length - 1) {
    return null;
  }
  return {
    bucket: key.slice(0, separatorIndex),
    objectKey: key.slice(separatorIndex + 1),
  };
}

function decodeMinioObjectKey(key: string) {
  try {
    return decodeURIComponent(key.replace(/\+/g, ' '));
  } catch {
    return key;
  }
}
