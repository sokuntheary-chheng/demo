import type { AreaRecommendation, AreaSignalView } from '@where2open/contracts';

export type RecommendationKind = AreaRecommendation['kind'];

/** Café, restaurant and mart are the three kinds the area text is written for; every other type gets the neutral text. */
export function recommendationKind(businessTypeId: string): RecommendationKind {
  if (businessTypeId === 'specialty-cafe') return 'cafe';
  if (businessTypeId === 'restaurant') return 'restaurant';
  if (businessTypeId === 'convenience') return 'mart';
  return 'general';
}

const NOUN: Record<RecommendationKind, string> = {
  cafe: 'cafés',
  restaurant: 'restaurants',
  mart: 'marts (convenience stores and supermarkets)',
  general: 'places of this kind',
};

/** Things no open dataset can tell, so the owner must check them on the ground. Always shown with a recommendation. */
const VERIFY: Record<RecommendationKind, string[]> = {
  cafe: [
    'Foot traffic past the site at the hours you would open (the data has none).',
    'Whether students, office workers or residents live close enough to become regulars.',
    'Cafés that exist but are not mapped in OpenStreetMap, and how busy the nearest ones are.',
    'Rent, lease terms and seating or parking for the space.',
  ],
  restaurant: [
    'Lunch and dinner foot traffic, and whether people eat locally or travel in (the data has none).',
    'Restaurants that exist but are not mapped, including street food and small family places.',
    'Delivery access and kitchen, licence and ventilation rules for the space.',
    'Rent, lease terms and parking.',
  ],
  mart: [
    'How many households live within a short walk (population here is a model estimate, not a household count).',
    'Traditional markets, kiosks and shops that are not mapped as convenience stores.',
    'Delivery access, opening hours that people need, and parking.',
    'Rent, lease terms and supplier terms.',
  ],
  general: [
    'Foot traffic, rent and lease terms (the data has none).',
    'Competitors that exist but are not mapped in OpenStreetMap.',
    'Whether this business type depends on something this area lacks.',
  ],
};

export interface RecommendationInput {
  type: { id: string; name: string; isTuned: boolean };
  signal: AreaSignalView | null;
  coverage: 'High' | 'Medium' | 'Low';
  population: number;
  places: number;
  roadKm: number | null;
}

const num = (x: number) => Math.round(x * 10) / 10;

function confidenceOf(coverage: RecommendationInput['coverage'], tuned: boolean, verdict: boolean): AreaRecommendation['confidence'] {
  if (!verdict || coverage === 'Low') return 'low';
  if (coverage === 'Medium' || !tuned) return 'medium';
  return 'high';
}

/**
 * Plain-language reading of one area for one business type. It only restates stored fields (the mapped-place signal, the
 * coverage, the population estimate and the road length); it never invents a number and it never says "open here". Where the
 * data cannot support a verdict it says so. Types that are not calibrated are marked as previews.
 */
export function recommend(input: RecommendationInput): AreaRecommendation {
  const kind = recommendationKind(input.type.id);
  const noun = NOUN[kind];
  const preview = !input.type.isTuned;
  const signal = input.signal;
  const evidence: AreaRecommendation['evidence'] = [
    { field: 'population', label: 'Residents (model estimate, WorldPop 2020)', value: Math.round(input.population) },
    { field: 'dataCoverage', label: 'OpenStreetMap coverage here', value: input.coverage },
  ];
  if (signal) {
    evidence.push({ field: 'signal.places', label: `Mapped ${noun} here`, value: signal.places });
    if (signal.expectedPlaces !== null) evidence.push({ field: 'signal.expectedPlaces', label: 'Expected at the citywide rate for this many residents', value: num(signal.expectedPlaces) });
    if (signal.per10k !== null) evidence.push({ field: 'signal.per10k', label: 'Mapped per 10,000 residents here', value: num(signal.per10k) });
    evidence.push({ field: 'signal.cityPer10k', label: 'Citywide rate per 10,000 residents', value: num(signal.cityPer10k) });
  }
  if (input.roadKm !== null) evidence.push({ field: 'roadKm', label: 'Major road in the area (km)', value: num(input.roadKm) });

  const base = { kind, preview, evidence, verify: VERIFY[kind] };
  const previewNote = preview ? ' This business type is a preview: its score weights are not calibrated, but this area reading is a plain count comparison.' : '';

  if (!signal) {
    return { ...base, level: 'no_verdict', confidence: 'low', headline: 'This business type has no place types to compare with, so there is no area reading. Use the site scores and check the list below.' };
  }
  if (signal.level === 'insufficient_coverage' || signal.level === 'insufficient_population' || signal.level === 'no_reference') {
    return { ...base, level: 'no_verdict', confidence: 'low', headline: `No reading for ${noun} here. ${signal.note}` };
  }
  const confidence = confidenceOf(input.coverage, !preview, true);
  if (signal.level === 'under_represented') {
    return {
      ...base,
      level: 'worth_a_look',
      confidence,
      headline: `Worth a look: fewer ${noun} are mapped here than the citywide rate for this many residents. This is a signal to investigate, not proof of unmet demand.${previewNote}`,
    };
  }
  if (signal.level === 'over_represented') {
    return {
      ...base,
      level: 'crowded',
      confidence,
      headline: `Likely crowded: more ${noun} are mapped here than the citywide rate for this many residents, so competition may be higher.${previewNote}`,
    };
  }
  return {
    ...base,
    level: 'in_line',
    confidence,
    headline: `Nothing stands out: the number of mapped ${noun} is close to the citywide rate. Compare specific sites rather than the area.${previewNote}`,
  };
}
