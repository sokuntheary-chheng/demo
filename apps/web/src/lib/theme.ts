import type { Theme } from '@where2open/contracts';

export const THEME_STORAGE_KEY = 'w2o-theme';

export function resolveTheme(theme: Theme, systemPrefersDark: boolean): 'light' | 'dark' {
  return theme === 'dark' || (theme === 'system' && systemPrefersDark) ? 'dark' : 'light';
}

export const systemPrefersDark = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;

/** Sets the theme on the page and remembers it for the next visit, so the first paint is already right. */
export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = resolveTheme(theme, systemPrefersDark());
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    /* private window or blocked storage: the saved account setting still applies after sign-in */
  }
}

/** Runs before first paint (inline in the head) so a dark page never flashes white. */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');var d=t==='dark'||((t===null||t==='system')&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light'}catch(e){}})();`;
