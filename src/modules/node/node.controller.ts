import {
  Body,
  Controller,
  Delete,
  Get,
  MaxFileSizeValidator,
  Param,
  ParseFilePipe,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import 'multer';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { SkipResponseTransform } from 'src/common/decorators/skip-response-transform.decorator';
import { UserEntity } from 'src/common/entities/user.entity';
import { NodeCopyDto } from './dto/node-copy.dto';
import { NodeCreateFolderDto } from './dto/node-create-folder.dto';
import { NodeDeleteDto } from './dto/node-delete.dto';
import { NodeEmptyTrashDto } from './dto/node-empty-trash.dto';
import { NodeListDto } from './dto/node-list.dto';
import { NodeMoveDto } from './dto/node-move.dto';
import { NodeRenameDto } from './dto/node-rename.dto';
import { NodeTrashActionDto } from './dto/node-trash-action.dto';
import { NodeTrashListDto } from './dto/node-trash-list.dto';
import { NodeUploadDto } from './dto/node-upload.dto';
import { NodeService } from './node.service';
import { NodeInfoDto } from './dto/node-info.dto';

@Controller('nodes')
@ApiTags('Nodes')
@ApiBearerAuth()
export class NodeController {
  constructor(private readonly nodeService: NodeService) {}

  @Get('info')
  @ApiOperation({ summary: 'Get storage information and root node' })
  async storageInfo(
    @Query() data: NodeInfoDto,
    @CurrentUser() user: UserEntity,
  ) {
    return await this.nodeService.storageInfo(data, user);
  }

  @Get()
  @ApiOperation({ summary: 'List nodes' })
  async list(@Query() data: NodeListDto, @CurrentUser() user: UserEntity) {
    const listData = this.normalizeListQuery(data);
    const result = await this.nodeService.list(listData, user);
    return {
      ...result,
      page: listData.page,
      limit: listData.limit,
    };
  }

  @Get('trash')
  @ApiOperation({ summary: 'List trashed nodes' })
  async trashList(
    @Query() data: NodeTrashListDto,
    @CurrentUser() user: UserEntity,
  ) {
    const result = await this.nodeService.trashList(data, user);
    return {
      ...result,
      page: data.page,
      limit: data.limit,
    };
  }

  @Post('trash/restore')
  @ApiOperation({ summary: 'Restore trashed nodes' })
  async restoreTrash(
    @Body() data: NodeTrashActionDto,
    @CurrentUser() user: UserEntity,
  ) {
    await this.nodeService.restoreTrash(data.ids, user);
  }

  @Delete('trash/permanent')
  @ApiOperation({ summary: 'Permanently delete trashed nodes' })
  async permanentDeleteTrash(
    @Body() data: NodeTrashActionDto,
    @CurrentUser() user: UserEntity,
  ) {
    await this.nodeService.permanentDeleteTrash(data.ids, user);
  }

  @Delete('trash/empty')
  @ApiOperation({ summary: 'Empty trash' })
  async emptyTrash(
    @Query() data: NodeEmptyTrashDto,
    @CurrentUser() user: UserEntity,
  ) {
    await this.nodeService.emptyTrash(data, user);
  }

  @Get(':id/detail')
  @ApiOperation({ summary: 'Get node detail' })
  async detail(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: UserEntity,
  ) {
    return await this.nodeService.detail(id, user);
  }

  @Post('folder')
  @ApiOperation({ summary: 'Create a new folder' })
  async createFolder(
    @Body() data: NodeCreateFolderDto,
    @CurrentUser() user: UserEntity,
  ) {
    return await this.nodeService.createFolder(data, user);
  }

  @Post('file')
  @UseInterceptors(FileInterceptor('file_upload'))
  @ApiOperation({ summary: 'Upload node file' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file_upload'],
      properties: {
        file_upload: {
          type: 'string',
          format: 'binary',
          description: 'File up to 5MB',
        },
        parent_id: {
          type: 'string',
          nullable: true,
          default: '',
        },
        storage_provider_id: {
          type: 'string',
          nullable: true,
          default: '',
        },
      },
    },
  })
  async uploadFile(
    @Body() data: NodeUploadDto,
    @UploadedFile(
      new ParseFilePipe({
        validators: [new MaxFileSizeValidator({ maxSize: 5 * 1024 * 1024 })],
      }),
    )
    file: Express.Multer.File,
    @CurrentUser() user: UserEntity,
  ) {
    return await this.nodeService.uploadFile(data, file, user);
  }

  @Get(':id/download')
  @ApiOperation({ summary: 'Download node file' })
  @SkipResponseTransform()
  async download(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: UserEntity,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.nodeService.download(id, user);
    response.set({
      'Content-Type': result.node.mime_type || 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${result.node.name}"`,
    });
    return new StreamableFile(result.stream);
  }

  @Delete()
  @ApiOperation({ summary: 'Delete nodes' })
  async delete(@Body() data: NodeDeleteDto, @CurrentUser() user: UserEntity) {
    await this.nodeService.delete(data.ids, user);
  }

  @Put(':id/move')
  @ApiOperation({ summary: 'Move node' })
  async move(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() data: NodeMoveDto,
    @CurrentUser() user: UserEntity,
  ) {
    return await this.nodeService.move(id, data, user);
  }

  @Post(':id/copy')
  @ApiOperation({ summary: 'Copy node' })
  async copy(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() data: NodeCopyDto,
    @CurrentUser() user: UserEntity,
  ) {
    return await this.nodeService.copy(id, data, user);
  }

  @Put(':id/rename')
  @ApiOperation({ summary: 'Rename node' })
  async rename(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() data: NodeRenameDto,
    @CurrentUser() user: UserEntity,
  ) {
    return await this.nodeService.rename(id, data, user);
  }

  private normalizeListQuery(data: NodeListDto): NodeListDto {
    return {
      ...data,
      parent_id: data.parent_id?.trim() || undefined,
    };
  }
}
