import type { IconName } from '../shell/Icon';

export const SECTION_IDS = {
  home: 'top',
  how: 'how-it-works',
  why: 'why',
  platform: 'platform',
  data: 'data',
  audience: 'audience',
  team: 'team',
  mission: 'mission',
  roadmap: 'roadmap',
  faq: 'faq',
  contact: 'contact',
} as const;

export const NAV_SECTIONS = ['home', 'platform', 'data', 'team', 'faq'] as const;

export const HOW_STEPS = [
  { key: 's1', icon: 'search' },
  { key: 's2', icon: 'pin' },
  { key: 's3', icon: 'chart' },
] as const satisfies ReadonlyArray<{ key: string; icon: IconName }>;

export const WHY_CARDS = [
  { key: 'informed', icon: 'check' },
  { key: 'surroundings', icon: 'pin' },
  { key: 'consistent', icon: 'grid' },
  { key: 'evidence', icon: 'doc' },
  { key: 'time', icon: 'calendar' },
  { key: 'local', icon: 'users' },
] as const satisfies ReadonlyArray<{ key: string; icon: IconName }>;

/** Product screenshots live in apps/web/public/images/product/. Until a file exists a labelled placeholder is shown. */
export const PRODUCT_IMAGE_DIR = '/images/product';

export const FEATURES = [
  { key: 'analysis', icon: 'chart', image: 'site-analysis.webp', href: '/register' },
  { key: 'compare', icon: 'grid', image: 'compare.webp', href: '/register' },
  { key: 'favorites', icon: 'star', image: 'favorites.webp', href: '/pricing' },
  { key: 'reports', icon: 'doc', image: 'reports.webp', href: '/pricing' },
  { key: 'advisor', icon: 'help', image: 'advisor.webp', href: '/register' },
] as const satisfies ReadonlyArray<{ key: string; icon: IconName; image: string; href: '/register' | '/pricing' }>;

export const HERO_IMAGE = 'hero-site-analysis.webp';

/** Mirrors DEFAULT_WEIGHTS in packages/scoring/src/weights.ts. Keep the two in step; the total must stay 100. */
export const FACTORS = [
  { key: 'population', weight: 25 },
  { key: 'target', weight: 25 },
  { key: 'competition', weight: 20 },
  { key: 'accessibility', weight: 15 },
  { key: 'facilities', weight: 15 },
] as const;

export const DATA_SOURCES = [
  { key: 'osm', href: 'https://www.openstreetmap.org/copyright' },
  { key: 'worldpop', href: 'https://www.worldpop.org' },
] as const;

export const AUDIENCES = [
  { key: 'owners', icon: 'pin' },
  { key: 'startups', icon: 'plus' },
  { key: 'retail', icon: 'card' },
  { key: 'consultants', icon: 'users' },
] as const satisfies ReadonlyArray<{ key: string; icon: IconName }>;

/** Draft wording for review by the team. The text itself lives in messages/*.json under Landing.about. */
export const VALUES = [
  { key: 'transparency', icon: 'doc' },
  { key: 'accessibility', icon: 'users' },
  { key: 'responsible', icon: 'check' },
  { key: 'practical', icon: 'pin' },
  { key: 'improvement', icon: 'chart' },
] as const satisfies ReadonlyArray<{ key: string; icon: IconName }>;

/** Same entries and kinds as components/pages/Roadmap.tsx. "concept" and "planned" are the only statuses it uses. */
export const ROADMAP_PREVIEW = [
  { key: 'lender', kind: 'concept' },
  { key: 'khmer', kind: 'concept' },
  { key: 'gaps', kind: 'concept' },
  { key: 'corrections', kind: 'concept' },
  { key: 'cities', kind: 'planned' },
  { key: 'payments', kind: 'planned' },
  { key: 'khmerPdf', kind: 'planned' },
] as const;

export const FAQ_KEYS = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8', 'q9', 'q10', 'q11', 'q12'] as const;
