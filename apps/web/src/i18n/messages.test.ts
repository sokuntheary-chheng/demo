import { describe, expect, it } from 'vitest';
import en from '../../messages/en.json';
import km from '../../messages/km.json';
import { mergeMessages } from './messages';

type Tree = { [key: string]: string | Tree };

function leaves(tree: Tree, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === 'string' ? [`${prefix}${key}`] : leaves(value, `${prefix}${key}.`),
  );
}

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

function lookup(tree: Tree, path: string): string {
  return path.split('.').reduce<string | Tree>((node, key) => (node as Tree)[key], tree) as string;
}

describe('message files', () => {
  const english = leaves(en as Tree);

  it('only translate keys that exist in English', () => {
    const unknown = leaves(km as Tree).filter((key) => !english.includes(key));
    expect(unknown).toEqual([]);
  });

  it('keep the same placeholders as the English text', () => {
    for (const key of leaves(km as Tree)) {
      expect({ key, p: placeholders(lookup(km as Tree, key)) }).toEqual({
        key,
        p: placeholders(lookup(en as Tree, key)),
      });
    }
  });

  it('fall back to English for keys a translation does not have yet', () => {
    const merged = mergeMessages(en as Tree, km as Tree);
    expect(leaves(merged).sort()).toEqual([...english].sort());
    expect(lookup(merged, 'Header.attribution')).toBe(lookup(en as Tree, 'Header.attribution'));
    expect(lookup(merged, 'Header.dataButton')).toBe(lookup(km as Tree, 'Header.dataButton'));
  });
});
