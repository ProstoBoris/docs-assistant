import { Body, Controller, Get, HttpCode, Ip, Post } from '@nestjs/common';
import type { AuthUser } from '../auth/auth-user.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AnswerResponse } from './answer.response.js';
import { AskQuestionDto } from './ask-question.dto.js';
import { QuestionQuota } from './question-quota.js';
import { QuestionsService } from './questions.service.js';
import type { QuotaResponse } from './quota.response.js';

// No @Public(): only signed-in users can ask, and only about their files.
@Controller('questions')
export class QuestionsController {
  constructor(
    private readonly questions: QuestionsService,
    private readonly quota: QuestionQuota,
  ) {}

  /** How many questions the user has left, to show before they ask. */
  @Get('quota')
  getQuota(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ): Promise<QuotaResponse> {
    return this.quota.status({ user, ip });
  }

  // 200, not 201: asking creates nothing on the server.
  @Post()
  @HttpCode(200)
  ask(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Body() body: AskQuestionDto,
  ): Promise<AnswerResponse> {
    return this.questions.ask({ user, ip }, body.question);
  }
}
