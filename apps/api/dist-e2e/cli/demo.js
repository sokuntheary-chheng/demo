import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { DemoService } from '../analysis/demo.service.js';
async function main() {
    const command = process.argv[2];
    if (!['seed', 'reset', 'status'].includes(command ?? '')) {
        console.error('usage: demo.js seed | reset | status');
        process.exit(2);
    }
    process.env.WARMUP = 'false';
    const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
    try {
        const demo = app.get(DemoService);
        if (command === 'seed') {
            const r = await demo.seed();
            console.log(`created ${r.created.length}: ${r.created.join(', ') || '-'}; already there ${r.existing.length}`);
        }
        if (command === 'reset') {
            const r = await demo.reset();
            console.log(`removed ${r.analyses} demo candidates and ${r.comparisons} comparisons that used them`);
        }
        for (const a of await demo.list()) {
            console.log(`${a.label}: ${a.total}/100 at ${a.radiusM} m (${a.id})`);
        }
    }
    finally {
        await app.close();
    }
}
main().catch((error) => {
    console.error(error);
    process.exit(1);
});
//# sourceMappingURL=demo.js.map