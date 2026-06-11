import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddExternalNodesActiveFileAggregateIndex1781170000000 implements MigrationInterface {
  name = 'AddExternalNodesActiveFileAggregateIndex1781170000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_external_nodes_active_file_bucket_user_app
      ON public.external_nodes (bucket_name, user_id, app_id)
      WHERE status = 'active' AND type = 'file'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS public.idx_external_nodes_active_file_bucket_user_app`,
    );
  }
}
