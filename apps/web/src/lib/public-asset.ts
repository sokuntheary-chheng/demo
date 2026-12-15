import { existsSync } from 'node:fs';
import path from 'node:path';

/** True when a file exists under apps/web/public. Server only; lets pages show a placeholder until an image is added. */
export function publicAssetExists(webPath: string): boolean {
  return existsSync(path.join(process.cwd(), 'public', webPath.replace(/^\/+/, '')));
}
