export const DATA_CLASSES = [
  { name: 'Open data', tone: 'teal' as const, text: 'From public sources (OpenStreetMap, WorldPop). Stored with source, licence, retrieval date and version.' },
  { name: 'Calculated', tone: 'brand' as const, text: 'Scores and comparisons the engine computes from open data. Stored with the model version, weights and dataset versions.' },
  { name: 'Yours', tone: 'amber' as const, text: 'Anything you type, such as notes or corrections. It never overwrites open data. Guest mode saves nothing per user yet.' },
];

export const KNOWN_LIMITS: string[] = [
  'The score measures location suitability from open data. It is not a forecast of sales, profit or success.',
  'Where2Open has no rent, price, sales or foot-traffic data, so it cannot judge budgets or returns.',
  'OpenStreetMap coverage in Cambodia is uneven: central khans are better mapped than peripheral ones. A mapped place is not proof it is open, and a missing place is not proof nothing is there. Competitor counts may be too low.',
  'Population is a WorldPop 2020 model estimate of residents on a grid of about 220 m cells, not a live count and not foot traffic. Empty cells mean under 0.5 people or no data, not a measured zero.',
  'Preset weights (25/25/20/15/15) are heuristics, not an empirically validated business model. The back-test is our first evidence.',
  'A factor with no usable data is left out and the remaining weights are re-normalized. It is never counted as zero, and the result says which factors were left out.',
  'An empty area is weak evidence of demand, not proof of an opening, so no competitors scores low on purpose.',
  'Scores are scaled against the inhabited parts of Phnom Penh, so "high" means high for this city.',
  'The assistant only explains stored analyses. It is rule-based by default and never computes or invents scores.',
];
