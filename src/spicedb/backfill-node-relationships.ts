import { ConfigService } from '@nestjs/config';
import dataSource from 'src/database/data-source';
import { NodeEntity } from 'src/common/entities/node.entity';
import { SpiceDbService } from './spicedb.service';

const BATCH_SIZE = 200;

async function main() {
  await dataSource.initialize();
  const repo = dataSource.getRepository(NodeEntity);
  const spiceDbService = new SpiceDbService(new ConfigService());
  let processed = 0;

  try {
    for (;;) {
      const nodes = await repo.find({
        where: { is_deleted: 0 },
        relations: { parent: true },
        order: { depth: 'ASC', created_at: 'ASC' },
        skip: processed,
        take: BATCH_SIZE,
      });
      if (nodes.length === 0) {
        break;
      }
      for (const node of nodes) {
        await spiceDbService.syncNodeRelationships(node, {
          replaceParent: true,
        });
      }
      processed += nodes.length;
      console.log(`Backfilled ${processed} node SpiceDB relationships`);
    }
    console.log(`Completed SpiceDB node relationship backfill: ${processed}`);
  } finally {
    await dataSource.destroy();
  }
}

void main().catch(async (error) => {
  console.error('Failed to backfill SpiceDB node relationships', error);
  if (dataSource.isInitialized) {
    await dataSource.destroy();
  }
  process.exit(1);
});
