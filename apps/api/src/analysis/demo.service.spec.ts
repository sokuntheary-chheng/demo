import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { DEMO_BUSINESS_TYPE, DEMO_RADIUS_M, DEMO_SITES, DemoService, demoLabel } from './demo.service.js';
import type { AnalysisResult } from './analysis.types.js';

function build(existing: string[] = []) {
  const stored: Array<{ label: string }> = existing.map((label) => ({ label }));
  const create = jest.fn(async (_body: unknown, options?: { label?: string }) => {
    stored.push({ label: options?.label ?? '' });
    return { id: 'x', label: options?.label ?? null } as AnalysisResult;
  });
  const workspace = {
    listDemo: jest.fn(async () => stored as unknown as AnalysisResult[]),
    deleteDemo: jest.fn(async () => ({ analyses: stored.length, comparisons: 1 })),
  };
  return { service: new DemoService({ create } as never, workspace as never), create, workspace };
}

describe('DemoService', () => {
  let ctx: ReturnType<typeof build>;
  beforeEach(() => {
    ctx = build();
  });

  it('uses the three agreed sites at 1 km for the coffee-shop preset', () => {
    expect(DEMO_SITES.map((s) => [s.id, s.khan])).toEqual([
      ['sensok-st1003', 'Sen Sok'],
      ['tk-st315', 'Toul Kork'],
      ['ttp-st155', 'Chamkar Mon'],
    ]);
    expect(DEMO_RADIUS_M).toBe(1000);
    expect(DEMO_BUSINESS_TYPE).toBe('specialty-cafe');
  });

  it('labels every demo candidate so it cannot be mistaken for a listing', () => {
    expect(demoLabel('Sen Sok')).toBe('Demo candidate: Sen Sok');
  });

  it('creates the three candidates through the normal scoring path, each with its label', async () => {
    const r = await ctx.service.seed();
    expect(r.created).toEqual(['Demo candidate: Sen Sok', 'Demo candidate: Toul Kork', 'Demo candidate: Chamkar Mon']);
    expect(ctx.create).toHaveBeenCalledTimes(3);
    expect(ctx.create.mock.calls[0][0]).toEqual({ lng: 104.8832, lat: 11.5945, radiusM: 1000, businessTypeId: 'specialty-cafe' });
    expect(ctx.create.mock.calls[0][1]).toEqual({ label: 'Demo candidate: Sen Sok' });
  });

  it('is safe to run twice: it only creates what is missing', async () => {
    const again = build(['Demo candidate: Toul Kork']);
    const r = await again.service.seed();
    expect(r.created).toEqual(['Demo candidate: Sen Sok', 'Demo candidate: Chamkar Mon']);
    expect(r.existing).toEqual(['Demo candidate: Toul Kork']);
    expect(again.create).toHaveBeenCalledTimes(2);
  });

  it('resets by removing only the demo candidates', async () => {
    expect(await ctx.service.reset()).toEqual({ analyses: 0, comparisons: 1 });
    expect(ctx.workspace.deleteDemo).toHaveBeenCalledTimes(1);
  });
});
