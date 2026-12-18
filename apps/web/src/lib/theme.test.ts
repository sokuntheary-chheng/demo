import { describe, expect, it } from 'vitest';
import { THEME_INIT_SCRIPT, THEME_STORAGE_KEY, resolveTheme } from './theme';

describe('resolveTheme', () => {
  it('uses the explicit choice and only follows the system on System', () => {
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
  });
});

describe('theme init script', () => {
  const run = (stored: string | null, prefersDark: boolean) => {
    const root: { dataset: Record<string, string> } = { dataset: {} };
    const sandbox = {
      localStorage: { getItem: (key: string) => (key === THEME_STORAGE_KEY ? stored : null) },
      window: { matchMedia: () => ({ matches: prefersDark }) },
      document: { documentElement: root },
    };
    new Function('localStorage', 'window', 'document', THEME_INIT_SCRIPT)(sandbox.localStorage, sandbox.window, sandbox.document);
    return root.dataset.theme;
  };

  it('matches resolveTheme for every stored value', () => {
    for (const stored of [null, 'system', 'light', 'dark'] as const) {
      for (const prefersDark of [true, false]) {
        expect(run(stored, prefersDark)).toBe(resolveTheme((stored ?? 'system') as 'system' | 'light' | 'dark', prefersDark));
      }
    }
  });

  it('does not throw when storage is blocked', () => {
    const root: { dataset: Record<string, string> } = { dataset: {} };
    const blocked = { getItem: () => { throw new Error('blocked'); } };
    expect(() => new Function('localStorage', 'window', 'document', THEME_INIT_SCRIPT)(blocked, { matchMedia: () => ({ matches: true }) }, { documentElement: root })).not.toThrow();
  });
});
