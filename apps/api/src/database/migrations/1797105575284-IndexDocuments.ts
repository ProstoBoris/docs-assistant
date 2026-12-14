import type { MigrationInterface, QueryRunner } from 'typeorm';

export class IndexDocuments1797105575284 implements MigrationInterface {
  name = 'IndexDocuments1797105575284';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "documents" ADD "failure_reason" character varying(500)`,
    );
    await queryRunner.query(
      `CREATE TABLE "document_chunks" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "document_id" uuid NOT NULL, "chunk_index" integer NOT NULL, "page" integer, "content" text NOT NULL, "embedding" vector(1536) NOT NULL, CONSTRAINT "UQ_2a33856c811764d7ed06a05b633" UNIQUE ("document_id", "chunk_index"), CONSTRAINT "PK_7f9060084e9b872dbb567193978" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "document_chunks" ADD CONSTRAINT "FK_b371ff8bc1e4f65fc3d01420be5" FOREIGN KEY ("document_id") REFERENCES "documents"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    // Finds the chunks nearest to a question without comparing it with
    // every chunk. HNSW is an approximate index: much faster, and in
    // practice it returns almost exactly the same results.
    await queryRunner.query(
      `CREATE INDEX "IDX_document_chunks_embedding" ON "document_chunks" USING hnsw ("embedding" vector_cosine_ops)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_document_chunks_embedding"`,
    );
    await queryRunner.query(
      `ALTER TABLE "document_chunks" DROP CONSTRAINT "FK_b371ff8bc1e4f65fc3d01420be5"`,
    );
    await queryRunner.query(`DROP TABLE "document_chunks"`);
    await queryRunner.query(
      `ALTER TABLE "documents" DROP COLUMN "failure_reason"`,
    );
  }
}
