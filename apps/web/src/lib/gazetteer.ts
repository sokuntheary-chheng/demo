/**
 * The 14 khans (districts) and 105 sangkats of Phnom Penh with their Khmer and English names, from the NCDD gazetteer.
 * Only the names are here. Sangkat boundaries are not loaded, so a sangkat result zooms to its khan.
 * Khans are keyed by the `code` of the khan areas in the database.
 */

export interface GazetteerKhan {
  code: string;
  km: string;
  en: string;
  aliases: string[];
}

export interface GazetteerSangkat {
  km: string;
  en: string;
  khan: string;
}

export const KHANS: GazetteerKhan[] = [
  { code: 'chamkar_mon', km: 'ចំការមន', en: 'Chamkar Mon', aliases: [] },
  { code: 'daun_penh', km: 'ដូនពេញ', en: 'Daun Penh', aliases: ['Doun Penh'] },
  { code: 'prampir_makara', km: '៧មករា', en: 'Prampir Makara', aliases: ['Prampir Meakkakra', '7 Makara'] },
  { code: 'toul_kork', km: 'ទួលគោក', en: 'Toul Kork', aliases: ['Tuol Kouk', 'Tuol Kork'] },
  { code: 'dangkao', km: 'ដង្កោ', en: 'Dangkao', aliases: ['Dangkor'] },
  { code: 'mean_chey', km: 'មានជ័យ', en: 'Mean Chey', aliases: ['Meanchey'] },
  { code: 'russey_keo', km: 'ឫស្សីកែវ', en: 'Russey Keo', aliases: ['Russei Keo'] },
  { code: 'sen_sok', km: 'សែនសុខ', en: 'Sen Sok', aliases: ['Sensok'] },
  { code: 'pou_senchey', km: 'ពោធិ៍សែនជ័យ', en: 'Pou Senchey', aliases: ['Posenchey', 'Po Senchey'] },
  { code: 'chroy_changvar', km: 'ជ្រោយចង្វារ', en: 'Chroy Changvar', aliases: ['Chrouy Changvar'] },
  { code: 'prek_pnov', km: 'ព្រែកព្នៅ', en: 'Prek Pnov', aliases: ['Preaek Phnov'] },
  { code: 'chbar_ampov', km: 'ច្បារអំពៅ', en: 'Chbar Ampov', aliases: ['Chbar Ampouv'] },
  { code: 'boeng_keng_kang', km: 'បឹងកេងកង', en: 'Boeng Keng Kang', aliases: ['BKK'] },
  { code: 'kamboul', km: 'កំបូល', en: 'Kamboul', aliases: ['Kambol'] },
];

const S = (khan: string, rows: Array<[string, string]>): GazetteerSangkat[] =>
  rows.map(([km, en]) => ({ km, en, khan }));

