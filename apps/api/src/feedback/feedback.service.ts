import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CreateFeedback, FeedbackTopic } from '@where2open/contracts';
import { ApiError } from '../common/api-error.js';

const TOPIC_LABELS: Record<FeedbackTopic, string> = {
  overall: 'Overall experience',
  assessment: 'Location assessment',
  data: 'Data accuracy',
  feature: 'Feature request',
  problem: 'Report a problem',
  other: 'Other',
};

const PROVIDER_URL = 'https://api.resend.com/emails';
const DEFAULT_FROM = 'Where2Open <onboarding@resend.dev>';
const TIMEOUT_MS = 8000;

/**
 * Sends landing-page feedback to the owner's inbox. The address comes only from FEEDBACK_TO_EMAIL on the server;
 * it is never in the web bundle, a response or a log line. The mail provider is Resend over plain fetch.
 */
@Injectable()
export class FeedbackService {
  private readonly log = new Logger(FeedbackService.name);

  /** Replaced in tests. */
  fetchImpl: typeof fetch = (input, init) => fetch(input, init);

  constructor(private readonly config: ConfigService) {}

  async submit(input: CreateFeedback): Promise<void> {
    if (input.website) return;

    const apiKey = this.config.get<string>('RESEND_API_KEY');
    const to = this.config.get<string>('FEEDBACK_TO_EMAIL');
    if (!apiKey || !to) {
      this.log.warn('Feedback is not configured: set RESEND_API_KEY and FEEDBACK_TO_EMAIL');
      throw new ApiError(503, 'feedback_unavailable', 'Feedback cannot be sent right now. Please try again later.');
    }

    const label = TOPIC_LABELS[input.topic];
    const subject = `Where2Open feedback: ${label}${input.rating ? ` (${input.rating}/5)` : ''}`;
    const text = [
      `Topic: ${label}`,
      `Rating: ${input.rating ? `${input.rating} of 5` : 'not given'}`,
      `Reply email: ${input.email ?? 'not given'}`,
      '',
      input.message,
    ].join('\n');

    let status: number;
    try {
      const res = await this.fetchImpl(PROVIDER_URL, {
        method: 'POST',
        headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          from: this.config.get<string>('FEEDBACK_FROM_EMAIL') || DEFAULT_FROM,
          to: [to],
          subject,
          text,
          ...(input.email ? { reply_to: input.email } : {}),
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      status = res.status;
    } catch {
      this.log.warn('The mail provider could not be reached');
      throw new ApiError(502, 'feedback_failed', 'Your feedback could not be sent. Please try again.');
    }
    if (status < 200 || status >= 300) {
      this.log.warn(`The mail provider answered ${status}`);
      throw new ApiError(502, 'feedback_failed', 'Your feedback could not be sent. Please try again.');
    }
  }
}
