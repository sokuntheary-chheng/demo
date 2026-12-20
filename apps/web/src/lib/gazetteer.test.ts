import { describe, expect, it } from 'vitest';
import { KHANS, SANGKATS, khanByCode, normalizeName, searchGazetteer } from './gazetteer';

describe('gazetteer data', () => {
  it('lists 14 khans and 105 sangkats, each sangkat inside a known khan', () => {
    expect(KHANS).toHaveLength(14);
    expect(SANGKATS).toHaveLength(105);
    for (const s of SANGKATS) expect(khanByCode(s.khan)).toBeDefined();
  });

  it('has the official number of sangkats in each khan', () => {
    const expected: Record<string, number> = {
      chamkar_mon: 5,
      daun_penh: 11,
      prampir_makara: 8,
      toul_kork: 10,
      dangkao: 12,
      mean_chey: 7,
      russey_keo: 7,
      sen_sok: 6,
      pou_senchey: 7,
      chroy_changvar: 5,
      prek_pnov: 5,
      chbar_ampov: 8,
      boeng_keng_kang: 7,
      kamboul: 7,
    };
    for (const [code, n] of Object.entries(expected)) expect(SANGKATS.filter((s) => s.khan === code)).toHaveLength(n);
  });
});

describe('searchGazetteer', () => {
  it('finds a khan by its Khmer name, with or without the khan prefix', () => {
    expect(searchGazetteer('ទួលគោក')[0]).toMatchObject({ kind: 'khan', khan: { code: 'toul_kork' } });
    expect(searchGazetteer('ខណ្ឌទួលគោក')[0]).toMatchObject({ kind: 'khan', khan: { code: 'toul_kork' } });
  });

  it('finds a khan by an English spelling or an alias, ignoring case and spaces', () => {
    expect(searchGazetteer('tuol kouk')[0]).toMatchObject({ kind: 'khan', khan: { code: 'toul_kork' } });
    expect(searchGazetteer('DOUN PENH')[0]).toMatchObject({ kind: 'khan', khan: { code: 'daun_penh' } });
    expect(searchGazetteer('7 makara')[0]).toMatchObject({ kind: 'khan', khan: { code: 'prampir_makara' } });
  });

  it('finds a sangkat and reports the khan it belongs to', () => {
    const hit = searchGazetteer('បឹងកក់')[0];
    expect(hit).toMatchObject({ kind: 'sangkat', khan: { code: 'toul_kork' } });
    expect(searchGazetteer('olympic')[0]).toMatchObject({ kind: 'sangkat', khan: { code: 'boeng_keng_kang' } });
  });

  it('lists exact matches before names that only start with or contain the text', () => {
    const hits = searchGazetteer('kamboul');
    expect(hits[0]).toMatchObject({ kind: 'khan', khan: { code: 'kamboul' } });
    expect(hits.some((h) => h.kind === 'sangkat')).toBe(true);
  });

  it('ignores invisible Khmer joiners and returns nothing for unknown text', () => {
    expect(normalizeName('ទួល\u200Bគោក')).toBe(normalizeName('ទួលគោក'));
    expect(searchGazetteer('zzzzqqq')).toEqual([]);
    expect(searchGazetteer('   ')).toEqual([]);
  });
});
