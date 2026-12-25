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
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { analysisIdSchema, createRunSchema, evaluateRunSchema, runDetailsSchema, RUN_STATUSES, updateRunSchema } from '@where2open/contracts';
import { z } from 'zod';
import { RateLimit } from '../common/rate-limit.guard.js';
import { parseOrThrow } from '../common/zod.js';
import { Auth, Authenticated } from '../identity/session.guard.js';
import { RunDetailsService } from './run-details.service.js';
import { RunsService } from './runs.service.js';
const listQuerySchema = z.object({
    status: z.enum(RUN_STATUSES).optional(),
    businessTypeId: z.string().trim().min(1).max(100).optional(),
    q: z.string().trim().max(100).optional(),
    sort: z.enum(['updated', 'name', 'score']).optional(),
});
let RunsController = class RunsController {
    runs;
    details;
    constructor(runs, details) {
        this.runs = runs;
        this.details = details;
    }
    areas() {
        return this.runs.areas();
    }
    async businesses(auth) {
        return { items: await this.runs.businesses(auth.user.id) };
    }
    create(auth, body) {
        return this.runs.create(auth.user.id, parseOrThrow(createRunSchema, body));
    }
    async list(auth, query) {
        return { items: await this.runs.list(auth.user.id, parseOrThrow(listQuerySchema, query)) };
    }
    summary(auth) {
        return this.runs.summary(auth.user.id);
    }
    evaluate(auth, body) {
        return this.runs.evaluate(auth.user.id, parseOrThrow(evaluateRunSchema, body));
    }
    get(auth, id) {
        return this.runs.get(auth.user.id, parseOrThrow(analysisIdSchema, id));
    }
    update(auth, id, body) {
        return this.runs.update(auth.user.id, parseOrThrow(analysisIdSchema, id), parseOrThrow(updateRunSchema, body));
    }
    generate(auth, id) {
        return this.runs.generate(auth.user.id, parseOrThrow(analysisIdSchema, id));
    }
    cancel(auth, id) {
        return this.runs.cancel(auth.user.id, parseOrThrow(analysisIdSchema, id));
    }
    archive(auth, id) {
        return this.runs.archive(auth.user.id, parseOrThrow(analysisIdSchema, id));
    }
    restore(auth, id) {
        return this.runs.restore(auth.user.id, parseOrThrow(analysisIdSchema, id));
    }
    rerun(auth, id) {
        return this.runs.rerun(auth.user.id, parseOrThrow(analysisIdSchema, id));
    }
    cells(auth, id) {
        return this.runs.cells(auth.user.id, parseOrThrow(analysisIdSchema, id));
    }
    detailsFor(auth, id, body) {
        return this.details.ensure(auth.user.id, parseOrThrow(analysisIdSchema, id), parseOrThrow(runDetailsSchema, body).cellIndex);
    }
    duplicate(auth, id) {
        return this.runs.duplicate(auth.user.id, parseOrThrow(analysisIdSchema, id));
    }
    results(auth, id) {
        return this.runs.results(auth.user.id, parseOrThrow(analysisIdSchema, id));
    }
    async remove(auth, id) {
        await this.runs.remove(auth.user.id, parseOrThrow(analysisIdSchema, id));
    }
};
__decorate([
    Get('areas'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], RunsController.prototype, "areas", null);
__decorate([
    Get('businesses'),
    Authenticated(),
    __param(0, Auth()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], RunsController.prototype, "businesses", null);
__decorate([
    Post('analysis-runs'),
    Authenticated(),
    HttpCode(201),
    __param(0, Auth()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], RunsController.prototype, "create", null);
__decorate([
    Get('analysis-runs'),
    Authenticated(),
    __param(0, Auth()),
    __param(1, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], RunsController.prototype, "list", null);
__decorate([
    Get('analysis-runs/summary'),
    Authenticated(),
    __param(0, Auth()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], RunsController.prototype, "summary", null);
__decorate([
    Post('analysis-runs/evaluate'),
    Authenticated(),
    RateLimit('analyses'),
    HttpCode(202),
    __param(0, Auth()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], RunsController.prototype, "evaluate", null);
__decorate([
    Get('analysis-runs/:id'),
    Authenticated(),
    __param(0, Auth()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], RunsController.prototype, "get", null);
__decorate([
    Patch('analysis-runs/:id'),
    Authenticated(),
    __param(0, Auth()),
    __param(1, Param('id')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], RunsController.prototype, "update", null);
__decorate([
    Post('analysis-runs/:id/generate'),
    Authenticated(),
    RateLimit('analyses'),
    HttpCode(202),
    __param(0, Auth()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], RunsController.prototype, "generate", null);
__decorate([
    Post('analysis-runs/:id/cancel'),
    Authenticated(),
    HttpCode(200),
    __param(0, Auth()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], RunsController.prototype, "cancel", null);
__decorate([
    Post('analysis-runs/:id/archive'),
    Authenticated(),
    HttpCode(200),
    __param(0, Auth()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], RunsController.prototype, "archive", null);
__decorate([
    Post('analysis-runs/:id/restore'),
    Authenticated(),
    HttpCode(200),
    __param(0, Auth()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], RunsController.prototype, "restore", null);
__decorate([
    Post('analysis-runs/:id/rerun'),
    Authenticated(),
    RateLimit('analyses'),
    HttpCode(202),
    __param(0, Auth()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], RunsController.prototype, "rerun", null);
__decorate([
    Get('analysis-runs/:id/cells'),
    Authenticated(),
    __param(0, Auth()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], RunsController.prototype, "cells", null);
__decorate([
    Post('analysis-runs/:id/details'),
    Authenticated(),
    RateLimit('analyses'),
    HttpCode(200),
    __param(0, Auth()),
    __param(1, Param('id')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], RunsController.prototype, "detailsFor", null);
__decorate([
    Post('analysis-runs/:id/duplicate'),
    Authenticated(),
    HttpCode(201),
    __param(0, Auth()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], RunsController.prototype, "duplicate", null);
__decorate([
    Get('analysis-runs/:id/results'),
    Authenticated(),
    __param(0, Auth()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], RunsController.prototype, "results", null);
__decorate([
    Delete('analysis-runs/:id'),
    Authenticated(),
    HttpCode(204),
    __param(0, Auth()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], RunsController.prototype, "remove", null);
RunsController = __decorate([
    Controller(),
    __metadata("design:paramtypes", [RunsService,
        RunDetailsService])
], RunsController);
export { RunsController };
//# sourceMappingURL=runs.controller.js.map