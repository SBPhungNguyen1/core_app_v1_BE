import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ParseUUIDPipe } from '@nestjs/common';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { UserEntity } from 'src/common/entities/user.entity';
import { NodeShareService } from './node-share.service';
import { NodeShareGrantDto } from './dto/node-share-grant.dto';
import { NodeShareRevokeDto } from './dto/node-share-revoke.dto';
import { NodeSharePermissionDto } from './dto/node-share-permission.dto';
import { NodeShareListDto } from './dto/node-share-list.dto';
import { NodeShareUserListDto } from './dto/node-share-user-list.dto';

@Controller('node-share')
@ApiTags('Node Share')
@ApiBearerAuth()
export class NodeShareController {
  constructor(private readonly nodeShareService: NodeShareService) {}

  @Post('grant')
  @ApiOperation({ summary: 'Grant node access to a user' })
  async grant(
    @Body() data: NodeShareGrantDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.nodeShareService.grant(data, user);
  }

  @Post('revoke')
  @ApiOperation({ summary: 'Revoke node access from a user' })
  async revoke(
    @Body() data: NodeShareRevokeDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.nodeShareService.revoke(data, user);
  }

  @Get('shared-with-me')
  @ApiOperation({ summary: 'List nodes shared with current user' })
  async shared(
    @Query() data: NodeShareListDto,
    @CurrentUser() user: UserEntity,
  ) {
    const result = await this.nodeShareService.sharedList(data, user);
    return {
      ...result,
      page: data.page,
      limit: data.limit,
    };
  }

  @Get(':nodeId/shared-users')
  @ApiOperation({ summary: 'List users shared with a node' })
  async sharedUsers(
    @Param('nodeId', new ParseUUIDPipe({ version: '4' })) nodeId: string,
    @Query() data: NodeShareUserListDto,
    @CurrentUser() user: UserEntity,
  ) {
    const result = await this.nodeShareService.sharedUsers(nodeId, data, user);
    return {
      ...result,
      page: data.page,
      limit: data.limit,
    };
  }

  @Get(':nodeId/permission')
  @ApiOperation({ summary: 'Check current user node permissions' })
  async permission(
    @Param('nodeId', new ParseUUIDPipe({ version: '4' })) nodeId: string,
    @Query() data: NodeSharePermissionDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.nodeShareService.checkPermissions(
      nodeId,
      user,
      data.permission,
    );
  }
}
