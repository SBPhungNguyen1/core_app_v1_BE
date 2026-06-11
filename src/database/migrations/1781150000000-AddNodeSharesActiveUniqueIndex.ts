import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddNodeSharesActiveUniqueIndex1781150000000 implements MigrationInterface {
  name = 'AddNodeSharesActiveUniqueIndex1781150000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_node_shares_active_node_user
      ON public."node_shares" (node_id, share_with_user_id)
      WHERE status = 'active'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS public.uq_node_shares_active_node_user`,
    );
  }
}
