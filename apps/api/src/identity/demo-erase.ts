import type { Prisma } from '../generated/prisma/client.js';

export const DEMO_NAME = 'Demo visitor';

/**
 * Erases everything a demo visitor entered or generated, children before parents (the foreign keys are mostly RESTRICT).
 * Plans, subscriptions, open data and the account row itself stay; the account goes back to its clean state.
 */
export async function eraseDemoData(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  const id = userId;
  await tx.$executeRaw`DELETE FROM ai_conversations WHERE user_id = ${id}::uuid`;
  await tx.$executeRaw`DELETE FROM location_comparisons WHERE user_id = ${id}::uuid`;
  await tx.$executeRaw`DELETE FROM research_notes WHERE user_id = ${id}::uuid`;
  await tx.$executeRaw`DELETE FROM saved_locations WHERE project_id IN (SELECT id FROM research_projects WHERE user_id = ${id}::uuid)`;
  await tx.$executeRaw`DELETE FROM analysis_runs WHERE user_id = ${id}::uuid`;
  await tx.$executeRaw`DELETE FROM location_analyses WHERE discovery_search_id IN (SELECT id FROM discovery_searches WHERE user_id = ${id}::uuid)`;
  await tx.$executeRaw`DELETE FROM candidate_locations WHERE discovery_search_id IN (SELECT id FROM discovery_searches WHERE user_id = ${id}::uuid)`;
  await tx.$executeRaw`DELETE FROM discovery_searches WHERE user_id = ${id}::uuid`;
  await tx.$executeRaw`DELETE FROM research_projects WHERE user_id = ${id}::uuid`;
  await tx.$executeRaw`DELETE FROM business_profiles WHERE user_id = ${id}::uuid`;
  await tx.$executeRaw`DELETE FROM scoring_configs WHERE owner_id = ${id}::uuid`;
  await tx.$executeRaw`DELETE FROM notifications WHERE user_id = ${id}::uuid`;
  await tx.$executeRaw`DELETE FROM usage_records WHERE user_id = ${id}::uuid`;
  await tx.$executeRaw`DELETE FROM support_messages WHERE user_id = ${id}::uuid`;
  await tx.$executeRaw`DELETE FROM waitlist_requests WHERE user_id = ${id}::uuid`;
  await tx.$executeRaw`DELETE FROM upgrade_requests WHERE user_id = ${id}::uuid`;
  await tx.$executeRaw`DELETE FROM security_events WHERE user_id = ${id}::uuid`;
  await tx.$executeRaw`DELETE FROM email_tokens WHERE user_id = ${id}::uuid`;
  await tx.$executeRaw`DELETE FROM user_preferences WHERE user_id = ${id}::uuid`;
  await tx.$executeRaw`DELETE FROM sessions WHERE user_id = ${id}::uuid`;
  await tx.$executeRaw`UPDATE users SET full_name = ${DEMO_NAME}, failed_logins = 0, locked_until = NULL WHERE id = ${id}::uuid`;
}
