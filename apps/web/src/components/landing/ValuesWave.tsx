import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import Icon from '../shell/Icon';
import { floatDelay } from './parts';
import { VALUES } from './content';

const colStart = ['lg:col-start-1', 'lg:col-start-2', 'lg:col-start-3', 'lg:col-start-4', 'lg:col-start-5'] as const;
const pillTone = ['bg-[#1d4ed8]', 'bg-[#0284c7]', 'bg-[#0f9488]', 'bg-[#0284c7]', 'bg-[#1e3a6e]'] as const;
const circleTone = ['bg-[#1d4ed8]', 'bg-[#0b84c6]', 'bg-[#0f9488]', 'bg-[#0b84c6]', 'bg-[#1e3a6e]'] as const;
const dotTone = ['text-[#1d4ed8]', 'text-[#0284c7]', 'text-[#0f9488]', 'text-[#0284c7]', 'text-[#1e3a6e]'] as const;

const shield: ReactNode = (
  <svg width={34} height={34} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3l7 3v5c0 4.6-3 8.3-7 10-4-1.7-7-5.4-7-10V6z" />
    <path d="M8.8 12l2.4 2.4 4-4.6" />
  </svg>
);

const outerWave =
  'M10 100A95 95 0 0 0 200 100A100 100 0 0 1 400 100A100 100 0 0 0 600 100A100 100 0 0 1 800 100A95 95 0 0 0 990 100';

function Wave() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1000 200"
      preserveAspectRatio="none"
      className="pointer-events-none col-span-5 col-start-1 row-start-2 hidden h-full w-full lg:block"
      fill="none"
    >
      <defs>
        <linearGradient id="values-wave" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1000" y2="0">
          <stop offset="0" stopColor="#1d4ed8" />
          <stop offset="0.25" stopColor="#0284c7" />
          <stop offset="0.5" stopColor="#0f9488" />
          <stop offset="0.75" stopColor="#0284c7" />
          <stop offset="1" stopColor="#1e3a6e" />
        </linearGradient>
      </defs>
      <path d={outerWave} stroke="url(#values-wave)" strokeWidth="5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      {[100, 300, 500, 700, 900].map((cx, i) => (
        <path
          key={cx}
          d={i % 2 === 0 ? `M${cx - 62} 108A62 62 0 0 0 ${cx + 62} 108` : `M${cx - 62} 92A62 62 0 0 1 ${cx + 62} 92`}
          stroke="url(#values-wave)"
          strokeWidth="2.5"
          strokeLinecap="round"
          opacity="0.75"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}

export default function ValuesWave() {
  const t = useTranslations('Landing.about');
  return (
    <ul className="mt-10 grid gap-8 lg:grid-cols-5 lg:grid-rows-[auto_14rem_auto] lg:gap-x-4 lg:gap-y-0">
      <Wave />
      {VALUES.map((v, i) => {
        const up = i % 2 === 0;
        const connector = (
          <span aria-hidden="true" className={`hidden h-10 flex-col items-center lg:flex ${dotTone[i]}`}>
            {up ? (
              <>
                <span className="mt-1 h-full border-l-2 border-dotted border-current" />
                <span className="h-2 w-2 rounded-full bg-current" />
              </>
            ) : (
              <>
                <span className="h-2 w-2 rounded-full bg-current" />
                <span className="h-full border-l-2 border-dotted border-current" />
              </>
            )}
          </span>
        );
        const text = (
          <div
            className={`flex min-w-0 flex-1 flex-col lg:flex-none lg:items-center lg:text-center ${
              up ? 'max-lg:order-2 lg:row-start-1 lg:justify-end' : 'max-lg:order-2 lg:row-start-3 lg:justify-start'
            }`}
          >
            {!up && connector}
            <h4 className={`w-fit rounded-lg px-3 py-2 text-sm font-bold lg:text-[0.95rem] text-white shadow-sm ${pillTone[i]} ${up ? '' : 'lg:mt-3'}`}>
              {t(`values.${v.key}.title`)}
            </h4>
            <p className="mt-3 max-w-[15rem] text-sm leading-relaxed text-ink-soft">{t(`values.${v.key}.body`)}</p>
            {up && <div className="mt-3 hidden justify-center lg:flex">{connector}</div>}
          </div>
        );
        return (
          <li
            key={v.key}
            data-float
            style={floatDelay(i, 5)}
            className={`flex items-center gap-5 lg:row-span-3 lg:row-start-1 ${colStart[i]} lg:grid lg:grid-rows-subgrid lg:justify-items-center lg:gap-0`}
          >
            {up && text}
            <span
              className={`grid h-24 w-24 shrink-0 place-items-center rounded-full text-white shadow-lg shadow-brand/25 max-lg:order-1 lg:row-start-2 lg:h-28 lg:w-28 lg:self-center ${circleTone[i]}`}
            >
              {v.key === 'responsible' ? shield : <Icon name={v.icon} size={32} strokeWidth={1.7} />}
            </span>
            {!up && text}
          </li>
        );
      })}
    </ul>
  );
}
