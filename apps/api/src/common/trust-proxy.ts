/**
 * TRUST_PROXY: unset or "false" or "0" means trust nothing (req.ip is the socket address). A number is how many proxy
 * hops to trust. Any other text is passed to Express ("loopback", "10.0.0.0/8", ...). Only set it behind a proxy you
 * control, otherwise clients can fake X-Forwarded-For and dodge the rate limit.
 */
export function parseTrustProxy(value: string | undefined): boolean | number | string {
  if (value === undefined || value.trim() === '' || value === 'false' || value === '0') return false;
  if (value === 'true') return true;
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : value;
}
