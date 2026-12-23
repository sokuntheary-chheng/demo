import { useTranslations } from 'next-intl';
import { Badge } from '../ui';
import Icon from '../shell/Icon';
import { anchorClass, AUDIENCE_TYPES, SECTION_IDS, USE_CASES } from './content';
import { containerClass, floatDelay, iconChip, sectionClass, SectionHeader } from './parts';

export default function AudienceSection() {
  const t = useTranslations('Landing.audience');
  return (
    <section id={SECTION_IDS.audience} aria-labelledby="audience-title" className={`${sectionClass} ${anchorClass} bg-surface`}>
      <div className={containerClass}>
        <SectionHeader id="audience-title" eyebrow={t('eyebrow')} title={t('title')} body={t('body')} />
        <ul className="mt-14 grid gap-6 md:grid-cols-3">
          {AUDIENCE_TYPES.map((a, i) => (
            <li key={a.key} data-float style={floatDelay(i)} className="w2o-card flex flex-col p-6">
              <div className="flex items-center justify-between gap-3">
                <span className={`${iconChip} h-12 w-12`}>
                  <Icon name={a.icon} size={22} />
                </span>
                <Badge tone={a.status === 'available' ? 'teal' : 'amber'}>{t(`status.${a.status}`)}</Badge>
              </div>
              <h3 className="mt-5 text-xl font-bold text-ink">{t(`types.${a.key}.title`)}</h3>
              <p className="mt-2 text-muted">{t(`types.${a.key}.body`)}</p>
              <p className="mt-4 border-t border-line pt-4 text-sm text-ink-soft">{t(`types.${a.key}.note`)}</p>
            </li>
          ))}
        </ul>
        <div data-float className="mt-8 rounded-[1.25rem] border border-line bg-brand-soft/50 p-6 sm:p-8">
          <h3 className="text-lg font-bold text-ink">{t('useCasesTitle')}</h3>
          <ul className="mt-4 grid gap-x-10 gap-y-3 sm:grid-cols-2">
            {USE_CASES.map((u) => (
              <li key={u} className="flex gap-3 text-ink-soft">
                <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-teal text-white">
                  <Icon name="check" size={14} strokeWidth={2.6} />
                </span>
                {t(`useCases.${u}`)}
              </li>
            ))}
          </ul>
        </div>
        <p className="mt-5 text-center text-sm text-muted">{t('previewNote')}</p>
      </div>
    </section>
  );
}
