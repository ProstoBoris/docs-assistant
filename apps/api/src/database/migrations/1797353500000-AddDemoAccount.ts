import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddDemoAccount1797353500000 implements MigrationInterface {
  name = 'AddDemoAccount1797353500000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD "is_demo" boolean NOT NULL DEFAULT false`,
    );
    // At most one demo account.
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_users_single_demo" ON "users" ("is_demo") WHERE "is_demo"`,
    );
    // Who asked, for the demo's per-visitor limit.
    await queryRunner.query(
      `ALTER TABLE "question_log" ADD "ip" character varying(45)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "question_log" DROP COLUMN "ip"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_users_single_demo"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "is_demo"`);
  }
}
