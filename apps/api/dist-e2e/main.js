import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { ApiExceptionFilter } from './common/api-exception.filter.js';
import { securityHeaders } from './common/security-headers.js';
import { parseTrustProxy } from './common/trust-proxy.js';
async function bootstrap() {
    const app = await NestFactory.create(AppModule);
    app.set('trust proxy', parseTrustProxy(process.env.TRUST_PROXY));
    app.disable('x-powered-by');
    app.use(securityHeaders);
    app.useGlobalFilters(new ApiExceptionFilter());
    const origins = (process.env.CORS_ORIGINS ?? '')
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean);
    app.enableCors({ origin: origins, credentials: true });
    await app.listen(Number(process.env.PORT ?? process.env.API_PORT ?? 4000));
}
bootstrap();
//# sourceMappingURL=main.js.map