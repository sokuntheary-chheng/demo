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
import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Req } from '@nestjs/common';
import { saveSiteSchema } from '@where2open/contracts';
import { RateLimit } from '../common/rate-limit.guard.js';
import { parseOrThrow } from '../common/zod.js';
import { IdentityService } from '../identity/identity.service.js';
import { Auth, Authenticated, readCookie, SESSION_COOKIE } from '../identity/session.guard.js';
import { SavedService } from './saved.service.js';
import { AnalysisService } from './analysis.service.js';
import { InsightService } from './insight.service.js';
let AnalysesController = class AnalysesController {
    analyses;
    identity;
    saved;
    insight;
    constructor(analyses, identity, saved, insight) {
        this.analyses = analyses;
        this.identity = identity;
        this.saved = saved;
        this.insight = insight;
    }
    create(body) {
        return this.analyses.create(body);
    }
    async get(id, req) {
        const token = readCookie(req.headers.cookie, SESSION_COOKIE);
        const auth = token ? await this.identity.authenticate(token) : null;
        return this.analyses.get(id, auth?.user.id);
    }
    async catchments(auth, id) {
        return { items: await this.analyses.catchments(id, auth.user.id) };
    }
    siteInsight(auth, id) {
        return this.insight.insight(id, auth.user.id);
    }
    savedState(auth, id) {
        return this.saved.get(auth.user.id, id);
    }
    save(auth, id, body) {
        return this.saved.save(auth.user.id, id, parseOrThrow(saveSiteSchema, body ?? {}).note);
    }
    async unsave(auth, id) {
        await this.saved.remove(auth.user.id, id);
    }
};
__decorate([
    Post(),
    RateLimit('analyses'),
    HttpCode(201),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AnalysesController.prototype, "create", null);
__decorate([
    Get(':id'),
    __param(0, Param('id')),
    __param(1, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], AnalysesController.prototype, "get", null);
__decorate([
    Get(':id/catchments'),
    Authenticated(),
    __param(0, Auth()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], AnalysesController.prototype, "catchments", null);
__decorate([
    Get(':id/insight'),
    Authenticated(),
    RateLimit('analyses'),
    __param(0, Auth()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], AnalysesController.prototype, "siteInsight", null);
__decorate([
    Get(':id/saved'),
    Authenticated(),
    __param(0, Auth()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], AnalysesController.prototype, "savedState", null);
__decorate([
    Put(':id/save'),
    Authenticated(),
    __param(0, Auth()),
    __param(1, Param('id')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], AnalysesController.prototype, "save", null);
__decorate([
    Delete(':id/save'),
    Authenticated(),
    HttpCode(204),
    __param(0, Auth()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], AnalysesController.prototype, "unsave", null);
AnalysesController = __decorate([
    Controller('analyses'),
    __metadata("design:paramtypes", [AnalysisService,
        IdentityService,
        SavedService,
        InsightService])
], AnalysesController);
export { AnalysesController };
//# sourceMappingURL=analyses.controller.js.map