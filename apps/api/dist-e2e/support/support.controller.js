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
import { analysisIdSchema, createSupportMessageSchema, SUPPORT_KINDS, SUPPORT_STATUSES, updateSupportMessageSchema, } from '@where2open/contracts';
import { z } from 'zod';
import { parseOrThrow } from '../common/zod.js';
import { Auth, Authenticated } from '../identity/session.guard.js';
import { SupportService } from './support.service.js';
const listQuerySchema = z.object({
    status: z.enum(SUPPORT_STATUSES).optional(),
    kind: z.enum(SUPPORT_KINDS).optional(),
});
let SupportController = class SupportController {
    support;
    constructor(support) {
        this.support = support;
    }
    create(auth, body) {
        return this.support.create(auth.user.id, parseOrThrow(createSupportMessageSchema, body));
    }
    async mine(auth) {
        return { items: await this.support.listMine(auth.user.id) };
    }
    async adminList(query) {
        const { status, kind } = parseOrThrow(listQuerySchema, query);
        return { items: await this.support.listForAdmin(status, kind) };
    }
    async adminUpdate(auth, id, body) {
        const { status, adminNote } = parseOrThrow(updateSupportMessageSchema, body);
        await this.support.update(auth.user, parseOrThrow(analysisIdSchema, id), status, adminNote);
    }
};
__decorate([
    Post('me/support'),
    Authenticated(),
    HttpCode(201),
    __param(0, Auth()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], SupportController.prototype, "create", null);
__decorate([
    Get('me/support'),
    Authenticated(),
    __param(0, Auth()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], SupportController.prototype, "mine", null);
__decorate([
    Get('admin/support'),
    Authenticated('admin', 'super_admin'),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], SupportController.prototype, "adminList", null);
__decorate([
    Post('admin/support/:id'),
    Authenticated('admin', 'super_admin'),
    HttpCode(204),
    __param(0, Auth()),
    __param(1, Param('id')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], SupportController.prototype, "adminUpdate", null);
SupportController = __decorate([
    Controller(),
    __metadata("design:paramtypes", [SupportService])
], SupportController);
export { SupportController };
//# sourceMappingURL=support.controller.js.map