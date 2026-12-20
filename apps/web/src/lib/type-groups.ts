import type { BusinessType } from './types';

const GROUP_ORDER = ['food', 'retail', 'personal_care', 'professional', 'health', 'hospitality'];
const OTHER = 'other';

export interface TypeGroup {
  group: string;
  items: BusinessType[];
}

/** Business types under their parent category in a fixed order, calibrated types before previews, so a longer list stays easy to scan. */
export function groupTypes(types: BusinessType[]): TypeGroup[] {
  const byGroup = new Map<string, BusinessType[]>();
  for (const type of types) {
    const group = type.parentCategory ?? OTHER;
    byGroup.set(group, [...(byGroup.get(group) ?? []), type]);
  }
  const rank = (group: string) => {
    const index = GROUP_ORDER.indexOf(group);
    return index === -1 ? GROUP_ORDER.length : index;
  };
  return [...byGroup.entries()]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .map(([group, items]) => ({
      group,
      items: [...items].sort((a, b) => Number(b.isTuned) - Number(a.isTuned) || a.name.localeCompare(b.name)),
    }));
}
