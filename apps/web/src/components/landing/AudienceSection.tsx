import { useTranslations } from 'next-intl';
import { Badge } from '../ui';
import Icon from '../shell/Icon';
import { anchorClass, AUDIENCE_TYPES, SECTION_IDS, USE_CASES } from './content';
import { containerClass, floatDelay, sectionClass, SectionHeader } from './parts';

export default function AudienceSection() {
  const t = useTranslations('Landing.audience');
  return (
    <section id={SECTION_IDS.audience} aria-labelledby="audience-title" className={`${sectionClass} ${anchorClass}`}>
      <div className={containerClass}>
        <SectionHeader id="audience-title" eyebrow={t('eyebrow')} title={t('title')} body={t('body')} />
        <ul className="mt-12 grid gap-5 md:grid-cols-3">
          {AUDIENCE_TYPES.map((a, i) => (
            <li key={a.key} data-float style={floatDelay(i)} className="w2o-lift flex flex-col rounded-xl border border-line bg-surface p-5">
              <div className="flex items-center justify-between gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-lg bg-brand-soft text-brand-dark dark:text-brand">
                  <Icon name={a.icon} size={22} />
                </span>
                <Badge tone={a.status === 'available' ? 'teal' : 'amber'}>{t(`status.${a.status}`)}</Badge>
              </div>
              <h3 className="mt-4 text-lg font-bold text-ink">{t(`types.${a.key}.title`)}</h3>
              <p className="mt-1 text-muted">{t(`types.${a.key}.body`)}</p>
              <p className="mt-3 text-sm text-ink-soft">{t(`types.${a.key}.note`)}</p>
            </li>
          ))}
        </ul>
        <div data-float className="mt-8 rounded-xl border border-line bg-canvas p-5 sm:p-6">
          <h3 className="text-base font-bold text-ink">{t('useCasesTitle')}</h3>
          <ul className="mt-3 grid gap-x-8 gap-y-2 sm:grid-cols-2">
            {USE_CASES.map((u) => (
              <li key={u} className="flex gap-2 text-ink-soft">
                <span className="mt-0.5 shrink-0 text-teal">
                  <Icon name="check" size={18} strokeWidth={2.4} />
                </span>
                {t(`useCases.${u}`)}
              </li>
            ))}
          </ul>
        </div>
        <p className="mt-4 text-center text-sm text-muted">{t('previewNote')}</p>
      </div>
    </section>
  );
}
