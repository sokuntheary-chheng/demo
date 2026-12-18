interface Row {
  label: string;
  value: number | null;
  text: string;
}

interface Props {
  title: string;
  rows: Row[];
  tone?: 'brand' | 'danger' | 'teal';
}

const FILL = { brand: 'fill-brand', danger: 'fill-danger', teal: 'fill-teal' };

/** A few horizontal bars drawn as SVG. The numbers are always printed next to the bars, so nothing depends on colour. */
export default function PairBars({ title, rows, tone = 'brand' }: Props) {
  const max = Math.max(1, ...rows.map((r) => r.value ?? 0));
  return (
    <figure aria-label={title} className="grid gap-2">
      <figcaption className="text-xs font-semibold text-ink-soft">{title}</figcaption>
      {rows.map((r) => (
        <div key={r.label} className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-2">
          <span className="text-xs text-muted">{r.label}</span>
          <svg aria-hidden width="100%" height="12">
            <rect width="100%" height="12" rx="6" className="fill-canvas" />
            {r.value !== null && (
              <rect width={`${Math.max(2, (r.value / max) * 100)}%`} height="12" rx="6" className={FILL[tone]} />
            )}
          </svg>
          <span className="w-20 text-right text-sm font-semibold tabular-nums">{r.text}</span>
        </div>
      ))}
    </figure>
  );
}
