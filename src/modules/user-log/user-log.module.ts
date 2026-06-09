import { Module } from '@nestjs/common';
import { UserLogController } from './user-log.controller';
import { UserLogService } from './user-log.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserLogEntity } from 'src/common/entities/user-log.entity';
import { UserLogRepository } from 'src/common/repositories/user-log.repository';

@Module({
  imports: [TypeOrmModule.forFeature([UserLogEntity])],
  controllers: [UserLogController],
  providers: [UserLogService, UserLogRepository],
})
export class UserLogModule {}
