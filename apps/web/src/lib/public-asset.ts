import { statSync } from 'node:fs';
import path from 'node:path';

/** True when a non-empty file exists under apps/web/public. Server only; lets pages show a placeholder until an image is added. */
export function publicAssetExists(webPath: string): boolean {
  try {
    return statSync(path.join(process.cwd(), 'public', webPath.replace(/^\/+/, ''))).size > 0;
  } catch {
    return false;
  }
}
