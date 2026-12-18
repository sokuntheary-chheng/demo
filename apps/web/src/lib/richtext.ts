export type Inline = { text: string; bold: boolean };
export type Block = { kind: 'p' | 'li'; inlines: Inline[] };

function inlines(line: string): Inline[] {
  return line
    .split(/(\*\*[^*]+\*\*)/g)
    .filter(Boolean)
    .map((part) => (part.startsWith('**') && part.endsWith('**') ? { text: part.slice(2, -2), bold: true } : { text: part, bold: false }));
}

/** Parses the analyst's tiny markdown subset (bold and bullet lines) into plain data, so no HTML is ever injected. */
export function parseRichText(text: string): Block[] {
  return text
    .split('\n')
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0)
    .map((l) => (/^\s*[•\-*]\s+/.test(l) ? { kind: 'li' as const, inlines: inlines(l.replace(/^\s*[•\-*]\s+/, '')) } : { kind: 'p' as const, inlines: inlines(l) }));
}
