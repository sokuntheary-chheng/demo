import { describe, expect, it } from '@jest/globals';
import { Gate } from './gate.js';

describe('Gate', () => {
  it('runs a few jobs at once, queues some and refuses the rest', async () => {
    const gate = new Gate(2, 1, () => new Error('busy'));
    let active = 0;
    let most = 0;
    const releases: (() => void)[] = [];
    const job = () =>
      gate.run(async () => {
        most = Math.max(most, ++active);
        await new Promise<void>((resolve) => releases.push(resolve));
        active--;
      });

    const accepted = [job(), job(), job()];
    await expect(job()).rejects.toThrow('busy');
    while (releases.length) {
      releases.shift()!();
      await new Promise((resolve) => setImmediate(resolve));
    }
    await Promise.all(accepted);
    expect(most).toBe(2);
    await expect(gate.run(async () => 'free')).resolves.toBe('free');
  });
});
