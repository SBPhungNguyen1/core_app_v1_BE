import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { UserEntity } from 'src/common/entities/user.entity';
import { ProfileService } from './profile.service';
import { ProfileUpdateDto } from './dto/profile-update.dto';
import { ProfileUpdatePasswordDto } from './dto/profile-update-password.dto';

@Controller('profile')
@ApiTags('Profile')
@ApiBearerAuth()
export class ProfileController {
  constructor(private readonly profileService: ProfileService) {}

  @Get()
  async getProfile(@CurrentUser() user: UserEntity) {
    return await this.profileService.getProfile(user);
  }

  // @Put()
  // async updateProfile(
  //   @Body() data: ProfileUpdateDto,
  //   @CurrentUser() user: UserEntity,
  // ) {
  //   return await this.profileService.updateProfile(data, user);
  // }

  // @Put('password')
  // async updatePassword(
  //   @Body() data: ProfileUpdatePasswordDto,
  //   @CurrentUser() user: UserEntity,
  // ) {
  //   await this.profileService.updatePassword(data, user);
  // }
}
