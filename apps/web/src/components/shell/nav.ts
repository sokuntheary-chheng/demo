export type NavIcon = 'home' | 'pin' | 'star' | 'doc' | 'bell' | 'card' | 'gear' | 'help' | 'shield' | 'flag';

export interface NavItem {
  href: string;
  key: string;
  icon: NavIcon;
  admin?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { href: '/dashboard', key: 'dashboard', icon: 'home' },
  { href: '/analyze', key: 'analyze', icon: 'pin' },
  { href: '/favorites', key: 'favorites', icon: 'star' },
  { href: '/reports', key: 'reports', icon: 'doc' },
  { href: '/notifications', key: 'notifications', icon: 'bell' },
  { href: '/subscription', key: 'subscription', icon: 'card' },
  { href: '/settings', key: 'settings', icon: 'gear' },
  { href: '/help', key: 'help', icon: 'help' },
  { href: '/roadmap', key: 'roadmap', icon: 'flag' },
  { href: '/admin', key: 'admin', icon: 'shield', admin: true },
];
