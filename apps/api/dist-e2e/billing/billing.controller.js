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
import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { analysisIdSchema, createUpgradeRequestSchema, nonRenewalSchema } from '@where2open/contracts';
import { parseOrThrow } from '../common/zod.js';
import { Auth, Authenticated } from '../identity/session.guard.js';
import { BillingService } from './billing.service.js';
let BillingController = class BillingController {
    billing;
    constructor(billing) {
        this.billing = billing;
    }
    async plans() {
        return { items: await this.billing.listPlans() };
    }
    subscription(auth) {
        return this.billing.subscriptionFor(auth.user.id);
    }
    async history(auth) {
        return { items: await this.billing.history(auth.user.id) };
    }
    async nonRenewal(auth, body) {
        await this.billing.setNonRenewal(auth.user.id, parseOrThrow(nonRenewalSchema, body).cancel);
    }
    async payments(auth) {
        return { items: await this.billing.payments(auth.user.id) };
    }
    createRequest(auth, body) {
        return this.billing.createRequest(auth.user.id, parseOrThrow(createUpgradeRequestSchema, body));
    }
    requestDetail(auth, id) {
        return this.billing.requestDetail(auth.user.id, parseOrThrow(analysisIdSchema, id));
    }
    async cancelRequest(auth, id) {
        await this.billing.cancelRequest(auth.user.id, parseOrThrow(analysisIdSchema, id));
    }
};
__decorate([
    Get('plans'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], BillingController.prototype, "plans", null);
__decorate([
    Get('me/subscription'),
    Authenticated(),
    __param(0, Auth()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], BillingController.prototype, "subscription", null);
__decorate([
    Get('me/subscription/history'),
    Authenticated(),
    __param(0, Auth()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], BillingController.prototype, "history", null);
__decorate([
    Put('me/subscription/non-renewal'),
    Authenticated(),
    HttpCode(204),
    __param(0, Auth()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], BillingController.prototype, "nonRenewal", null);
__decorate([
    Get('me/payments'),
    Authenticated(),
    __param(0, Auth()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], BillingController.prototype, "payments", null);
__decorate([
    Post('me/upgrade-requests'),
    Authenticated(),
    HttpCode(201),
    __param(0, Auth()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], BillingController.prototype, "createRequest", null);
__decorate([
    Get('me/upgrade-requests/:id'),
    Authenticated(),
    __param(0, Auth()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], BillingController.prototype, "requestDetail", null);
__decorate([
    Delete('me/upgrade-requests/:id'),
    Authenticated(),
    HttpCode(204),
    __param(0, Auth()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], BillingController.prototype, "cancelRequest", null);
BillingController = __decorate([
    Controller(),
    __metadata("design:paramtypes", [BillingService])
], BillingController);
export { BillingController };
//# sourceMappingURL=billing.controller.js.map