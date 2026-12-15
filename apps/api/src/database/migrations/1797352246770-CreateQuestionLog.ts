import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateQuestionLog1797352246770 implements MigrationInterface {
  name = 'CreateQuestionLog1797352246770';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "question_log" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL, "asked_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_question_log" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_question_log_user_asked_at" ON "question_log" ("user_id", "asked_at")`,
    );
    await queryRunner.query(
      `ALTER TABLE "question_log" ADD CONSTRAINT "FK_question_log_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "question_log" DROP CONSTRAINT "FK_question_log_user"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_question_log_user_asked_at"`,
    );
    await queryRunner.query(`DROP TABLE "question_log"`);
  }
}
