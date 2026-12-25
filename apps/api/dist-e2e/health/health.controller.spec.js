import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DatabaseService } from './database.service.js';
import { HealthController } from './health.controller.js';
describe('HealthController', () => {
    let app;
    const db = { ping: jest.fn() };
    beforeAll(async () => {
        const moduleRef = await Test.createTestingModule({
            controllers: [HealthController],
            providers: [{ provide: DatabaseService, useValue: db }],
        }).compile();
        app = moduleRef.createNestApplication();
        await app.init();
    });
    afterAll(async () => {
        await app.close();
    });
    it('GET /health is ok without touching the database', async () => {
        const res = await request(app.getHttpServer()).get('/health').expect(200);
        expect(res.body).toEqual({ status: 'ok', service: 'where2open-api' });
        expect(db.ping).not.toHaveBeenCalled();
    });
    it('GET /ready returns 200 when the database answers', async () => {
        db.ping.mockResolvedValue(true);
        const res = await request(app.getHttpServer()).get('/ready').expect(200);
        expect(res.body).toEqual({ status: 'ready', database: 'ok' });
    });
    it('GET /ready returns 503 and hides details when the database is down', async () => {
        db.ping.mockResolvedValue(false);
        const res = await request(app.getHttpServer()).get('/ready').expect(503);
        expect(res.body).toEqual({ status: 'not_ready', database: 'unavailable' });
    });
});
//# sourceMappingURL=health.controller.spec.js.map