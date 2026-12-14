import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import type { AuthUser } from '../auth/auth-user.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AnswerResponse } from './answer.response.js';
import { AskQuestionDto } from './ask-question.dto.js';
import { QuestionsService } from './questions.service.js';

// No @Public(): only signed-in users can ask, and only about their files.
@Controller('questions')
export class QuestionsController {
  constructor(private readonly questions: QuestionsService) {}

  // 200, not 201: asking creates nothing on the server.
  @Post()
  @HttpCode(200)
  ask(
    @CurrentUser() user: AuthUser,
    @Body() body: AskQuestionDto,
  ): Promise<AnswerResponse> {
    return this.questions.ask(user, body.question);
  }
}
