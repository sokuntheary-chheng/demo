import Image from 'next/image';
import { useTranslations } from 'next-intl';
import type { TeamMember } from './team';

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

/** The member's photo at a fixed 4:5 ratio, or a designed placeholder while the file is missing. */
export default function TeamPortrait({
  member,
  available,
  sizes,
  priority = false,
}: {
  member: TeamMember;
  available: boolean;
  sizes: string;
  priority?: boolean;
}) {
  const t = useTranslations('Landing.team');
  if (available) {
    return (
      <Image
        src={member.photo}
        alt={t('photoAlt', { name: member.name })}
        width={800}
        height={1000}
        sizes={sizes}
        priority={priority}
        className="aspect-[4/5] h-full w-full object-cover"
      />
    );
  }
  return (
    <div
      role="img"
      aria-label={`${t('photoAlt', { name: member.name })} (${t('photoPending')})`}
      className="grid aspect-[4/5] h-full w-full place-items-center bg-gradient-to-br from-brand-soft via-surface to-brand-soft"
    >
      <div className="grid justify-items-center gap-1 text-center">
        <span className="grid h-16 w-16 place-items-center rounded-full bg-brand text-xl font-extrabold text-white">
          {initials(member.name)}
        </span>
        <span className="text-xs font-medium text-muted">{t('photoPending')}</span>
      </div>
    </div>
  );
}
