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
import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { activateRequestSchema, adminSubscriptionActionSchema, analysisIdSchema, approveUpgradeRequestSchema, BILLING_PERIODS, recordPaymentSchema, rejectUpgradeRequestSchema, REQUEST_STATUSES, reviewRequestSchema, SUBSCRIPTION_STATUSES, updatePlanConfigSchema, verifyPaymentSchema, } from '@where2open/contracts';
import { z } from 'zod';
import { parseOrThrow } from '../common/zod.js';
import { Auth, Authenticated } from '../identity/session.guard.js';
import { SubscriptionAdminService } from './subscription-admin.service.js';
const page = { page: z.coerce.number().int().min(1).max(10000).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(20) };
const requestQuery = z.object({
    status: z.enum([...REQUEST_STATUSES, 'all']).default('pending'),
    type: z.string().max(40).optional(),
    plan: z.string().max(40).optional(),
    q: z.string().trim().max(100).optional(),
    assigned: z.enum(['me', 'none']).optional(),
    sort: z.enum(['newest', 'oldest']).default('oldest'),
    ...page,
});
const subscriptionQuery = z.object({
    status: z.enum(SUBSCRIPTION_STATUSES).optional(),
    plan: z.string().max(40).optional(),
    period: z.enum(BILLING_PERIODS).optional(),
    expiringInDays: z.coerce.number().int().min(1).max(365).optional(),
    q: z.string().trim().max(100).optional(),
    ...page,
});
let SubscriptionAdminController = class SubscriptionAdminController {
    admin;
    constructor(admin) {
        this.admin = admin;
    }
    overview() {
        return this.admin.overview();
    }
    subscriptions(query) {
        return this.admin.listSubscriptions(parseOrThrow(subscriptionQuery, query));
    }
    async events(id) {
        return { items: await this.admin.subscriptionEvents(parseOrThrow(analysisIdSchema, id)) };
    }
    async action(auth, id, body) {
        await this.admin.subscriptionAction(auth.user, parseOrThrow(analysisIdSchema, id), parseOrThrow(adminSubscriptionActionSchema, body));
    }
    listRequests(auth, query) {
        return this.admin.listRequests(auth.user, parseOrThrow(requestQuery, query));
    }
    getRequest(id) {
        return this.admin.getRequest(parseOrThrow(analysisIdSchema, id));
    }
    async review(auth, id, body) {
        await this.admin.review(auth.user, parseOrThrow(analysisIdSchema, id), parseOrThrow(reviewRequestSchema, body));
    }
    async approve(auth, id, body) {
        await this.admin.approve(auth.user, parseOrThrow(analysisIdSchema, id), parseOrThrow(approveUpgradeRequestSchema, body));
    }
    async activate(auth, id, body) {
        await this.admin.activate(auth.user, parseOrThrow(analysisIdSchema, id), parseOrThrow(activateRequestSchema, body));
    }
    async reject(auth, id, body) {
        await this.admin.reject(auth.user, parseOrThrow(analysisIdSchema, id), parseOrThrow(rejectUpgradeRequestSchema, body).note);
    }
    recordPayment(auth, body) {
        return this.admin.recordPayment(auth.user, parseOrThrow(recordPaymentSchema, body));
    }
    async verify(auth, id, body) {
        const { outcome, note } = parseOrThrow(verifyPaymentSchema, body);
        await this.admin.verifyPayment(auth.user, parseOrThrow(analysisIdSchema, id), outcome, note);
    }
    async plans() {
        return { items: await this.admin.listPlansForAdmin() };
    }
    updatePlan(auth, code, body) {
        return this.admin.updatePlan(auth.user, parseOrThrow(z.string().min(1).max(40), code), parseOrThrow(updatePlanConfigSchema, body));
    }
};
__decorate([
    Get('subscriptions/overview'),
    Authenticated('admin', 'super_admin'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], SubscriptionAdminController.prototype, "overview", null);
__decorate([
    Get('subscriptions'),
    Authenticated('admin', 'super_admin'),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], SubscriptionAdminController.prototype, "subscriptions", null);
__decorate([
    Get('subscriptions/:id/events'),
    Authenticated('admin', 'super_admin'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], SubscriptionAdminController.prototype, "events", null);
__decorate([
    Post('subscriptions/:id/action'),
    Authenticated('admin', 'super_admin'),
    HttpCode(204),
    __param(0, Auth()),
    __param(1, Param('id')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], SubscriptionAdminController.prototype, "action", null);
__decorate([
    Get('upgrade-requests'),
    Authenticated('admin', 'super_admin'),
    __param(0, Auth()),
    __param(1, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], SubscriptionAdminController.prototype, "listRequests", null);
__decorate([
    Get('upgrade-requests/:id'),
    Authenticated('admin', 'super_admin'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], SubscriptionAdminController.prototype, "getRequest", null);
__decorate([
    Post('upgrade-requests/:id/review'),
    Authenticated('admin', 'super_admin'),
    HttpCode(204),
    __param(0, Auth()),
    __param(1, Param('id')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], SubscriptionAdminController.prototype, "review", null);
__decorate([
    Post('upgrade-requests/:id/approve'),
    Authenticated('admin', 'super_admin'),
    HttpCode(204),
    __param(0, Auth()),
    __param(1, Param('id')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], SubscriptionAdminController.prototype, "approve", null);
__decorate([
    Post('upgrade-requests/:id/activate'),
    Authenticated('admin', 'super_admin'),
    HttpCode(204),
    __param(0, Auth()),
    __param(1, Param('id')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], SubscriptionAdminController.prototype, "activate", null);
__decorate([
    Post('upgrade-requests/:id/reject'),
    Authenticated('admin', 'super_admin'),
    HttpCode(204),
    __param(0, Auth()),
    __param(1, Param('id')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], SubscriptionAdminController.prototype, "reject", null);
__decorate([
    Post('payments'),
    Authenticated('admin', 'super_admin'),
    HttpCode(201),
    __param(0, Auth()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], SubscriptionAdminController.prototype, "recordPayment", null);
__decorate([
    Post('payments/:id/verify'),
    Authenticated('admin', 'super_admin'),
    HttpCode(204),
    __param(0, Auth()),
    __param(1, Param('id')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], SubscriptionAdminController.prototype, "verify", null);
__decorate([
    Get('plan-config'),
    Authenticated('admin', 'super_admin'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], SubscriptionAdminController.prototype, "plans", null);
__decorate([
    Patch('plan-config/:code'),
    Authenticated('super_admin'),
    __param(0, Auth()),
    __param(1, Param('code')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], SubscriptionAdminController.prototype, "updatePlan", null);
SubscriptionAdminController = __decorate([
    Controller('admin'),
    __metadata("design:paramtypes", [SubscriptionAdminService])
], SubscriptionAdminController);
export { SubscriptionAdminController };
//# sourceMappingURL=subscription-admin.controller.js.map