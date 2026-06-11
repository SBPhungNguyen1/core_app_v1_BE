import { NestFactory } from '@nestjs/core';
import { AppModule } from 'src/app.module';
import { ExternalNodeSyncService } from './external-node-sync.service';

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule);
  try {
    const service = app.get(ExternalNodeSyncService);
    const userId = getArgValue('--user-id');
    const result = userId
      ? await service.syncUser(userId)
      : await service.syncAll();
    console.log(JSON.stringify(result));
  } finally {
    await app.close();
  }
}

function getArgValue(name: string) {
  const prefix = `${name}=`;
  const arg = process.argv.find((item) => item.startsWith(prefix));
  return arg ? arg.slice(prefix.length) : undefined;
}

void main().catch((error) => {
  console.error('External node sync failed', error);
  process.exit(1);
});
