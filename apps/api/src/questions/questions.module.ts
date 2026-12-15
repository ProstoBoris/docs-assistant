import { Module } from '@nestjs/common';
import { EmbeddingsModule } from '../embeddings/embeddings.module.js';
import { ANSWER_MODEL } from './answer-model.js';
import { ChunkSearch } from './chunk-search.js';
import { OpenAiAnswerModel } from './openai-answer-model.js';
import { QuestionQuota } from './question-quota.js';
import { QuestionsController } from './questions.controller.js';
import { QuestionsService } from './questions.service.js';

@Module({
  imports: [EmbeddingsModule],
  controllers: [QuestionsController],
  providers: [
    QuestionsService,
    ChunkSearch,
    QuestionQuota,
    { provide: ANSWER_MODEL, useClass: OpenAiAnswerModel },
  ],
})
export class QuestionsModule {}
