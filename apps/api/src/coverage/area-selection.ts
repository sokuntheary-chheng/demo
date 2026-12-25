import type { AreaSelection } from '@where2open/contracts';
import { ApiError } from '../common/api-error.js';
import type { PrismaService } from '../prisma/prisma.service.js';

type Db = Pick<PrismaService, 'geographicArea' | 'sangkat'>;

/**
 * Checks that every chosen district exists and every chosen sangkat lies in a chosen district, and returns the district
 * names in alphabetical order.
 */
export async function checkSelection(db: Db, selection: AreaSelection): Promise<string[]> {
  const { districtIds, sangkatPcodes } = selection;
  if (!districtIds.length) return [];
  const districts = await db.geographicArea.findMany({
    where: { id: { in: districtIds }, areaType: 'district' },
    select: { name: true, code: true },
    orderBy: { name: 'asc' },
  });
  if (districts.length !== districtIds.length) throw new ApiError(404, 'area_not_found', 'This district was not found.');
  if (sangkatPcodes.length) {
    const codes = districts.flatMap((d) => (d.code ? [d.code] : []));
    const found = await db.sangkat.count({ where: { pcode: { in: sangkatPcodes }, khanCode: { in: codes } } });
    if (found !== sangkatPcodes.length) {
      throw new ApiError(422, 'sangkat_outside_selection', 'A chosen sangkat is not in the chosen districts.');
    }
  }
  return districts.map((d) => d.name);
}
