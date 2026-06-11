import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { SpiceDbService } from './spicedb.service';

@Global()
@Module({
  imports: [ConfigModule],
  providers: [SpiceDbService],
  exports: [SpiceDbService],
})
export class SpiceDbModule {}
