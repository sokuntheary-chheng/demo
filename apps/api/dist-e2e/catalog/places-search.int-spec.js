import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { ApiExceptionFilter } from '../common/api-exception.filter.js';
process.env.WARMUP = 'false';
process.env.RATE_LIMIT_ENABLED = 'false';
describe('GET /places/search', () => {
    let app;
    const api = () => request(app.getHttpServer());
    beforeAll(async () => {
        const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
        app = moduleRef.createNestApplication();
        app.useGlobalFilters(new ApiExceptionFilter());
        await app.init();
    });
    afterAll(async () => {
        await app.close();
    });
    it('finds places by part of the name and says where the data comes from', async () => {
        const res = await api().get('/places/search').query({ q: 'thorm' }).expect(200);
        expect(res.body.items.length).toBeGreaterThan(0);
        for (const item of res.body.items) {
            expect(item.name.toLowerCase()).toContain('thorm');
            expect(typeof item.lng).toBe('number');
            expect(typeof item.lat).toBe('number');
        }
        expect(res.body.meta).toMatchObject({ class: 'open' });
        expect(res.body.meta.source).toBeTruthy();
        expect(res.body.meta.retrievedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });
    it('lists names that start with the text before names that only contain it', async () => {
        const res = await api().get('/places/search').query({ q: 'thorm', limit: 10 }).expect(200);
        const names = res.body.items.map((i) => i.name.toLowerCase());
        const firstContaining = names.findIndex((n) => !n.startsWith('thorm'));
        if (firstContaining >= 0)
            expect(names.slice(firstContaining).some((n) => n.startsWith('thorm'))).toBe(false);
    });
    it('treats % and _ as plain characters, not wildcards', async () => {
        const res = await api().get('/places/search').query({ q: '%%' }).expect(200);
        expect(res.body.items).toEqual([]);
    });
    it('refuses text that is too short or too long and caps the page size', async () => {
        await api().get('/places/search').query({ q: 'a' }).expect(422);
        await api().get('/places/search').query({ q: 'x'.repeat(81) }).expect(422);
        await api().get('/places/search').query({ q: 'cafe', limit: 11 }).expect(422);
        const res = await api().get('/places/search').query({ q: 'cafe', limit: 10 }).expect(200);
        expect(res.body.items.length).toBeLessThanOrEqual(10);
    });
});
//# sourceMappingURL=places-search.int-spec.js.map