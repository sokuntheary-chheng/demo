import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { createFeedbackSchema } from '@where2open/contracts';
import { RateLimit } from '../common/rate-limit.guard.js';
import { parseOrThrow } from '../common/zod.js';
import { FeedbackService } from './feedback.service.js';

@Controller()
export class FeedbackController {
  constructor(private readonly feedback: FeedbackService) {}

  @Post('feedback')
  @RateLimit('feedback')
  @HttpCode(204)
  async send(@Body() body: unknown): Promise<void> {
    await this.feedback.submit(parseOrThrow(createFeedbackSchema, body));
  }
}
