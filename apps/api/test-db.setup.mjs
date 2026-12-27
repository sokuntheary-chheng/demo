const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const DEFAULT_URL = 'postgresql://where2open:where2open_dev@127.0.0.1:5433/where2open_test';

// Database specs create and delete rows, so they only ever run against a local database whose name ends in "_test".
const url = new URL(process.env.TEST_DATABASE_URL || DEFAULT_URL);
// A "host" in the query string would override the host checked here.
const redirected = url.searchParams.has('host') || url.searchParams.has('hostaddr');
if (redirected || !LOCAL_HOSTS.has(url.hostname) || !url.pathname.endsWith('_test')) {
  throw new Error('Refusing to run database specs: TEST_DATABASE_URL must be a local database whose name ends in "_test".');
}
process.env.DATABASE_URL = url.toString();
