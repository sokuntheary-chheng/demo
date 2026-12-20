import { describe, expect, it } from 'vitest';
import { demoNumber } from './demo';

describe('demoNumber', () => {
  it('takes the number out of a pool account name', () => {
    expect(demoNumber('demo03')).toBe('03');
    expect(demoNumber('demo10')).toBe('10');
  });

  it('returns null for any other name', () => {
    expect(demoNumber('guest')).toBeNull();
    expect(demoNumber('demo')).toBeNull();
    expect(demoNumber('xdemo01')).toBeNull();
  });
});
