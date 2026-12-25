import { ApiError } from '../common/api-error.js';
export function assertNotDemo(user) {
    if (user.isDemo) {
        throw new ApiError(403, 'demo_locked', 'This is not available on a shared demo account.');
    }
}
//# sourceMappingURL=demo-lock.js.map