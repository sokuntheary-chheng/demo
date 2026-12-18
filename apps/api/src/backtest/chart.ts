export interface ChartKhan {
  khan: string;
  cafes: number;
  share: number;
}

export interface ChartData {
  date: string;
  cellM: number;
  radiusM: number;
  topPercent: number;
  primary: { label: string; share: number; cafes: number; cells: number; baselineLow: number; baselineHigh: number };
  inhabited: { label: string; share: number; cafes: number; cells: number; baselineLow: number; baselineHigh: number };
  /** Share of cafés in the top cells when ranking by population alone: the bar the full score has to beat. */
  populationAlone: number;
  strict: { top: number; score: number; populationAlone: number };
  /** The best single factor on its own, so the chart can say when the mix adds nothing. */
  bestSingle: { name: string; share: number };
  khanCount: number;
  /** Dense-core test: only cells with above-median population, ranked within that set. */
  core: { cells: number; cafes: number; full: number; population: number; facilities: number; baselineLow: number; baselineHigh: number };
  khans: ChartKhan[];
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const pct = (v: number) => `${Math.round(v * 100)}%`;

/** One 16:9 slide image: the headline bars against the random band, the per-khan bars, the method and the limits. */
export function backtestSvg(d: ChartData): string {
  const W = 1600;
  const H = 930;
  const ink = '#172554';
  const brand = '#2563EB';
  const teal = '#0D9488';
  const muted = '#5B6B82';
  const line = '#E2E8F0';
  const amber = '#B45309';

  const left = { x: 70, y: 190, w: 640, h: 360 };
  const barW = 120;
  const plot = (v: number) => left.y + left.h - v * left.h;
  const bars = [
    { label: 'Random\nchoice', v: 0.3, color: '#94A3B8', lo: d.primary.baselineLow, hi: d.primary.baselineHigh },
    { label: 'Population\nalone', v: d.populationAlone, color: '#64748B' },
    { label: `Our score\n(all areas)`, v: d.primary.share, color: brand },
    { label: `Our score\n(inhabited areas)`, v: d.inhabited.share, color: teal },
  ];

  const parts: string[] = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="DM Sans, Segoe UI, Arial, sans-serif">`);
  parts.push(`<rect width="${W}" height="${H}" fill="#FFFFFF"/>`);
  parts.push(`<text x="70" y="80" font-size="40" font-weight="800" fill="${ink}">Do existing cafés sit where our score is high?</text>`);
  parts.push(`<text x="70" y="120" font-size="22" fill="${muted}">Back-test, ${esc(d.date)}: ${d.cellM} m grid over Phnom Penh, ${d.radiusM / 1000} km catchment, competition left out, share of OSM cafés in the top ${d.topPercent}% of cells</text>`);

  // headline bars
  parts.push(`<text x="${left.x}" y="${left.y - 24}" font-size="24" font-weight="700" fill="${ink}">Share of existing cafés in the top ${d.topPercent}% of cells</text>`);
  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    parts.push(`<line x1="${left.x}" y1="${plot(t)}" x2="${left.x + left.w}" y2="${plot(t)}" stroke="${line}"/>`);
    parts.push(`<text x="${left.x - 10}" y="${plot(t) + 6}" font-size="16" text-anchor="end" fill="${muted}">${pct(t)}</text>`);
  }
  bars.forEach((b, i) => {
    const x = left.x + 20 + i * 160;
    parts.push(`<rect x="${x}" y="${plot(b.v)}" width="${barW}" height="${left.y + left.h - plot(b.v)}" rx="6" fill="${b.color}"/>`);
    parts.push(`<text x="${x + barW / 2}" y="${plot(b.hi ?? b.v) - 12}" font-size="30" font-weight="800" text-anchor="middle" fill="${ink}">${pct(b.v)}</text>`);
    if (b.lo !== undefined && b.hi !== undefined) {
      const cx = x + barW / 2;
      parts.push(`<line x1="${cx}" y1="${plot(b.hi)}" x2="${cx}" y2="${plot(b.lo)}" stroke="${ink}" stroke-width="3"/>`);
      parts.push(`<line x1="${cx - 14}" y1="${plot(b.hi)}" x2="${cx + 14}" y2="${plot(b.hi)}" stroke="${ink}" stroke-width="3"/>`);
      parts.push(`<line x1="${cx - 14}" y1="${plot(b.lo)}" x2="${cx + 14}" y2="${plot(b.lo)}" stroke="${ink}" stroke-width="3"/>`);
    }
    b.label.split('\n').forEach((l, k) => parts.push(`<text x="${x + barW / 2}" y="${left.y + left.h + 30 + k * 22}" font-size="18" text-anchor="middle" fill="${ink}">${esc(l)}</text>`));
  });
  parts.push(`<text x="${left.x}" y="${left.y + left.h + 92}" font-size="16" fill="${muted}">Whisker: 95% of random draws fall in ${pct(d.primary.baselineLow)} to ${pct(d.primary.baselineHigh)}.</text>`);
  parts.push(`<text x="${left.x}" y="${left.y + left.h + 114}" font-size="16" fill="${muted}">${d.primary.cafes.toLocaleString('en-US')} cafés in ${d.primary.cells.toLocaleString('en-US')} cells (all areas); ${d.inhabited.cafes.toLocaleString('en-US')} cafés in ${d.inhabited.cells.toLocaleString('en-US')} cells (inhabited areas).</text>`);

  parts.push(`<text x="${left.x}" y="${left.y + left.h + 140}" font-size="17" font-weight="700" fill="${amber}">Stricter test, top ${Math.round(d.strict.top * 100)}% of cells: our score ${pct(d.strict.score)}, population alone ${pct(d.strict.populationAlone)}, random ${Math.round(d.strict.top * 100)}%.</text>`);

  parts.push(`<text x="${left.x}" y="${left.y + left.h + 164}" font-size="17" font-weight="700" fill="${amber}">Dense core only (${d.core.cells.toLocaleString('en-US')} cells with above-median population, ${d.core.cafes} cafés): full score ${pct(d.core.full)}, population alone ${pct(d.core.population)}, facilities alone ${pct(d.core.facilities)}; random ${d.topPercent}% (${pct(d.core.baselineLow)} to ${pct(d.core.baselineHigh)}).</text>`);

  // per-khan bars
  const kx = 800;
  const ky = 190;
  const rows = d.khans.slice(0, 10);
  parts.push(`<text x="${kx}" y="${ky - 24}" font-size="24" font-weight="700" fill="${ink}">By khan: share of its cafés in the top ${d.topPercent}% of cells</text>`);
  const rowH = 36;
  const trackX = kx + 230;
  const trackW = 420;
  rows.forEach((r, i) => {
    const y = ky + i * rowH;
    parts.push(`<text x="${kx}" y="${y + 18}" font-size="18" fill="${ink}">${esc(r.khan)}</text>`);
    parts.push(`<rect x="${trackX}" y="${y}" width="${trackW}" height="22" rx="4" fill="${line}"/>`);
    parts.push(`<rect x="${trackX}" y="${y}" width="${Math.max(2, r.share * trackW)}" height="22" rx="4" fill="${r.share >= 0.3 ? brand : amber}"/>`);
    parts.push(`<text x="${trackX + trackW + 12}" y="${y + 18}" font-size="17" fill="${ink}">${pct(r.share)} <tspan fill="${muted}">(${r.cafes} cafés)</tspan></text>`);
  });
  parts.push(`<text x="${kx}" y="${ky + rows.length * rowH + 44}" font-size="14" fill="${muted}">Shows the ${rows.length} khans with the most cafés (all ${d.khanCount} are in the report). Peripheral khans have a lower share.</text>`);
  parts.push(`<line x1="${trackX + 0.3 * trackW}" y1="${ky - 6}" x2="${trackX + 0.3 * trackW}" y2="${ky + rows.length * rowH}" stroke="${ink}" stroke-dasharray="5 4"/>`);
  parts.push(`<text x="${trackX + 0.3 * trackW}" y="${ky + rows.length * rowH + 18}" font-size="14" text-anchor="middle" fill="${muted}">30% = random</text>`);

  // method and limits
  parts.push(`<line x1="70" y1="720" x2="${W - 70}" y2="720" stroke="${line}"/>`);
  parts.push(`<text x="70" y="755" font-size="19" font-weight="700" fill="${ink}">Method</text>`);
  parts.push(`<text x="70" y="782" font-size="17" fill="${muted}">Score every ${d.cellM} m cell with the coffee-shop preset using population, target customers, accessibility and facilities (cafés removed).</text>`);
  parts.push(`<text x="70" y="806" font-size="17" fill="${muted}">Competition is left out because it counts cafés, which would make the test circular. Then ask where today's OSM cafés are.</text>`);
  parts.push(`<text x="70" y="842" font-size="19" font-weight="700" fill="${amber}">Limits</text>`);
  parts.push(`<text x="70" y="869" font-size="17" fill="${muted}">Cafés existing is not cafés succeeding. Score inputs and cafés both come from OpenStreetMap, whose coverage is uneven.</text>`);
  parts.push(`<text x="70" y="893" font-size="17" fill="${muted}">The best single factor (${esc(d.bestSingle.name)}) alone captures ${pct(d.bestSingle.share)}, so this test does not show that the five-factor mix adds value.</text>`);
  parts.push('</svg>');
  return parts.join('\n');
}
