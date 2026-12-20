import type { FeedbackTopic } from '@where2open/contracts';
import { FEEDBACK_MESSAGE_MAX, FEEDBACK_MESSAGE_MIN } from '@where2open/contracts';
import { ApiRequestError } from './api';

export interface FeedbackForm {
  topic: FeedbackTopic | null;
  rating: number | null;
  message: string;
  email: string;
  website: string;
}

export const EMPTY_FEEDBACK: FeedbackForm = { topic: null, rating: null, message: '', email: '', website: '' };

export type FeedbackField = 'topic' | 'message' | 'email';
export type FeedbackFieldError = 'topicMissing' | 'messageShort' | 'messageLong' | 'emailInvalid';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Empty object means the form can be sent. The server checks the same rules again. */
export function validateFeedback(form: FeedbackForm): Partial<Record<FeedbackField, FeedbackFieldError>> {
  const errors: Partial<Record<FeedbackField, FeedbackFieldError>> = {};
  if (!form.topic) errors.topic = 'topicMissing';
  const message = form.message.trim();
  if (message.length < FEEDBACK_MESSAGE_MIN) errors.message = 'messageShort';
  else if (message.length > FEEDBACK_MESSAGE_MAX) errors.message = 'messageLong';
  const email = form.email.trim();
  if (email && (email.length > 254 || !EMAIL_PATTERN.test(email))) errors.email = 'emailInvalid';
  return errors;
}

export type FeedbackFailure = 'offline' | 'network' | 'rateLimited' | 'invalid' | 'unavailable';

/** Turns a failed send into the message the visitor sees. */
export function feedbackFailure(error: unknown, online: boolean): FeedbackFailure {
  if (!online) return 'offline';
  if (error instanceof ApiRequestError) {
    if (error.code === 'network_error' || error.code === 'timeout') return 'network';
    if (error.status === 429) return 'rateLimited';
    if (error.status === 400 || error.status === 422) return 'invalid';
  }
  return 'unavailable';
}
