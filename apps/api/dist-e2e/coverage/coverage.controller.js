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
import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { candidateQuerySchema, coverageQuerySchema, waitlistSchema } from '@where2open/contracts';
import { CandidatesService } from '../candidates/candidates.service.js';
import { RateLimit } from '../common/rate-limit.guard.js';
import { parseOrThrow } from '../common/zod.js';
import { Auth, Authenticated } from '../identity/session.guard.js';
import { CoverageService } from './coverage.service.js';
import { WaitlistService } from './waitlist.service.js';
let CoverageController = class CoverageController {
    coverage;
    candidates;
    waitlist;
    constructor(coverage, candidates, waitlist) {
        this.coverage = coverage;
        this.candidates = candidates;
        this.waitlist = waitlist;
    }
    get(query) {
        return this.coverage.coverage(parseOrThrow(coverageQuerySchema, query));
    }
    preview(query) {
        return this.candidates.preview(parseOrThrow(candidateQuerySchema, query));
    }
    async list(auth) {
        return { cityCodes: await this.waitlist.list(auth.user.id) };
    }
    async join(auth, body) {
        const { cityCode } = parseOrThrow(waitlistSchema, body);
        return { cityCodes: await this.waitlist.join(auth.user.id, cityCode) };
    }
    async leave(auth, cityCode) {
        await this.waitlist.leave(auth.user.id, cityCode);
    }
};
__decorate([
    Get('coverage'),
    Authenticated(),
    RateLimit('analyses'),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], CoverageController.prototype, "get", null);
__decorate([
    Get('candidates/preview'),
    Authenticated(),
    RateLimit('analyses'),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], CoverageController.prototype, "preview", null);
__decorate([
    Get('me/waitlist'),
    Authenticated(),
    __param(0, Auth()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], CoverageController.prototype, "list", null);
__decorate([
    Post('me/waitlist'),
    Authenticated(),
    HttpCode(201),
    __param(0, Auth()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], CoverageController.prototype, "join", null);
__decorate([
    Delete('me/waitlist/:cityCode'),
    Authenticated(),
    HttpCode(204),
    __param(0, Auth()),
    __param(1, Param('cityCode')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], CoverageController.prototype, "leave", null);
CoverageController = __decorate([
    Controller(),
    __metadata("design:paramtypes", [CoverageService,
        CandidatesService,
        WaitlistService])
], CoverageController);
export { CoverageController };
//# sourceMappingURL=coverage.controller.js.map