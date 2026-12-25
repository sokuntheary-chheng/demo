import { NestFactory } from '@nestjs/core';
import { AnalysisService } from '../analysis/analysis.service.js';
import { AppModule } from '../app.module.js';
async function main() {
    process.env.WARMUP = 'false';
    const app = await NestFactory.createApplicationContext(AppModule, { logger: ['log', 'warn', 'error'] });
    try {
        await app.get(AnalysisService).warmUp();
    }
    finally {
        await app.close();
    }
}
main().catch((error) => {
    console.error(error);
    process.exit(1);
});
//# sourceMappingURL=build-references.js.map