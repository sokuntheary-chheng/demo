import type { ReportData, ReportSite } from '@where2open/contracts';
import PDFDocument from 'pdfkit';

const MARGIN = 48;
const PAGE_W = 595.28;
const CONTENT_W = PAGE_W - MARGIN * 2;
const INK = '#172554';
const MUTED = '#5b6b82';
const LINE = '#e2e8f0';
const BRAND = '#2563eb';
const TEAL = '#0d9488';
const AMBER = '#92610f';

const FACTOR_LABEL: Record<string, string> = {
  population: 'Population',
  target: 'Target customers',
  competition: 'Competition',
  accessibility: 'Accessibility',
  facilities: 'Commercial facilities',
};

/**
 * The standard PDF fonts cover Latin letters only. Anything else (for example a Khmer shop name from OpenStreetMap)
 * would print as garbage, so it is replaced by ? and the report says so. The CSV keeps every character.
 */
export function latin(text: string | null | undefined): string {
  return (text ?? '').replace(/[^ -~\u00A0-ÿ–—‘’“”•…]/g, '?');
}

const date = (iso: string) => iso.slice(0, 10);

interface Col {
  title: string;
  width: number;
}

class Writer {
  constructor(readonly doc: PDFKit.PDFDocument) {}

  get bottom(): number {
    return this.doc.page.height - this.doc.page.margins.bottom - 24;
  }

  ensure(height: number): void {
    if (this.doc.y + height > this.bottom) this.doc.addPage();
  }

  h1(text: string): void {
    this.doc.font('Helvetica-Bold').fontSize(20).fillColor(INK).text(latin(text), MARGIN, this.doc.y, { width: CONTENT_W });
    this.doc.moveDown(0.4);
  }

  h2(text: string): void {
    this.ensure(40);
    this.doc.moveDown(0.6);
    this.doc.font('Helvetica-Bold').fontSize(13).fillColor(INK).text(latin(text), MARGIN, this.doc.y, { width: CONTENT_W });
    this.doc.moveDown(0.3);
  }

