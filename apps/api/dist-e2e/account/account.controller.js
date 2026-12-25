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
import { Body, Controller, Get, HttpCode, Post, Res } from '@nestjs/common';
import { deleteAccountSchema } from '@where2open/contracts';
import { RateLimit } from '../common/rate-limit.guard.js';
import { parseOrThrow } from '../common/zod.js';
import { assertNotDemo } from '../identity/demo-lock.js';
import { Auth, Authenticated, SESSION_COOKIE } from '../identity/session.guard.js';
import { AccountService } from './account.service.js';
let AccountController = class AccountController {
    account;
    constructor(account) {
        this.account = account;
    }
    async export(auth, res) {
        res.setHeader('Content-Disposition', 'attachment; filename="where2open-my-data.json"');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        return this.account.export(auth.user.id);
    }
    async delete(auth, body, res) {
        assertNotDemo(auth.user);
        const { password } = parseOrThrow(deleteAccountSchema, body);
        await this.account.deleteAccount(auth.user.id, password);
        res.clearCookie(SESSION_COOKIE, { path: '/' });
    }
};
__decorate([
    Get('export'),
    Authenticated(),
    RateLimit('auth'),
    __param(0, Auth()),
    __param(1, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AccountController.prototype, "export", null);
__decorate([
    Post('delete'),
    Authenticated(),
    RateLimit('auth'),
    HttpCode(204),
    __param(0, Auth()),
    __param(1, Body()),
    __param(2, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object]),
    __metadata("design:returntype", Promise)
], AccountController.prototype, "delete", null);
AccountController = __decorate([
    Controller('me'),
    __metadata("design:paramtypes", [AccountService])
], AccountController);
export { AccountController };
//# sourceMappingURL=account.controller.js.map