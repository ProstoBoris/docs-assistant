import { Module } from '@nestjs/common';
import { EMBEDDINGS } from './embeddings.js';
import { OpenAiEmbeddings } from './openai-embeddings.js';

@Module({
  providers: [{ provide: EMBEDDINGS, useClass: OpenAiEmbeddings }],
  exports: [EMBEDDINGS],
})
export class EmbeddingsModule {}
