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

@Controller('nodes')
@ApiTags('Nodes')
@ApiBearerAuth()
export class NodeController {
  constructor(private readonly nodeService: NodeService) {}

  @Get()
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
  async restoreTrash(
    @Body() data: NodeTrashActionDto,
    @CurrentUser() user: UserEntity,
  ) {
    await this.nodeService.restoreTrash(data.ids, user);
  }

  @Delete('trash/permanent')
  async permanentDeleteTrash(
    @Body() data: NodeTrashActionDto,
    @CurrentUser() user: UserEntity,
  ) {
    await this.nodeService.permanentDeleteTrash(data.ids, user);
  }

  @Delete('trash/empty')
  async emptyTrash(
    @Query() data: NodeEmptyTrashDto,
    @CurrentUser() user: UserEntity,
  ) {
    await this.nodeService.emptyTrash(data, user);
  }

  @Get(':id/detail')
  async detail(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: UserEntity,
  ) {
    return await this.nodeService.detail(id, user);
  }

  @Post('folder')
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
  async delete(@Body() data: NodeDeleteDto, @CurrentUser() user: UserEntity) {
    await this.nodeService.delete(data.ids, user);
  }

  @Put(':id/move')
  async move(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() data: NodeMoveDto,
    @CurrentUser() user: UserEntity,
  ) {
    return await this.nodeService.move(id, data, user);
  }

  @Post(':id/copy')
  async copy(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() data: NodeCopyDto,
    @CurrentUser() user: UserEntity,
  ) {
    return await this.nodeService.copy(id, data, user);
  }

  @Put(':id/rename')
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
