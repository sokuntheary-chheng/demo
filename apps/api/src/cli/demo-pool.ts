import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { provisionDemoPool, removeDemoPool } from '../identity/demo-pool-provision.js';

/**
 * Creates the shared demo accounts of the public pilot in the database named by DATABASE_URL (D-56). Safe to repeat:
 * existing accounts are left as they are. No password is asked or printed; the accounts are entered by the server.
 *   DATABASE_URL=... node dist/cli/demo-pool.js --yes [--count 15] [--domain demo.where2open.example]
 * With --remove it deletes the pool accounts at that domain and all their data (for test pools and starting over).
 */
function option(name: string, fallback: string): string {
  const index = process.argv.indexOf(`--${name}`);
  return index > -1 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('Set DATABASE_URL to the database that should get the demo pool.');
    process.exit(2);
  }
  const count = Number(option('count', '15'));
  const domain = option('domain', 'demo.where2open.example');
  const parsedUrl = new URL(url);
  console.log(`Target database: ${parsedUrl.hostname}${parsedUrl.pathname} (credentials not shown)`);
  if (!process.argv.includes('--yes')) {
    console.log(`Would create up to ${count} demo accounts at ${domain}. Add --yes to do it.`);
    return;
  }
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  try {
    if (process.argv.includes('--remove')) {
      console.log(`Removed ${await removeDemoPool(prisma, domain)} demo account(s) at ${domain}.`);
      return;
    }
    const { created, existing } = await provisionDemoPool(prisma, { count, domain });
    console.log(`Demo pool ready: ${created} created, ${existing} already there.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Failed.');
  process.exit(1);
});
