import { describe, expect, it } from 'vitest';
import { CHAT_MAX_LENGTH, checkChatInput } from './chat';

describe('checkChatInput', () => {
  it('refuses empty and whitespace-only messages', () => {
    expect(checkChatInput('')).toEqual({ ok: false, error: 'empty' });
    expect(checkChatInput('   \n\t ')).toEqual({ ok: false, error: 'empty' });
  });

  it('trims a valid message', () => {
    expect(checkChatInput('  hello  ')).toEqual({ ok: true, text: 'hello' });
  });

  it('refuses a message over the length limit', () => {
    expect(checkChatInput('a'.repeat(CHAT_MAX_LENGTH + 1))).toEqual({ ok: false, error: 'tooLong' });
    expect(checkChatInput('a'.repeat(CHAT_MAX_LENGTH)).ok).toBe(true);
  });
});
