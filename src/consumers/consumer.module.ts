import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { QUEUE_NAME_EMAIL } from 'src/common/constants';
import { SendMailConsumer } from 'src/consumers/send-mail.consumer';
import { SettingModule } from 'src/modules/setting/setting.module';

@Module({
  imports: [
    BullModule.registerQueue({
      name: QUEUE_NAME_EMAIL,
    }),
    SettingModule,
  ],
  providers: [SendMailConsumer],
  exports: [BullModule],
})
export class ConsumerModule {}
