var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { Controller, Get, Param, Query } from '@nestjs/common';
import { z } from 'zod';
import { RateLimit } from '../common/rate-limit.guard.js';
import { parseOrThrow } from '../common/zod.js';
import { Authenticated } from '../identity/session.guard.js';
import { AreasService } from './areas.service.js';
const COVERAGE = ['High', 'Medium', 'Low'];
const SORTS = ['name', 'population', 'density', 'places', 'placesPer10k', 'roadKm', 'gap'];
const csv = (raw) => (raw ? raw.split(',').map((s) => s.trim()).filter(Boolean) : undefined);
const querySchema = z
    .object({
    khan: z.string().max(60).optional(),
    coverage: z.string().max(40).optional(),
    sort: z.enum(SORTS).default('name'),
    order: z.enum(['asc', 'desc']).optional(),
    businessType: z.string().max(100).optional(),
    subcategories: z.string().max(300).optional(),
})
    .superRefine((q, ctx) => {
    const bad = csv(q.coverage)?.filter((c) => !COVERAGE.includes(c));
    if (bad?.length)
        ctx.addIssue({ code: 'custom', path: ['coverage'], message: `coverage must be ${COVERAGE.join(', ')} (comma separated).` });
    if (q.sort === 'gap' && !q.businessType && !q.subcategories) {
        ctx.addIssue({ code: 'custom', path: ['sort'], message: 'sort=gap needs businessType or subcategories.' });
    }
});
const detailSchema = z.object({ businessType: z.string().max(100).optional(), subcategories: z.string().max(300).optional() });
const codeSchema = z.string().min(1).max(20);
function toQuery(q) {
    return { khan: q.khan, coverage: csv(q.coverage), sort: q.sort, order: q.order, businessType: q.businessType, subcategories: csv(q.subcategories) };
}
let AreasController = class AreasController {
    areas;
    constructor(areas) {
        this.areas = areas;
    }
    list(query) {
        return this.areas.listSangkats(toQuery(parseOrThrow(querySchema, query)));
    }
    one(pcode, query) {
        const q = parseOrThrow(detailSchema, query);
        return this.areas.sangkat(parseOrThrow(codeSchema, pcode), { businessType: q.businessType, subcategories: csv(q.subcategories) });
    }
    khans(query) {
        return this.areas.listKhans(toQuery(parseOrThrow(querySchema, query)));
    }
};
__decorate([
    Get('sangkats'),
    Authenticated(),
    RateLimit('analyses'),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AreasController.prototype, "list", null);
__decorate([
    Get('sangkats/:pcode'),
    Authenticated(),
    RateLimit('analyses'),
    __param(0, Param('pcode')),
    __param(1, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], AreasController.prototype, "one", null);
__decorate([
    Get('khan-summaries'),
    Authenticated(),
    RateLimit('analyses'),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AreasController.prototype, "khans", null);
AreasController = __decorate([
    Controller(),
    __metadata("design:paramtypes", [AreasService])
], AreasController);
export { AreasController };
//# sourceMappingURL=areas.controller.js.map