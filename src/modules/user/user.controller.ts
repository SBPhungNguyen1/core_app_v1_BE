import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UserService } from './user.service';
import { UserListDto } from './dto/user-list.dto';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { UserEntity } from 'src/common/entities/user.entity';
import { CheckPermission } from 'src/common/decorators/check-permission.decorator';
import { PERMISSIONS } from '../role/permissions';

@Controller('users')
@ApiTags('Users')
@ApiBearerAuth()
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get()
  @CheckPermission(PERMISSIONS.user.list)
  async list(@Query() data: UserListDto, @CurrentUser() user: UserEntity) {
    const result = await this.userService.list(data, user);
    return {
      ...result,
      page: data.page,
      limit: data.limit,
    };
  }
}
