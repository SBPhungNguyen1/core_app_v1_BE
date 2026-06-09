import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UserLogListDto } from './dto/user-log-list.dto';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { UserEntity } from 'src/common/entities/user.entity';
import { UserLogService } from './user-log.service';

@Controller('user-logs')
@ApiTags('User Logs')
@ApiBearerAuth()
export class UserLogController {
  constructor(private readonly userLogService: UserLogService) {}

  @Get()
  async list(@Query() data: UserLogListDto, @CurrentUser() user: UserEntity) {
    return await this.userLogService.list(data, user);
  }

  @Get(':id/detail')
  async detail(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: UserEntity,
  ) {
    return await this.userLogService.detail(id, user);
  }
}
