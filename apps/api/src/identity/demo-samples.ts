import { AreaType, type Prisma } from '../generated/prisma/client.js';

/** Two small khans, so both analyses are ready within seconds of the visitor arriving. */
export const DEMO_SAMPLES = [
  { name: 'Sample: coffee shop in Boeng Keng Kang', type: 'specialty-cafe', district: 'Boeng Keng Kang' },
  { name: 'Sample: restaurant in Toul Kork', type: 'restaurant', district: 'Toul Kork' },
] as const;

/**
 * Queues the ready-made analyses of a demo account. They are ordinary runs: the worker scores them from the same open
 * data as any other, so no figure in them is written by hand. They use none of the monthly quota. A sample whose
 * business type or district is not loaded in this database is skipped.
 */
export async function seedDemoSamples(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  // Samples are a convenience: a busy queue keeps its room for real visitors' runs.
  if ((await tx.analysisRun.count({ where: { status: 'queued' } })) >= 10) return;
  for (const sample of DEMO_SAMPLES) {
    const category = await tx.businessCategory.findFirst({ where: { slug: sample.type, isActive: true }, select: { id: true } });
    const district = await tx.geographicArea.findFirst({
      where: { name: sample.district, areaType: AreaType.district },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });
    if (!category || !district) continue;
    const business = await tx.businessProfile.create({
      data: { userId, categoryId: category.id, name: sample.name },
      select: { id: true },
    });
    await tx.analysisRun.create({
      data: {
        userId,
        businessProfileId: business.id,
        name: sample.name,
        status: 'queued',
        step: 6,
        inputs: { area: { districtIds: [district.id] } },
      },
    });
  }
}
