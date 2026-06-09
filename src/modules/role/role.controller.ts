import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RoleListDto } from './dto/role-list.dto';
import { RoleService } from './role.service';
import { RoleCreateDto } from './dto/role-create.dto';
import { BaseDeleteDto } from 'src/common/base/dto/base-delete.dto';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { UserEntity } from 'src/common/entities/user.entity';
import { CheckPermission } from 'src/common/decorators/check-permission.decorator';
import { PERMISSIONS } from './permissions';

@Controller('roles')
@ApiTags('Roles')
@ApiBearerAuth()
export class RoleController {
  constructor(private readonly roleService: RoleService) {}

  // @Get()
  // @CheckPermission(PERMISSIONS.role.list)
  // async list(@Query() data: RoleListDto) {
  //   const result = await this.roleService.list(data);
  //   return {
  //     ...result,
  //     page: data.page,
  //     limit: data.limit,
  //   };
  // }

  // @Post()
  // @CheckPermission(PERMISSIONS.role.create)
  // async create(@Body() data: RoleCreateDto, @CurrentUser() user: UserEntity) {
  //   return await this.roleService.create(data, user);
  // }

  // @Get(':id/detail')
  // @CheckPermission(PERMISSIONS.role.detail)
  // async detail(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
  //   const item = await this.roleService.detail(id);
  //   return item;
  // }

  // @Put(':id')
  // @CheckPermission(PERMISSIONS.role.update)
  // async update(
  //   @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  //   @Body() data: RoleCreateDto,
  //   @CurrentUser() user: UserEntity,
  // ) {
  //   return await this.roleService.update(id, data, user);
  // }

  // @Delete()
  // @CheckPermission(PERMISSIONS.role.delete)
  // async delete(@Body() data: BaseDeleteDto, @CurrentUser() user: UserEntity) {
  //   await this.roleService.delete(data.ids, user);
  // }

  // @Get('permissions')
  // permissions() {
  //   return this.roleService.getPermissions();
  // }
}
