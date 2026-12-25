import type { IconName } from './Icon';

export interface NavItem {
  href: string;
  key: string;
  icon: IconName;
  group: 'main' | 'account';
  admin?: boolean;
  isNew?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { href: '/dashboard', key: 'dashboard', icon: 'grid', group: 'main' },
  { href: '/analyze', key: 'analyze', icon: 'chart', group: 'main' },
  { href: '/areas', key: 'areas', icon: 'pin', group: 'main', isNew: true },
  { href: '/favorites', key: 'favorites', icon: 'star', group: 'main' },
  { href: '/reports', key: 'reports', icon: 'doc', group: 'main' },
  { href: '/notifications', key: 'notifications', icon: 'bell', group: 'main' },
  { href: '/references', key: 'references', icon: 'book', group: 'main' },
  { href: '/trash', key: 'trash', icon: 'trash', group: 'main' },
  { href: '/subscription', key: 'subscription', icon: 'card', group: 'account' },
  { href: '/settings', key: 'settings', icon: 'gear', group: 'account' },
  { href: '/help', key: 'help', icon: 'help', group: 'account' },
  { href: '/admin', key: 'admin', icon: 'users', group: 'account', admin: true },
];
