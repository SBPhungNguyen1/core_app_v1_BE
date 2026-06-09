import { Module } from '@nestjs/common';
import { SettingController } from './setting.controller';
import { SettingService } from './setting.service';
import { SystemSettingRepository } from 'src/common/repositories/system-setting.repository';
import { SystemSettingEntity } from 'src/common/entities/system-setting.entity';
import { TypeOrmModule } from '@nestjs/typeorm';

@Module({
  imports: [TypeOrmModule.forFeature([SystemSettingEntity])],
  controllers: [SettingController],
  providers: [SettingService, SystemSettingRepository],
  exports: [SettingService],
})
export class SettingModule {}
