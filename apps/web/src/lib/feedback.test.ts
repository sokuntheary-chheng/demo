import { describe, expect, it } from 'vitest';
import { ApiRequestError } from './api';
import { EMPTY_FEEDBACK, feedbackFailure, validateFeedback } from './feedback';

const valid = { ...EMPTY_FEEDBACK, topic: 'feature' as const, message: 'Please add more data' };

describe('validateFeedback', () => {
  it('needs a topic and a message', () => {
    expect(validateFeedback(EMPTY_FEEDBACK)).toEqual({ topic: 'topicMissing', message: 'messageShort' });
    expect(validateFeedback({ ...valid, message: '  ab ' })).toEqual({ message: 'messageShort' });
  });

  it('accepts a form with no rating and no email', () => {
    expect(validateFeedback(valid)).toEqual({});
  });

  it('checks the email only when one is given', () => {
    expect(validateFeedback({ ...valid, email: '   ' })).toEqual({});
    expect(validateFeedback({ ...valid, email: 'not-an-email' })).toEqual({ email: 'emailInvalid' });
    expect(validateFeedback({ ...valid, email: 'a@b.co' })).toEqual({});
  });

  it('refuses a message that is too long', () => {
    expect(validateFeedback({ ...valid, message: 'x'.repeat(2001) })).toEqual({ message: 'messageLong' });
  });
});

describe('feedbackFailure', () => {
  it('reports offline before anything else', () => {
    expect(feedbackFailure(new ApiRequestError('network_error', 'x', 0), false)).toBe('offline');
  });

  it('maps connection problems, limits and server errors', () => {
    expect(feedbackFailure(new ApiRequestError('network_error', 'x', 0), true)).toBe('network');
    expect(feedbackFailure(new ApiRequestError('timeout', 'x', 0), true)).toBe('network');
    expect(feedbackFailure(new ApiRequestError('rate_limited', 'x', 429), true)).toBe('rateLimited');
    expect(feedbackFailure(new ApiRequestError('validation_failed', 'x', 422), true)).toBe('invalid');
    expect(feedbackFailure(new ApiRequestError('feedback_failed', 'x', 502), true)).toBe('unavailable');
    expect(feedbackFailure(new Error('boom'), true)).toBe('unavailable');
  });
});
