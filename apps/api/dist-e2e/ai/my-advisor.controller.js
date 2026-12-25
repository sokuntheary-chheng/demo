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
import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { EntitlementService } from '../billing/entitlement.service.js';
import { RateLimit } from '../common/rate-limit.guard.js';
import { Auth, Authenticated } from '../identity/session.guard.js';
import { AnalystService } from './analyst.service.js';
let MyAdvisorController = class MyAdvisorController {
    analyst;
    entitlements;
    constructor(analyst, entitlements) {
        this.analyst = analyst;
        this.entitlements = entitlements;
    }
    async ask(auth, body) {
        const ids = body?.analysisIds;
        if (Array.isArray(ids))
            await this.entitlements.assertCompareLimit(auth.user.id, ids.length);
        return this.analyst.explainForUser(auth.user.id, body);
    }
};
__decorate([
    Post(),
    Authenticated(),
    RateLimit('ai'),
    HttpCode(200),
    __param(0, Auth()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], MyAdvisorController.prototype, "ask", null);
MyAdvisorController = __decorate([
    Controller('me/advisor'),
    __metadata("design:paramtypes", [AnalystService,
        EntitlementService])
], MyAdvisorController);
export { MyAdvisorController };
//# sourceMappingURL=my-advisor.controller.js.map