export const SANGKATS: GazetteerSangkat[] = [
  ...S('chamkar_mon', [
    ['ទន្លេបាសាក់', 'Tonle Basak'],
    ['ទួលទំពូងទី១', 'Tuol Tumpung Ti Muoy'],
    ['ទួលទំពូងទី២', 'Tuol Tumpung Ti Pir'],
    ['បឹងត្របែក', 'Boeng Trabaek'],
    ['ផ្សារដើមថ្កូវ', 'Phsar Daeum Thkov'],
  ]),
  ...S('daun_penh', [
    ['ផ្សារថ្មីទី១', 'Phsar Thmei Ti Muoy'],
    ['ផ្សារថ្មីទី២', 'Phsar Thmei Ti Pir'],
    ['ផ្សារថ្មីទី៣', 'Phsar Thmei Ti Bei'],
    ['បឹងរាំង', 'Boeng Reang'],
    ['ផ្សារកណ្តាលទី១', 'Phsar Kandal Ti Muoy'],
    ['ផ្សារកណ្តាលទី២', 'Phsar Kandal Ti Pir'],
    ['ចតុមុខ', 'Chakto Mukh'],
    ['ជ័យជំនះ', 'Chey Chummeah'],
    ['ផ្សារចាស់', 'Phsar Chas'],
    ['ស្រះចក', 'Srah Chak'],
    ['វត្តភ្នំ', 'Voat Phnum'],
  ]),
  ...S('prampir_makara', [
    ['អូរឫស្សីទី១', 'Ou Ruessei Ti Muoy'],
    ['អូរឫស្សីទី២', 'Ou Ruessei Ti Pir'],
    ['អូរឫស្សីទី៣', 'Ou Ruessei Ti Bei'],
    ['អូរឫស្សីទី៤', 'Ou Ruessei Ti Buon'],
    ['មនោរម្យ', 'Monourom'],
    ['មិត្តភាព', 'Mittapheap'],
    ['វាលវង់', 'Veal Vong'],
    ['បឹងព្រលឹត', 'Boeng Proluet'],
  ]),
  ...S('toul_kork', [
    ['ផ្សារដេប៉ូទី១', 'Phsar Depou Ti Muoy'],
    ['ផ្សារដេប៉ូទី២', 'Phsar Depou Ti Pir'],
    ['ផ្សារដេប៉ូទី៣', 'Phsar Depou Ti Bei'],
    ['ទឹកល្អក់ទី១', "Tuek L'ak Ti Muoy"],
    ['ទឹកល្អក់ទី២', "Tuek L'ak Ti Pir"],
    ['ទឹកល្អក់ទី៣', "Tuek L'ak Ti Bei"],
    ['បឹងកក់ទី១', 'Boeng Kak Ti Muoy'],
    ['បឹងកក់ទី២', 'Boeng Kak Ti Pir'],
    ['ផ្សារដើមគរ', 'Phsar Daeum Kor'],
    ['បឹងសាឡាង', 'Boeng Salang'],
  ]),
  ...S('dangkao', [
    ['ដង្កោ', 'Dangkao'],
    ['ពងទឹក', 'Pong Tuek'],
    ['ព្រៃវែង', 'Prey Veaeng'],
    ['ព្រៃស', 'Prey Sa'],
    ['ក្រាំងពង្រ', 'Krang Pongro'],
    ['សាក់សំពៅ', 'Sak Sampov'],
    ['ជើងឯក', 'Cheung Aek'],
    ['គងនយ', 'Kong Noy'],
    ['ព្រែកកំពឹស', 'Preaek Kampues'],
    ['រលួស', 'Roluos'],
    ['ស្ពានថ្ម', 'Spean Thma'],
    ['ទៀន', 'Tien'],
  ]),
  ...S('mean_chey', [
    ['ចាក់អង្រែលើ', 'Chak Angrae Leu'],
    ['ចាក់អង្រែក្រោម', 'Chak Angrae Kraom'],
    ['ស្ទឹងមានជ័យទី១', 'Stueng Mean Chey Ti Muoy'],
    ['ស្ទឹងមានជ័យទី២', 'Stueng Mean Chey Ti Pir'],
    ['ស្ទឹងមានជ័យទី៣', 'Stueng Mean Chey Ti Bei'],
    ['បឹងទំពុនទី១', 'Boeng Tumpun Ti Muoy'],
    ['បឹងទំពុនទី២', 'Boeng Tumpun Ti Pir'],
  ]),
  ...S('russey_keo', [
    ['ស្វាយប៉ាក', 'Svay Pak'],
    ['គីឡូម៉ែត្រលេខ៦', 'Kiloumaet Lekh Prammuoy'],
    ['ឫស្សីកែវ', 'Ruessei Kaev'],
    ['ច្រាំងចំរេះទី១', 'Chrang Chamreh Ti Muoy'],
    ['ច្រាំងចំរេះទី២', 'Chrang Chamreh Ti Pir'],
    ['ទួលសង្កែទី១', 'Tuol Sangkae Ti Muoy'],
    ['ទួលសង្កែទី២', 'Tuol Sangkae Ti Pir'],
  ]),
  ...S('sen_sok', [
    ['ភ្នំពេញថ្មី', 'Phnom Penh Thmei'],
    ['ទឹកថ្លា', 'Tuek Thla'],
    ['ឃ្មួញ', 'Khmuonh'],
    ['ក្រាំងធ្នង់', 'Krang Thnong'],
    ['អូរបែកក្អម', "Ou Baek K'am"],
    ['គោកឃ្លាង', 'Kouk Khleang'],
  ]),
  ...S('pou_senchey', [
    ['ត្រពាំងក្រសាំង', 'Trapeang Krasang'],
    ['សំរោងក្រោម', 'Samraong Kraom'],
    ['ចោមចៅទី១', 'Chaom Chau Ti Muoy'],
    ['ចោមចៅទី២', 'Chaom Chau Ti Pir'],
    ['ចោមចៅទី៣', 'Chaom Chau Ti Bei'],
    ['កាកាបទី១', 'Kakab Ti Muoy'],
    ['កាកាបទី២', 'Kakab Ti Pir'],
  ]),
  ...S('chroy_changvar', [
    ['ជ្រោយចង្វារ', 'Chrouy Changvar'],
    ['ព្រែកលៀប', 'Preaek Lieb'],
    ['ព្រែកតាសេក', 'Preaek Ta Sek'],
    ['កោះដាច់', 'Kaoh Dach'],
    ['បាក់ខែង', 'Bak Kaeng'],
  ]),
  ...S('prek_pnov', [
    ['ព្រែកព្នៅ', 'Prek Pnov'],
    ['ពញាពន់', 'Ponhea Pon'],
    ['ពន្សាំង', 'Ponsang'],
    ['គោករកា', 'Kouk Roka'],
    ['សំរោង', 'Samraong'],
  ]),
  ...S('chbar_ampov', [
    ['ច្បារអំពៅទី១', 'Chbar Ampov Ti Muoy'],
    ['ច្បារអំពៅទី២', 'Chbar Ampov Ti Pir'],
    ['និរោធ', 'Nirouth'],
    ['ព្រែកប្រា', 'Preaek Pra'],
    ['វាលស្បូវ', 'Veal Sbov'],
    ['ព្រែកឯង', 'Preaek Aeng'],
    ['ក្បាលកោះ', 'Kbal Kaoh'],
    ['ព្រែកថ្មី', 'Preaek Thmei'],
  ]),
  ...S('boeng_keng_kang', [
    ['បឹងកេងកងទី១', 'Boeng Keng Kang Ti Muoy'],
    ['បឹងកេងកងទី២', 'Boeng Keng Kang Ti Pir'],
    ['បឹងកេងកងទី៣', 'Boeng Keng Kang Ti Bei'],
    ['អូឡាំពិក', 'Olympic'],
    ['ទំនប់ទឹក', 'Tumnob Tuek'],
    ['ទួលស្វាយព្រៃទី១', 'Tuol Svay Prey Ti Muoy'],
    ['ទួលស្វាយព្រៃទី២', 'Tuol Svay Prey Ti Pir'],
  ]),
  ...S('kamboul', [
    ['កំបូល', 'Kamboul'],
    ['កន្ទោក', 'Kantaok'],
    ['ឪឡោក', 'Ovlaok'],
    ['ស្នោរ', 'Snaor'],
    ['ភ្លើងឆេះរទេះ', 'Phleung Chheh Roteh'],
    ['បឹងធំ', 'Boeng Thum'],
    ['ប្រទះឡាង', 'Prateah Lang'],
  ]),
];

