import { ApiError } from '../common/api-error.js';

/** Shared demo accounts are used by many visitors in turn, so what could lock out or harm the next one is closed. */
export function assertNotDemo(user: { isDemo: boolean }): void {
  if (user.isDemo) {
    throw new ApiError(403, 'demo_locked', 'This is not available on a shared demo account.');
  }
}
