import { HttpException } from '@nestjs/common';
export class ApiError extends HttpException {
    constructor(status, code, message, details) {
        super({ error: { code, message, ...(details === undefined ? {} : { details }) } }, status);
    }
}
//# sourceMappingURL=api-error.js.map