  p(text: string, options: { color?: string; size?: number; bold?: boolean } = {}): void {
    const size = options.size ?? 10;
    this.ensure(this.doc.heightOfString(latin(text), { width: CONTENT_W }) + 4);
    this.doc
      .font(options.bold ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(size)
      .fillColor(options.color ?? INK)
      .text(latin(text), MARGIN, this.doc.y, { width: CONTENT_W });
    this.doc.moveDown(0.3);
  }

  bullets(items: string[]): void {
    for (const item of items) {
      const h = this.doc.font('Helvetica').fontSize(10).heightOfString(latin(item), { width: CONTENT_W - 14 });
      this.ensure(h + 4);
      const y = this.doc.y;
      this.doc.fillColor(INK).text('•', MARGIN, y, { width: 10, lineBreak: false });
      this.doc.text(latin(item), MARGIN + 14, y, { width: CONTENT_W - 14 });
      this.doc.moveDown(0.2);
    }
  }

  table(cols: Col[], rows: string[][], options: { size?: number } = {}): void {
    const size = options.size ?? 9;
    const rowHeight = (cells: string[], bold: boolean) =>
      Math.max(
        ...cells.map((c, i) => this.doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(size).heightOfString(latin(c), { width: cols[i].width - 8 })),
      ) + 8;
    const draw = (cells: string[], bold: boolean, shade: boolean) => {
      const h = rowHeight(cells, bold);
      this.ensure(h + 2);
      const y = this.doc.y;
      if (shade) this.doc.rect(MARGIN, y, CONTENT_W, h).fill('#f1f5f9');
      let x = MARGIN;
      cells.forEach((c, i) => {
        this.doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(size).fillColor(INK).text(latin(c), x + 4, y + 4, { width: cols[i].width - 8 });
        x += cols[i].width;
      });
      this.doc.moveTo(MARGIN, y + h).lineTo(MARGIN + CONTENT_W, y + h).lineWidth(0.5).strokeColor(LINE).stroke();
      this.doc.x = MARGIN;
      this.doc.y = y + h;
    };
    draw(cols.map((c) => c.title), true, true);
    for (const row of rows) draw(row, false, false);
    this.doc.moveDown(0.4);
  }

  bar(score: number | null, width = 150): void {
    const y = this.doc.y;
    this.doc.rect(MARGIN, y, width, 7).fill('#e2e8f0');
    if (score !== null) this.doc.rect(MARGIN, y, (width * Math.max(1, Math.min(100, score))) / 100, 7).fill(score >= 65 ? TEAL : score >= 45 ? BRAND : AMBER);
    this.doc.y = y + 10;
  }
}

function siteTitle(site: ReportSite): string {
  const where = site.khan ?? 'Phnom Penh';
  return site.rank === 0 ? `Your location (${where})` : `Site #${site.rank}: ${where}`;
}

function describe(report: ReportData): string[] {
  const lines = [
    `Business: ${report.business.name}`,
    `Business type: ${report.business.type}`,
    ...(report.business.description ? [`About the business (written by you, not from open data): ${latin(report.business.description)}`] : []),
    `Area searched: ${report.run.district ? `${report.run.district}, ${report.run.city}` : `All of ${report.run.city}`}`,
    `Catchment radius: ${report.run.radiusM ?? '-'} m`,
    `Type of analysis: ${report.run.kind === 'evaluate' ? 'Evaluation of an existing location, with better places nearby' : 'Search for the best places'}`,
    `Analysis finished: ${report.run.completedAt ? date(report.run.completedAt) : '-'}`,
  ];
  return lines;
}

function cover(w: Writer, report: ReportData): void {
  const { doc } = w;
  doc.font('Helvetica-Bold').fontSize(10).fillColor(BRAND).text('WHERE2OPEN', MARGIN, MARGIN);
  doc.moveDown(0.6);
  w.h1(report.title);
  w.p(`Version ${report.version} • generated ${date(report.generatedAt)}`, { color: MUTED });
  doc.moveDown(0.5);
  w.h2('About this analysis');
  w.bullets(describe(report));

  const cells = report.run.cells;
  w.h2('How the sites were found');
  if (cells) {
    w.p(
      `A grid of 250 m squares was laid over the area: ${cells.total.toLocaleString('en-US')} squares. ` +
        `${cells.water.toLocaleString('en-US')} were dropped because their centre is on water and ${cells.noRoad.toLocaleString('en-US')} because no major road is mapped within 300 m, ` +
        `which left ${cells.kept.toLocaleString('en-US')} usable sites. ${cells.scored.toLocaleString('en-US')} had enough data to be scored.`,
    );
  }
  if (report.run.weights) {
    w.p(`Every site was scored with these weights: ${Object.entries(report.run.weights).map(([k, v]) => `${FACTOR_LABEL[k] ?? k} ${v}%`).join(', ')}.`);
  }
  if (report.run.coverage) w.p(`Data coverage for the area was rated ${report.run.coverage}.`);

  w.h2('Key results');
  if (report.yourLocation && report.existing) {
    const e = report.existing;
    w.p(
      `Your location scores ${e.score ?? 'no score'} out of 100 (${report.yourLocation.confidence} data confidence). ` +
        `${e.betterAlternatives} of the best sites nearby score higher${e.bestAlternativeScore !== null ? `; the best scores ${e.bestAlternativeScore}` : ''}.`,
      { bold: true },
    );
    if (e.competitorsPer10k !== null) w.p(`There are ${e.competitorsPer10k} similar places for every 10,000 residents within the radius.`);
  }
  const top = report.sites.slice(0, 3);
  if (top.length) {
    w.p(report.yourLocation ? 'Best places found nearby:' : 'The best places found:', { bold: true });
    w.bullets(top.map((s) => `#${s.rank} ${s.khan ?? 'Phnom Penh'}: ${s.score ?? '-'} out of 100 (${s.confidence} confidence)`));
  }
  w.p('The score measures how well a place suits this kind of business using open data. It is not a forecast of sales or profit.', { color: MUTED, size: 9 });
}

function overview(w: Writer, report: ReportData): void {
  const all = report.yourLocation ? [report.yourLocation, ...report.sites] : report.sites;
  w.doc.addPage();
  w.h1('The best sites at a glance');
  w.table(
    [
      { title: 'Rank', width: 40 },
      { title: 'District', width: 100 },
      { title: 'Location (lat, lng)', width: 105 },
      { title: 'Score', width: 40 },
      { title: 'Confidence', width: 60 },
      { title: 'Strong / weak', width: CONTENT_W - 345 },
    ],
    all.map((s) => [
      s.rank === 0 ? 'You' : `#${s.rank}`,
      s.khan ?? 'Phnom Penh',
      `${s.lat.toFixed(4)}, ${s.lng.toFixed(4)}`,
      s.score === null ? '-' : String(s.score),
      s.confidence,
      [s.strengths.length ? `Strong: ${s.strengths.map((k) => FACTOR_LABEL[k] ?? k).join(', ')}` : '', s.weaknesses.length ? `Weak: ${s.weaknesses.map((k) => FACTOR_LABEL[k] ?? k).join(', ')}` : ''].filter(Boolean).join('. ') || 'Balanced',
    ]),
  );
}

function sitePage(w: Writer, site: ReportSite): void {
  const { doc } = w;
  doc.addPage();
  w.h1(siteTitle(site));
  w.p(`Location ${site.lat.toFixed(5)}, ${site.lng.toFixed(5)}`, { color: MUTED });
  doc.font('Helvetica-Bold').fontSize(30).fillColor(INK).text(site.score === null ? 'No score' : `${site.score} / 100`, MARGIN, doc.y, { width: CONTENT_W });
  w.p(`Data confidence: ${site.confidence}. ${site.confidenceReason}`, { color: MUTED, size: 9 });

  w.h2('Score breakdown');
  for (const f of site.factors) {
    w.ensure(44);
    doc.font('Helvetica-Bold').fontSize(10).fillColor(INK).text(`${FACTOR_LABEL[f.key] ?? f.key}`, MARGIN, doc.y, { continued: true });
    doc.font('Helvetica').fillColor(MUTED).text(`  weight ${f.weight}%${f.status === 'missing' ? ' (left out, others re-weighted)' : ''}`, { continued: true });
    doc.font('Helvetica-Bold').fillColor(INK).text(f.score === null ? '   no data' : `   ${f.score}/100`);
    w.bar(f.score);
    doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(latin(f.evidence), MARGIN, doc.y, { width: CONTENT_W });
    doc.moveDown(0.4);
  }

  const near = site.catchments.find((c) => c.radiusM === 500);
  const wide = site.catchments.find((c) => c.radiusM === 1000);
  if (near && wide) {
    w.h2('Around this site');
    const v = (x: number | null) => (x === null ? 'no data' : x.toLocaleString('en-US'));
    w.table(
      [
        { title: 'Measure', width: CONTENT_W - 200 },
        { title: 'Within 500 m', width: 100 },
        { title: 'Within 1 km', width: 100 },
      ],
      [
        ['Residents', v(near.residents), v(wide.residents)],
        ['Similar places', v(near.competitors), v(wide.competitors)],
        ['Similar places per 10,000 residents', v(near.competitorsPer10k), v(wide.competitorsPer10k)],
        ['Places that bring customers', v(near.magnets), v(wide.magnets)],
        ['Commercial places', v(near.facilities), v(wide.facilities)],
        ['Bus stops', v(near.busStops), v(wide.busStops)],
        ['Major road (km)', v(near.roadKm), v(wide.roadKm)],
      ],
    );
  }

  if (site.area) {
    const a = site.area;
    const v = (x: number | null) => (x === null ? 'no data' : x.toLocaleString('en-US'));
    w.h2(`The area: ${a.name}${a.khan ? `, ${a.khan} khan` : ''}`);
    w.p(`Context only: the area never changes the score. Coverage of mapped places in this area: ${a.coverage}.`, { color: MUTED, size: 9 });
    w.table(
      [
        { title: 'Measure', width: CONTENT_W - 120 },
        { title: 'Value', width: 120 },
      ],
      [
        ['Residents (model estimate, WorldPop 2020)', v(a.population)],
        ['Mapped places in the area', v(a.places)],
        ['Mapped places per 10,000 residents', v(a.placesPer10k)],
        ['Major road (km)', v(a.roadKm)],
      ],
    );
    w.bullets([...(a.signal ? [a.signal] : []), ...a.notes, a.khanNote]);
  }

  if (site.competitors.length) {
    w.h2('Nearest similar places');
    w.bullets(site.competitors.map((c) => `${c.name ?? 'Unnamed place'}: ${c.distanceM} m`));
  }
  if (site.warnings.length) {
    w.h2('Read before you rely on this');
    w.bullets(site.warnings.map((x) => x.message));
  }
}

function sources(w: Writer, report: ReportData): void {
  w.doc.addPage();
  w.h1('Data sources, dates and limitations');
  w.table(
    [
      { title: 'Dataset', width: 95 },
      { title: 'Source', width: 105 },
      { title: 'Licence', width: 70 },
      { title: 'Retrieved', width: 62 },
      { title: 'Notes', width: CONTENT_W - 332 },
    ],
    [...report.sources, ...(report.areaSources ?? [])]
      .filter((s, i, all) => all.findIndex((o) => o.dataset === s.dataset) === i)
      .map((s) => [s.dataset, s.source, s.licence ?? '-', s.retrievedAt, s.limitations ?? '']),
    { size: 8 },
  );
  if (report.areaAttribution) w.p(report.areaAttribution, { color: MUTED, size: 9 });
  w.h2('Limitations');
  w.bullets(report.limitations);
  w.p('Place names in other scripts, such as Khmer, are shown as ? in this PDF. The CSV keeps them.', { color: MUTED, size: 9 });
  w.p('Map data © OpenStreetMap contributors (ODbL 1.0). Population: WorldPop (CC BY 4.0).', { color: MUTED, size: 9 });
}

/** Renders the stored report as an A4 PDF: summary, sites at a glance, one page per site, sources and limitations. */
export function renderReportPdf(report: ReportData, options: { compress?: boolean } = {}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: MARGIN,
      bufferPages: true,
      compress: options.compress ?? true,
      info: {
        Title: latin(report.title),
        Author: 'Where2Open',
        Subject: `Location suitability report, version ${report.version}`,
        CreationDate: new Date(report.generatedAt),
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const w = new Writer(doc);
    cover(w, report);
    overview(w, report);
    for (const site of report.yourLocation ? [report.yourLocation, ...report.sites] : report.sites) sitePage(w, site);
    sources(w, report);

    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const bottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      doc.font('Helvetica').fontSize(8).fillColor(MUTED);
      doc.text(latin(`Where2Open • ${report.title}`), MARGIN, doc.page.height - 34, { width: CONTENT_W - 70, lineBreak: false });
      doc.text(`Page ${i + 1} of ${range.count}`, PAGE_W - MARGIN - 70, doc.page.height - 34, { width: 70, align: 'right', lineBreak: false });
      doc.page.margins.bottom = bottom;
    }
    doc.end();
  });
}

