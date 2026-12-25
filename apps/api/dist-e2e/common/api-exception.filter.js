var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Catch, HttpException, HttpStatus, Logger } from '@nestjs/common';
const CODES = {
    400: 'bad_request',
    401: 'unauthorized',
    403: 'forbidden',
    404: 'not_found',
    422: 'validation_failed',
    429: 'rate_limited',
};
let ApiExceptionFilter = class ApiExceptionFilter {
    logger = new Logger('Api');
    catch(exception, host) {
        const res = host.switchToHttp().getResponse();
        if (exception instanceof HttpException) {
            const status = exception.getStatus();
            const body = exception.getResponse();
            const passThrough = typeof body === 'object' &&
                body !== null &&
                ('status' in body || (typeof body.error === 'object' && body.error !== null));
            res.status(status).json(passThrough
                ? body
                : { error: { code: CODES[status] ?? 'error', message: exception.message } });
            return;
        }
        this.logger.error(exception instanceof Error ? (exception.stack ?? exception.message) : String(exception));
        res
            .status(HttpStatus.INTERNAL_SERVER_ERROR)
            .json({ error: { code: 'internal_error', message: 'Something went wrong on our side.' } });
    }
};
ApiExceptionFilter = __decorate([
    Catch()
], ApiExceptionFilter);
export { ApiExceptionFilter };
//# sourceMappingURL=api-exception.filter.js.map