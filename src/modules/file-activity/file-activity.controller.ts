import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { UserEntity } from 'src/common/entities/user.entity';
import { FileActivityListDto } from './dto/file-activity-list.dto';
import { FileActivityService } from './file-activity.service';

@Controller('file-activities')
@ApiTags('File Activities')
@ApiBearerAuth()
export class FileActivityController {
  constructor(private readonly fileActivityService: FileActivityService) {}

  @Get('node/:nodeId')
  @ApiOperation({ summary: 'List node activity' })
  async listByNode(
    @Param('nodeId', new ParseUUIDPipe({ version: '4' })) nodeId: string,
    @Query() data: FileActivityListDto,
    @CurrentUser() user: UserEntity,
  ) {
    const result = await this.fileActivityService.listByNode(
      nodeId,
      data,
      user,
    );
    return {
      ...result,
      page: data.page,
      limit: data.limit,
    };
  }
}
