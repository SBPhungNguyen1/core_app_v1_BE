import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddExternalNodesPathGistIndex1781160000000
  implements MigrationInterface
{
  name = 'AddExternalNodesPathGistIndex1781160000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS ltree`);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_external_nodes_path_gist
      ON public.external_nodes
      USING GIST (path)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS public.idx_external_nodes_path_gist`,
    );
  }
}
