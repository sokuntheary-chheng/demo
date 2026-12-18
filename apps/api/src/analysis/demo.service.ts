import { Injectable } from '@nestjs/common';
import { AnalysisService } from './analysis.service.js';
import type { AnalysisResult } from './analysis.types.js';
import { DEMO_LABEL_PREFIX, GuestWorkspaceService } from './guest-workspace.service.js';

/** The three sites of the demo script, at 1 km. Coordinates are the reference points used throughout the project. */
export const DEMO_SITES = [
  { id: 'sensok-st1003', khan: 'Sen Sok', lng: 104.8832, lat: 11.5945 },
  { id: 'tk-st315', khan: 'Toul Kork', lng: 104.8984, lat: 11.5762 },
  { id: 'ttp-st155', khan: 'Chamkar Mon', lng: 104.9148, lat: 11.5385 },
] as const;

export const DEMO_RADIUS_M = 1000;
export const DEMO_BUSINESS_TYPE = 'specialty-cafe';

export function demoLabel(khan: string): string {
  return `${DEMO_LABEL_PREFIX} ${khan}`;
}

/**
 * Demo candidates (D-20): three real reference points, scored by the real engine and stored with a "Demo candidate"
 * label so the interface can load them in one click. They are not listings and not recommendations.
 */
@Injectable()
export class DemoService {
  constructor(
    private readonly analyses: AnalysisService,
    private readonly workspace: GuestWorkspaceService,
  ) {}

  list(): Promise<AnalysisResult[]> {
    return this.workspace.listDemo();
  }

  /** Creates the demo candidates that are missing. Safe to run again. */
  async seed(): Promise<{ created: string[]; existing: string[] }> {
    const have = new Set((await this.workspace.listDemo()).map((r) => r.label));
    const created: string[] = [];
    const existing: string[] = [];
    for (const site of DEMO_SITES) {
      const label = demoLabel(site.khan);
      if (have.has(label)) {
        existing.push(label);
        continue;
      }
      await this.analyses.create(
        { lng: site.lng, lat: site.lat, radiusM: DEMO_RADIUS_M, businessTypeId: DEMO_BUSINESS_TYPE },
        { label },
      );
      created.push(label);
    }
    return { created, existing };
  }

  reset(): Promise<{ analyses: number; comparisons: number }> {
    return this.workspace.deleteDemo();
  }
}
