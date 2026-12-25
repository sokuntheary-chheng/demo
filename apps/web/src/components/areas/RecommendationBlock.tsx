'use client';

import type { AreaRecommendation } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useDisplay } from '../../lib/use-display';
import { Badge } from '../ui';

const TONE = { high: 'teal', medium: 'amber', low: 'danger' } as const;
const LEVEL_TONE = { worth_a_look: 'teal', in_line: 'neutral', crowded: 'amber', no_verdict: 'neutral' } as const;

/** What the area data says for this business type, in words, with the fields it rests on and what only the owner can check. */
export default function RecommendationBlock({ recommendation: r }: { recommendation: AreaRecommendation }) {
  const t = useTranslations('Recommendation');
  const display = useDisplay();
  return (
    <section aria-label={t('title')} className="rounded-lg border border-line px-3 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wide text-ink-soft">{t('title')}</h3>
        <Badge tone={LEVEL_TONE[r.level]}>{t(`level.${r.level}`)}</Badge>
        <Badge tone={TONE[r.confidence]}>{t('confidence', { level: t(`confidenceLevel.${r.confidence}`) })}</Badge>
        {r.preview && <Badge tone="amber">{t('preview')}</Badge>}
      </div>
      <p className="mt-1.5 text-sm">{r.headline}</p>
      <details className="mt-2 text-xs">
        <summary className="cursor-pointer font-medium text-brand">{t('evidence')}</summary>
        <ul className="mt-1 space-y-0.5 text-ink-soft">
          {r.evidence.map((e) => (
            <li key={e.field} className="flex justify-between gap-3">
              <span>{e.label}</span>
              <span className="tabular-nums">{typeof e.value === 'number' ? display.number(e.value) : e.value}</span>
            </li>
          ))}
        </ul>
      </details>
      <h4 className="mt-2 text-xs font-semibold text-ink-soft">{t('verify')}</h4>
      <ul className="mt-0.5 list-disc space-y-0.5 pl-5 text-xs text-muted">
        {r.verify.map((v) => (
          <li key={v}>{v}</li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted">{t('note')}</p>
    </section>
  );
}
