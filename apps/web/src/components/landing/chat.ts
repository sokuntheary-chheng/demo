/** Keys match Chat.q and Chat.a in messages/*.json. The chatbot is scripted: it only shows these fixed answers. */
export const CHAT_QUESTIONS = {
  what: true,
  who: true,
  how: true,
  factors: true,
  score: true,
  data: true,
  accuracy: true,
  guarantee: true,
  cities: true,
  compare: true,
  favorites: true,
  reports: true,
  advisor: true,
  free: true,
  start: true,
  language: true,
  contact: true,
} as const;

export type ChatKey = keyof typeof CHAT_QUESTIONS;

/** One visitor turn: a ready-made question, or free text that gets the fixed demo reply. */
export type ChatTurn = { kind: 'faq'; key: ChatKey } | { kind: 'text'; text: string };

export const CHAT_MAX_LENGTH = 500;

export type ChatInputCheck = { ok: true; text: string } | { ok: false; error: 'empty' | 'tooLong' };

/** Trims the typed message and refuses empty or over-long input. */
export function checkChatInput(raw: string): ChatInputCheck {
  const text = raw.trim();
  if (text.length === 0) return { ok: false, error: 'empty' };
  if (text.length > CHAT_MAX_LENGTH) return { ok: false, error: 'tooLong' };
  return { ok: true, text };
}

/** Shown first, before the visitor has asked anything. */
export const CHAT_START: readonly ChatKey[] = ['what', 'who', 'how', 'data', 'free', 'start'];

/** Suggested next questions after each answer. */
export const CHAT_FOLLOW_UPS: Record<ChatKey, readonly ChatKey[]> = {
  what: ['who', 'how', 'free'],
  who: ['cities', 'start', 'free'],
  how: ['factors', 'score', 'start'],
  factors: ['score', 'data', 'compare'],
  score: ['guarantee', 'accuracy', 'advisor'],
  data: ['accuracy', 'factors', 'guarantee'],
  accuracy: ['guarantee', 'data', 'score'],
  guarantee: ['score', 'compare', 'start'],
  cities: ['start', 'language', 'free'],
  compare: ['favorites', 'reports', 'free'],
  favorites: ['reports', 'compare', 'free'],
  reports: ['advisor', 'free', 'compare'],
  advisor: ['score', 'accuracy', 'start'],
  free: ['start', 'compare', 'contact'],
  start: ['how', 'free', 'language'],
  language: ['start', 'cities', 'contact'],
  contact: ['start', 'free', 'what'],
};

export type ChatAction =
  | { type: 'register' }
  | { type: 'link'; href: '/pricing' | '/help'; label: 'pricing' | 'help' };

/** An answer can end with one link. */
export const CHAT_ACTIONS: Partial<Record<ChatKey, ChatAction>> = {
  start: { type: 'register' },
  free: { type: 'link', href: '/pricing', label: 'pricing' },
  compare: { type: 'link', href: '/pricing', label: 'pricing' },
  favorites: { type: 'link', href: '/pricing', label: 'pricing' },
  reports: { type: 'link', href: '/pricing', label: 'pricing' },
  contact: { type: 'link', href: '/help', label: 'help' },
};
