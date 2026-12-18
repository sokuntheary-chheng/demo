export interface BarValue {
  /** Short, visible name of the site, such as "A". */
  tag: string;
  value: number | null;
}

export interface BarGroup {
  label: string;
  values: BarValue[];
}

const FILLS = ['fill-brand', 'fill-teal', 'fill-amber'];

/** Groups of horizontal bars on a 0 to 100 scale, drawn as SVG. Each bar prints its tag and number, so colour is never the only cue. */
export default function GroupedBars({ title, groups, noData }: { title: string; groups: BarGroup[]; noData: string }) {
  return (
    <figure aria-label={title} className="grid gap-4">
      <figcaption className="text-xs font-semibold text-ink-soft">{title}</figcaption>
      {groups.map((g) => (
        <div key={g.label}>
          <p className="mb-1 text-sm font-medium">{g.label}</p>
          <div className="grid gap-1">
            {g.values.map((v, i) => (
              <div key={v.tag} className="grid grid-cols-[1.5rem_1fr_3.5rem] items-center gap-2">
                <span className="text-xs font-bold text-ink-soft">{v.tag}</span>
                <svg aria-hidden width="100%" height="10">
                  <rect width="100%" height="10" rx="5" className="fill-canvas" />
                  {v.value !== null && (
                    <rect
                      width={`${Math.max(1, Math.min(100, v.value))}%`}
                      height="10"
                      rx="5"
                      className={FILLS[i % FILLS.length]}
                    />
                  )}
                </svg>
                <span className="text-right text-sm font-semibold tabular-nums">
                  {v.value === null ? noData : v.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </figure>
  );
}