export type GazetteerHit =
  | { kind: 'khan'; khan: GazetteerKhan }
  | { kind: 'sangkat'; sangkat: GazetteerSangkat; khan: GazetteerKhan };

const KHAN_BY_CODE = new Map(KHANS.map((k) => [k.code, k]));

export function khanByCode(code: string): GazetteerKhan | undefined {
  return KHAN_BY_CODE.get(code);
}

const INVISIBLE = /[\u200B-\u200D\uFEFF]/g;

/** Lower case, no invisible Khmer joiners, no leading "ខណ្ឌ" or "សង្កាត់", and no spaces or punctuation. */
export function normalizeName(text: string): string {
  return text
    .normalize('NFC')
    .replace(INVISIBLE, '')
    .toLowerCase()
    .replace(/^(ខណ្ឌ|សង្កាត់)\s*/u, '')
    .replace(/[\s'’`.\-_,]+/g, '');
}

function rankMatch(needle: string, names: string[]): number {
  let best = -1;
  for (const name of names) {
    const n = normalizeName(name);
    if (n === needle) return 0;
    if (n.startsWith(needle)) best = best === -1 ? 1 : Math.min(best, 1);
    else if (n.includes(needle)) best = best === -1 ? 2 : Math.min(best, 2);
  }
  return best;
}

/** Khans and sangkats whose Khmer or English name matches the text. Exact matches come first, then names that start with it. */
export function searchGazetteer(text: string, limit = 6): GazetteerHit[] {
  const needle = normalizeName(text);
  if (needle.length < 1) return [];
  const found: Array<{ rank: number; order: number; hit: GazetteerHit }> = [];
  KHANS.forEach((khan, i) => {
    const rank = rankMatch(needle, [khan.km, khan.en, ...khan.aliases]);
    if (rank >= 0) found.push({ rank, order: i, hit: { kind: 'khan', khan } });
  });
  SANGKATS.forEach((sangkat, i) => {
    const khan = KHAN_BY_CODE.get(sangkat.khan);
    const rank = rankMatch(needle, [sangkat.km, sangkat.en]);
    if (rank >= 0 && khan) found.push({ rank: rank + 0.5, order: 100 + i, hit: { kind: 'sangkat', sangkat, khan } });
  });
  return found
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .slice(0, limit)
    .map((f) => f.hit);
}
