import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddNodesPathGistIndex1781050000000 implements MigrationInterface {
  name = 'AddNodesPathGistIndex1781050000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS ltree`);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_nodes_path_gist
      ON public.nodes
      USING GIST (path)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS public.idx_nodes_path_gist`);
  }
}
