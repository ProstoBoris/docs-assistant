import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateDocuments1796831273285 implements MigrationInterface {
  name = 'CreateDocuments1796831273285';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "documents" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "owner_id" uuid NOT NULL, "filename" character varying(255) NOT NULL, "content_type" character varying(100) NOT NULL, "size_bytes" integer NOT NULL, "storage_key" character varying(255) NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'uploaded', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_ac51aa5181ee2036f5ca482857c" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_888a4852e27627d1ebd8a094e9" ON "documents"  ("owner_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "documents" ADD CONSTRAINT "FK_888a4852e27627d1ebd8a094e98" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "documents" DROP CONSTRAINT "FK_888a4852e27627d1ebd8a094e98"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_888a4852e27627d1ebd8a094e9"`,
    );
    await queryRunner.query(`DROP TABLE "documents"`);
  }
}
