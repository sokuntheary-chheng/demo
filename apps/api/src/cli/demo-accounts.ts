import { emailSchema, passwordSchema, type UserRole } from '@where2open/contracts';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { ensureDemoAccount, type DemoAccountSpec } from '../identity/demo-accounts.js';

/**
 * Pre-creates confirmed demo accounts (free user, plan subscriber, admin) in the database named by DATABASE_URL.
 * Passwords are typed at a hidden prompt: never taken from arguments, files or the environment, and never printed.
 *   DATABASE_URL=... node dist/cli/demo-accounts.js [--reset-password]
 */
const ACCOUNTS: { label: string; role: UserRole; planCode: DemoAccountSpec['planCode']; defaultEmail: string; fullName: string }[] = [
  { label: 'free user', role: 'user', planCode: 'free', defaultEmail: 'demo.free@where2open.example', fullName: 'Demo Free User' },
  { label: 'plan subscriber (Business, 90 days)', role: 'user', planCode: 'business', defaultEmail: 'demo.pro@where2open.example', fullName: 'Demo Subscriber' },
  { label: 'admin', role: 'admin', planCode: 'free', defaultEmail: 'demo.admin@where2open.example', fullName: 'Demo Admin' },
];

function ask(question: string, hidden: boolean): Promise<string> {
  return new Promise((resolve) => {
    const input = process.stdin;
    process.stdout.write(question);
    input.setRawMode(true);
    input.resume();
    input.setEncoding('utf8');
    let value = '';
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === '\u0003') {
          process.stdout.write('\n');
          process.exit(130);
        }
        if (ch === '\r' || ch === '\n') {
          input.setRawMode(false);
          input.pause();
          input.off('data', onData);
          process.stdout.write('\n');
          resolve(value);
          return;
        }
        if (ch === '\u007f' || ch === '\b') value = value.slice(0, -1);
        else {
          value += ch;
          if (!hidden) process.stdout.write(ch);
        }
      }
    };
    input.on('data', onData);
  });
}

async function askPassword(label: string): Promise<string> {
  for (;;) {
    const first = await ask(`Password for the ${label} (hidden): `, true);
    const parsed = passwordSchema.safeParse(first);
    if (!parsed.success) {
      console.log('Use at least 10 characters.');
      continue;
    }
    if ((await ask('Type it again: ', true)) !== first) {
      console.log('The two entries differ. Try again.');
      continue;
    }
    return first;
  }
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('Set DATABASE_URL to the database that should get the accounts.');
    process.exit(2);
  }
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    console.error('Run this in an interactive terminal: passwords are typed at a hidden prompt, never piped in.');
    process.exit(2);
  }
  const parsedUrl = new URL(url);
  console.log(`Target database: ${parsedUrl.hostname}${parsedUrl.pathname} (credentials not shown)`);
  if ((await ask('Type YES to create or update demo accounts there: ', false)) !== 'YES') {
    console.log('Nothing changed.');
    return;
  }
  const resetPassword = process.argv.includes('--reset-password');
  const specs: DemoAccountSpec[] = [];
  for (const account of ACCOUNTS) {
    let email: string;
    for (;;) {
      const typed = (await ask(`Email for the ${account.label} [${account.defaultEmail}]: `, false)).trim();
      const parsed = emailSchema.safeParse(typed || account.defaultEmail);
      if (parsed.success) {
        email = parsed.data;
        break;
      }
      console.log('That is not a valid email address.');
    }
    specs.push({
      email,
      fullName: account.fullName,
      password: await askPassword(account.label),
      role: account.role,
      planCode: account.planCode,
      planDays: 90,
    });
  }
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  try {
    for (const spec of specs) {
      const result = await ensureDemoAccount(prisma, spec, { resetPassword });
      console.log(`${spec.email}: ${result}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Failed.');
  process.exit(1);
});
