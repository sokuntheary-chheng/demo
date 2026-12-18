export type ScoreBand = 'high' | 'mid' | 'low' | 'none';

const BAND_FILL: Record<ScoreBand, string> = {
  high: 'fill-teal',
  mid: 'fill-brand',
  low: 'fill-amber',
  none: 'fill-line',
};

interface Props {
  /** 0-100, or null when the factor has no usable data (nothing is drawn, never a zero bar). */
  value: number | null;
  band: ScoreBand;
  label: string;
  valueText: string;
  className?: string;
}

/** Horizontal bar on a 0-100 scale, drawn as SVG. Exposed to assistive tech as a meter. */
export default function ScoreBar({ value, band, label, valueText, className }: Props) {
  const width = value === null ? 0 : Math.max(0, Math.min(100, value));
  return (
    <svg
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value ?? undefined}
      aria-valuetext={valueText}
      width="100%"
      height="10"
      className={className}
    >
      <rect width="100%" height="10" rx="5" className="fill-canvas" />
      {value !== null && <rect width={`${width}%`} height="10" rx="5" className={BAND_FILL[band]} />}
    </svg>
  );
}
