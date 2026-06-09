import { Body, Controller, Delete, Get, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from 'src/common/decorators/is-public.decorator';
import { SettingService } from './setting.service';
import { SettingUpdateDto } from './dto/settting-update.dto';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { UserEntity } from 'src/common/entities/user.entity';
import { SettingUpdateEmailDto } from './dto/settting-update-email.dto';

@Controller('setting')
@ApiTags('Settings')
@ApiBearerAuth()
export class SettingController {
  constructor(private readonly settingService: SettingService) {}

  // @Public()
  // @Get('public')
  // @ApiOperation({
  //   summary: 'Get public settings',
  //   description: 'Get settings that are available without authentication.',
  // })
  // async getPublicSettings() {
  //   return await this.settingService.getPublicSettings();
  // }

  // @Get('all')
  // @ApiOperation({
  //   summary: 'Get all settings',
  //   description: 'Get all system settings.',
  // })
  // async getAllSettings() {
  //   return await this.settingService.getAllSettings();
  // }

  // @Get('email')
  // @ApiOperation({
  //   summary: 'Get email settings',
  //   description: 'Get email configuration settings.',
  // })
  // async getEmailSetting() {
  //   return await this.settingService.getEmailSetting();
  // }

  // @Put()
  // @ApiOperation({
  //   summary: 'Update settings',
  //   description: 'Update one or more system settings.',
  // })
  // async updateSetting(
  //   @Body() data: SettingUpdateDto,
  //   @CurrentUser() user: UserEntity,
  // ) {
  //   await this.settingService.saveSettings(data, user);
  // }

  // @Put('email')
  // @ApiOperation({
  //   summary: 'Update email settings',
  //   description: 'Update email configuration settings.',
  // })
  // async updateEmailSetting(
  //   @Body() data: SettingUpdateEmailDto,
  //   @CurrentUser() user: UserEntity,
  // ) {
  //   const emailSettings: SettingUpdateDto = {
  //     items: [
  //       {
  //         code: 'email.host',
  //         type: 'string',
  //         value: data.host,
  //         is_public: 0,
  //       },
  //       {
  //         code: 'email.port',
  //         type: 'number',
  //         value: String(data.port),
  //         is_public: 0,
  //       },
  //       {
  //         code: 'email.username',
  //         type: 'string',
  //         value: data.username,
  //         is_public: 0,
  //       },
  //       {
  //         code: 'email.password',
  //         type: 'string',
  //         value: data.password,
  //         is_public: 0,
  //       },
  //       {
  //         code: 'email.from_address',
  //         type: 'string',
  //         value: data.from_address,
  //         is_public: 0,
  //       },
  //       {
  //         code: 'email.from_name',
  //         type: 'string',
  //         value: data.from_name,
  //         is_public: 0,
  //       },
  //       {
  //         code: 'email.secure',
  //         type: 'number',
  //         value: String(data.secure),
  //         is_public: 0,
  //       },
  //     ],
  //   };
  //   await this.settingService.saveSettings(emailSettings, user);
  // }

  // @Delete(':code')
  // @ApiOperation({
  //   summary: 'Delete setting by code',
  //   description: 'Delete a system setting by its code.',
  // })
  // async deleteSetting(
  //   @Query('code') code: string,
  //   @CurrentUser() user: UserEntity,
  // ) {
  //   await this.settingService.deleteSettingByCode(code, user);
  // }

  // @Delete('group/:group')
  // @ApiOperation({
  //   summary: 'Delete settings by group',
  //   description: 'Delete all system settings in a group.',
  // })
  // async deleteSettingsByGroup(
  //   @Query('group') group: string,
  //   @CurrentUser() user: UserEntity,
  // ) {
  //   await this.settingService.deleteSettingsByGroup(group, user);
  // }
}
