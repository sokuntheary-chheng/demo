import type { Prisma } from '../generated/prisma/client.js';

/**
 * Removes a run and everything made from it: cells, site analyses, reports and their share links, and the saved sites,
 * notes and comparisons that used one of its sites. The usage record stays, so deleting gives no quota back.
 */
export async function eraseRun(tx: Prisma.TransactionClient, runId: string, searchId: string | null): Promise<void> {
  const analyses = await tx.locationAnalysis.findMany({
    where: { OR: [{ analysisRunId: runId }, ...(searchId ? [{ discoverySearchId: searchId }] : [])] },
    select: { id: true },
  });
  const analysisIds = analyses.map((a) => a.id);
  const candidates = searchId ? await tx.candidateLocation.findMany({ where: { discoverySearchId: searchId }, select: { id: true } }) : [];
  const candidateIds = candidates.map((c) => c.id);
  const items = await tx.comparisonItem.findMany({ where: { locationAnalysisId: { in: analysisIds } }, select: { comparisonId: true } });
  const comparisonIds = [...new Set(items.map((i) => i.comparisonId))];
  const onRun = [{ locationAnalysisId: { in: analysisIds } }, { candidateLocationId: { in: candidateIds } }];

  await tx.aiConversation.deleteMany({ where: { OR: [{ locationComparisonId: { in: comparisonIds } }, { candidateLocationId: { in: candidateIds } }] } });
  await tx.locationComparison.deleteMany({ where: { id: { in: comparisonIds } } });
  await tx.savedLocation.deleteMany({ where: { OR: onRun } });
  await tx.researchNote.deleteMany({ where: { OR: onRun } });
  await tx.locationAnalysis.deleteMany({ where: { id: { in: analysisIds } } });
  await tx.candidateLocation.deleteMany({ where: { id: { in: candidateIds } } });
  await tx.analysisRun.delete({ where: { id: runId } });
  if (searchId) await tx.discoverySearch.deleteMany({ where: { id: searchId } });
}
