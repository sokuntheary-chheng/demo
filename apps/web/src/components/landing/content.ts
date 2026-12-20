import type { IconName } from '../shell/Icon';

export const SECTION_IDS = {
  home: 'top',
  why: 'why',
  how: 'how-it-works',
  platform: 'platform',
  audience: 'audience',
  data: 'data',
  about: 'about',
  mission: 'mission',
  team: 'team',
  roadmap: 'roadmap',
  faq: 'faq',
} as const;

/** Targets inside a section that the header and footer link to. */
export const ANCHORS = {
  analysis: 'platform-analysis',
  compare: 'platform-compare',
  favorites: 'platform-favorites',
  reports: 'platform-reports',
  advisor: 'platform-advisor',
  methodology: 'data-methodology',
  sources: 'data-sources',
  limitations: 'data-limitations',
} as const;

export type NavTarget = { id: string } | { feedback: true };

export interface NavGroup {
  key: 'platform' | 'data' | 'about' | 'resources';
  /** Page sections that light up this group while they are on screen. */
  sections: readonly string[];
  items: ReadonlyArray<{ key: string; target: NavTarget }>;
}

export const NAV_GROUPS: readonly NavGroup[] = [
  {
    key: 'platform',
    sections: [SECTION_IDS.platform],
    items: [
      { key: 'analysis', target: { id: ANCHORS.analysis } },
      { key: 'compare', target: { id: ANCHORS.compare } },
      { key: 'favorites', target: { id: ANCHORS.favorites } },
      { key: 'reports', target: { id: ANCHORS.reports } },
      { key: 'advisor', target: { id: ANCHORS.advisor } },
    ],
  },
  {
    key: 'data',
    sections: [SECTION_IDS.data],
    items: [
      { key: 'methodology', target: { id: ANCHORS.methodology } },
      { key: 'sources', target: { id: ANCHORS.sources } },
      { key: 'limitations', target: { id: ANCHORS.limitations } },
    ],
  },
  {
    key: 'about',
    sections: [SECTION_IDS.audience, SECTION_IDS.about],
    items: [
      { key: 'audience', target: { id: SECTION_IDS.audience } },
      { key: 'team', target: { id: SECTION_IDS.team } },
      { key: 'mission', target: { id: SECTION_IDS.mission } },
      { key: 'roadmap', target: { id: SECTION_IDS.roadmap } },
    ],
  },
  {
    key: 'resources',
    sections: [SECTION_IDS.faq],
    items: [
      { key: 'faq', target: { id: SECTION_IDS.faq } },
      { key: 'feedback', target: { feedback: true } },
    ],
  },
];

/** Sections the header watches to highlight the current group. */
export const WATCHED_SECTIONS = [
  SECTION_IDS.why,
  SECTION_IDS.how,
  SECTION_IDS.platform,
  SECTION_IDS.audience,
  SECTION_IDS.data,
  SECTION_IDS.about,
  SECTION_IDS.faq,
] as const;

/** Added to every element the header can scroll to, so it stops below the fixed header and takes focus quietly. */
export const anchorClass = 'scroll-mt-24 focus:outline-none';

export const HOW_STEPS = [
  { key: 's1', icon: 'search' },
  { key: 's2', icon: 'pin' },
  { key: 's3', icon: 'chart' },
] as const satisfies ReadonlyArray<{ key: string; icon: IconName }>;

/** Product screenshots live in apps/web/public/images/product/. Until a file exists a labelled placeholder is shown. */
export const PRODUCT_IMAGE_DIR = '/images/product';

/** Every feature listed here is built and working in the app. Ideas that are not built belong in ROADMAP_PREVIEW. */
export const FEATURES = [
  { key: 'analysis', icon: 'chart', image: 'site-analysis.webp', anchor: ANCHORS.analysis },
  { key: 'compare', icon: 'grid', image: 'compare.webp', anchor: ANCHORS.compare },
  { key: 'favorites', icon: 'star', image: 'favorites.webp', anchor: ANCHORS.favorites },
  { key: 'reports', icon: 'doc', image: 'reports.webp', anchor: ANCHORS.reports },
  { key: 'advisor', icon: 'help', image: 'advisor.webp', anchor: ANCHORS.advisor },
] as const satisfies ReadonlyArray<{ key: string; icon: IconName; image: string; anchor: string }>;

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

/** The coffee shop is the first supported type. Restaurant and convenience store are previews (D-57, D-58). */
export const AUDIENCE_TYPES = [
  { key: 'cafe', icon: 'pin', status: 'available' },
  { key: 'mart', icon: 'card', status: 'preview' },
  { key: 'restaurant', icon: 'users', status: 'preview' },
] as const satisfies ReadonlyArray<{ key: string; icon: IconName; status: 'available' | 'preview' }>;

export const USE_CASES = ['u1', 'u2', 'u3', 'u4'] as const;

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

export const FAQ_KEYS = ['q1', 'q2', 'q4', 'q6', 'q7', 'q8', 'q10', 'q11', 'q12'] as const;
