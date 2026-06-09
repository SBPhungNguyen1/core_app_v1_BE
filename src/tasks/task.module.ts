import { Global, Module } from '@nestjs/common';
import { TaskService } from './task.service';

@Global()
@Module({
  imports: [],
  providers: [TaskService],
})
export class TaskModule {}
