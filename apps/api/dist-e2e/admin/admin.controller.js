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
import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { analysisIdSchema, setBusinessTypeActiveSchema, setUserActiveSchema, setUserRoleSchema, USER_ROLES, } from '@where2open/contracts';
import { z } from 'zod';
import { parseOrThrow } from '../common/zod.js';
import { Auth, Authenticated } from '../identity/session.guard.js';
import { AuditService } from '../audit/audit.service.js';
import { AdminService } from './admin.service.js';
const usersQuerySchema = z.object({
    q: z.string().trim().max(100).optional(),
    role: z.enum(USER_ROLES).optional(),
    status: z.enum(['active', 'suspended', 'deleted']).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(25),
    offset: z.coerce.number().int().min(0).max(100000).default(0),
});
const jobsQuerySchema = z.object({ filter: z.enum(['active', 'failed', 'recent']).default('active') });
const auditQuerySchema = z.object({
    action: z.string().trim().max(60).optional(),
    before: z.coerce.date().optional(),
    limit: z.coerce.number().int().min(1).max(200).default(100),
});
let AdminController = class AdminController {
    admin;
    audit;
    constructor(admin, audit) {
        this.admin = admin;
        this.audit = audit;
    }
    overview() {
        return this.admin.overview();
    }
    users(query) {
        return this.admin.listUsers(parseOrThrow(usersQuerySchema, query));
    }
    user(id) {
        return this.admin.userDetail(parseOrThrow(analysisIdSchema, id));
    }
    async setActive(auth, id, body) {
        const { active, reason } = parseOrThrow(setUserActiveSchema, body);
        await this.admin.setActive(auth.user, parseOrThrow(analysisIdSchema, id), active, reason);
    }
    async restore(auth, id) {
        await this.admin.restoreUser(auth.user, parseOrThrow(analysisIdSchema, id));
    }
    async setRole(auth, id, body) {
        const { role } = parseOrThrow(setUserRoleSchema, body);
        await this.admin.setRole(auth.user, parseOrThrow(analysisIdSchema, id), role);
    }
    async businessTypes() {
        return { items: await this.admin.businessTypes() };
    }
    async setBusinessTypeActive(auth, slug, body) {
        const { active, note } = parseOrThrow(setBusinessTypeActiveSchema, body);
        await this.admin.setBusinessTypeActive(auth.user, parseOrThrow(z.string().trim().min(1).max(100), slug), active, note);
    }
    async plans() {
        return { items: await this.admin.plans() };
    }
    async usage() {
        return { items: await this.admin.usage() };
    }
    async jobs(query) {
        return { items: await this.admin.jobs(parseOrThrow(jobsQuerySchema, query).filter) };
    }
    async cancelJob(auth, id) {
        await this.admin.cancelJob(auth.user, parseOrThrow(analysisIdSchema, id));
    }
    async auditLog(query) {
        return { items: await this.audit.list(parseOrThrow(auditQuerySchema, query)) };
    }
};
__decorate([
    Get('overview'),
    Authenticated('admin', 'super_admin'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "overview", null);
__decorate([
    Get('users'),
    Authenticated('admin', 'super_admin'),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "users", null);
__decorate([
    Get('users/:id'),
    Authenticated('admin', 'super_admin'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "user", null);
__decorate([
    Post('users/:id/active'),
    Authenticated('admin', 'super_admin'),
    HttpCode(204),
    __param(0, Auth()),
    __param(1, Param('id')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "setActive", null);
__decorate([
    Post('users/:id/restore'),
    Authenticated('admin', 'super_admin'),
    HttpCode(204),
    __param(0, Auth()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "restore", null);
__decorate([
    Post('users/:id/role'),
    Authenticated('super_admin'),
    HttpCode(204),
    __param(0, Auth()),
    __param(1, Param('id')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "setRole", null);
__decorate([
    Get('business-types'),
    Authenticated('admin', 'super_admin'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "businessTypes", null);
__decorate([
    Post('business-types/:slug/active'),
    Authenticated('admin', 'super_admin'),
    HttpCode(204),
    __param(0, Auth()),
    __param(1, Param('slug')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "setBusinessTypeActive", null);
__decorate([
    Get('plans'),
    Authenticated('admin', 'super_admin'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "plans", null);
__decorate([
    Get('usage'),
    Authenticated('admin', 'super_admin'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "usage", null);
__decorate([
    Get('jobs'),
    Authenticated('admin', 'super_admin'),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "jobs", null);
__decorate([
    Post('jobs/:id/cancel'),
    Authenticated('admin', 'super_admin'),
    HttpCode(204),
    __param(0, Auth()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "cancelJob", null);
__decorate([
    Get('audit'),
    Authenticated('admin', 'super_admin'),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "auditLog", null);
AdminController = __decorate([
    Controller('admin'),
    __metadata("design:paramtypes", [AdminService,
        AuditService])
], AdminController);
export { AdminController };
//# sourceMappingURL=admin.controller.js.map