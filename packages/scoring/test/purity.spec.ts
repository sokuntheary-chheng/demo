import { describe, expect, it } from '@jest/globals';
import { readFileSync, readdirSync } from 'node:fs';

describe('package purity', () => {
  it('src imports only from within the package: no Node, network or framework modules', () => {
    const dir = new URL('../src/', import.meta.url);
    const files = readdirSync(dir).filter((f) => f.endsWith('.ts'));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const text = readFileSync(new URL(file, dir), 'utf8');
      const specifiers = [...text.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]);
      for (const s of specifiers) expect({ file, s, local: s.startsWith('./') }).toEqual({ file, s, local: true });
      expect(text).not.toMatch(/\b(fetch|process\.|require\()/);
    }
  });
});
