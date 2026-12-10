'use client';

import { useEffect, useState } from 'react';

type Status = 'checking' | 'ok' | 'error';

async function check(path: string): Promise<Status> {
  try {
    const res = await fetch(`/api/${path}`, { cache: 'no-store' });
    return res.ok ? 'ok' : 'error';
  } catch {
    return 'error';
  }
}

const LABEL: Record<Status, string> = { checking: 'Checking…', ok: 'Connected', error: 'Unavailable' };

export default function Home() {
  const [api, setApi] = useState<Status>('checking');
  const [db, setDb] = useState<Status>('checking');

  useEffect(() => {
    check('health').then(setApi);
    check('ready').then(setDb);
  }, []);

  return (
    <main className="mx-auto max-w-2xl p-8">
      <h1 className="text-2xl font-bold">Where2Open</h1>
      <p className="mt-1 text-sm text-slate-600">Scaffold check. The map and analysis arrive in later tasks.</p>
      <dl className="mt-6 space-y-2 text-sm">
        <div className="flex gap-3"><dt className="w-20 font-medium">API</dt><dd>{LABEL[api]}</dd></div>
        <div className="flex gap-3"><dt className="w-20 font-medium">Database</dt><dd>{LABEL[db]}</dd></div>
      </dl>
    </main>
  );
}
