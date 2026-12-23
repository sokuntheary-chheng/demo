import type { ReportData, ReportSite } from '@where2open/contracts';

const COLUMNS = [
  'report_version',
  'generated_at',
  'business',
  'business_type',
  'area',
  'radius_m',
  'rank',
  'label',
  'district',
  'latitude',
  'longitude',
  'score',
  'confidence',
  'population_score',
  'target_score',
  'competition_score',
  'accessibility_score',
  'facilities_score',
  'strengths',
  'weaknesses',
  'residents_500m',
  'residents_1km',
  'similar_places_500m',
  'similar_places_1km',
  'similar_per_10k_1km',
  'commercial_places_1km',
  'bus_stops_1km',
  'major_road_km_1km',
  'data_warnings',
  'business_description_by_you',
  'sangkat',
  'sangkat_population_model_estimate',
  'sangkat_places_per_10k',
  'sangkat_data_coverage',
];

/**
 * A cell is quoted when it needs it. A cell that starts with =, +, - or @ gets a leading apostrophe, so a spreadsheet
 * never runs a place name or a note as a formula.
 */
export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text) && typeof value === 'string') text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function row(report: ReportData, site: ReportSite): unknown[] {
  const near = site.catchments.find((c) => c.radiusM === 500);
  const wide = site.catchments.find((c) => c.radiusM === 1000);
  const score = (key: string) => site.factors.find((f) => f.key === key)?.score ?? null;
  return [
    report.version,
    report.generatedAt,
    report.business.name,
    report.business.type,
    report.run.district ? `${report.run.district}, ${report.run.city}` : report.run.city,
    report.run.radiusM,
    site.rank,
    site.label,
    site.khan,
    site.lat,
    site.lng,
    site.score,
    site.confidence,
    score('population'),
    score('target'),
    score('competition'),
    score('accessibility'),
    score('facilities'),
    site.strengths.join('; '),
    site.weaknesses.join('; '),
    near?.residents ?? null,
    wide?.residents ?? null,
    near?.competitors ?? null,
    wide?.competitors ?? null,
    wide?.competitorsPer10k ?? null,
    wide?.facilities ?? null,
    wide?.busStops ?? null,
    wide?.roadKm ?? null,
    site.warnings.map((w) => w.message).join(' | '),
    report.business.description ?? null,
    site.area?.name ?? null,
    site.area?.population ?? null,
    site.area?.placesPer10k ?? null,
    site.area?.coverage ?? null,
  ];
}

/** One table, one row per site (your own location first for an evaluation). A missing factor is an empty cell, never a zero. */
export function reportCsv(report: ReportData): string {
  const sites = report.yourLocation ? [report.yourLocation, ...report.sites] : report.sites;
  const lines = [COLUMNS.join(','), ...sites.map((s) => row(report, s).map(csvCell).join(','))];
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
