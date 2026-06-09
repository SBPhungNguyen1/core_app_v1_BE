import { Global, Module } from '@nestjs/common';
import { ShareService } from './share.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserLogRepository } from 'src/common/repositories/user-log.repository';
import { UserLogEntity } from 'src/common/entities/user-log.entity';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([UserLogEntity])],
  providers: [ShareService, UserLogRepository],
  exports: [ShareService],
})
export class ShareModule {}
