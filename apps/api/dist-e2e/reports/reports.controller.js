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
import { Controller, Delete, Get, HttpCode, Param, Post, Res, StreamableFile } from '@nestjs/common';
import { analysisIdSchema } from '@where2open/contracts';
import { RateLimit } from '../common/rate-limit.guard.js';
import { parseOrThrow } from '../common/zod.js';
import { Auth, Authenticated } from '../identity/session.guard.js';
import { ReportsService } from './reports.service.js';
function send(res, file) {
    res.set({
        'Content-Type': file.contentType,
        'Content-Disposition': `attachment; filename="${file.filename}"`,
        'Cache-Control': 'private, no-store',
    });
    return new StreamableFile(typeof file.body === 'string' ? Buffer.from(file.body, 'utf8') : file.body);
}
const id = (value) => parseOrThrow(analysisIdSchema, value);
let ReportsController = class ReportsController {
    reports;
    constructor(reports) {
        this.reports = reports;
    }
    create(auth, runId) {
        return this.reports.create(auth.user.id, id(runId));
    }
    async listForRun(auth, runId) {
        return { items: await this.reports.list(auth.user.id, id(runId)) };
    }
    async list(auth) {
        return { items: await this.reports.list(auth.user.id) };
    }
    get(auth, reportId) {
        return this.reports.get(auth.user.id, id(reportId));
    }
    async pdf(auth, reportId, res) {
        return send(res, await this.reports.pdf(auth.user.id, id(reportId)));
    }
    async csv(auth, reportId, res) {
        return send(res, await this.reports.csv(auth.user.id, id(reportId)));
    }
    async remove(auth, reportId) {
        await this.reports.remove(auth.user.id, id(reportId));
    }
    createShare(auth, reportId) {
        return this.reports.createShare(auth.user.id, id(reportId));
    }
    async shares(auth, reportId) {
        return { items: await this.reports.listShares(auth.user.id, id(reportId)) };
    }
    async revoke(auth, reportId, shareId) {
        await this.reports.revokeShare(auth.user.id, id(reportId), id(shareId));
    }
};
__decorate([
    Post('analysis-runs/:id/reports'),
    Authenticated(),
    RateLimit('analyses'),
    HttpCode(201),
    __param(0, Auth()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], ReportsController.prototype, "create", null);
__decorate([
    Get('analysis-runs/:id/reports'),
    Authenticated(),
    __param(0, Auth()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], ReportsController.prototype, "listForRun", null);
__decorate([
    Get('me/reports'),
    Authenticated(),
    __param(0, Auth()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], ReportsController.prototype, "list", null);
__decorate([
    Get('reports/:id'),
    Authenticated(),
    __param(0, Auth()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], ReportsController.prototype, "get", null);
__decorate([
    Get('reports/:id/pdf'),
    Authenticated(),
    RateLimit('analyses'),
    __param(0, Auth()),
    __param(1, Param('id')),
    __param(2, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], ReportsController.prototype, "pdf", null);
__decorate([
    Get('reports/:id/csv'),
    Authenticated(),
    __param(0, Auth()),
    __param(1, Param('id')),
    __param(2, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], ReportsController.prototype, "csv", null);
__decorate([
    Delete('reports/:id'),
    Authenticated(),
    HttpCode(204),
    __param(0, Auth()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], ReportsController.prototype, "remove", null);
__decorate([
    Post('reports/:id/shares'),
    Authenticated(),
    HttpCode(201),
    __param(0, Auth()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], ReportsController.prototype, "createShare", null);
__decorate([
    Get('reports/:id/shares'),
    Authenticated(),
    __param(0, Auth()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], ReportsController.prototype, "shares", null);
__decorate([
    Delete('reports/:id/shares/:shareId'),
    Authenticated(),
    HttpCode(204),
    __param(0, Auth()),
    __param(1, Param('id')),
    __param(2, Param('shareId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", Promise)
], ReportsController.prototype, "revoke", null);
ReportsController = __decorate([
    Controller(),
    __metadata("design:paramtypes", [ReportsService])
], ReportsController);
export { ReportsController };
let SharedReportsController = class SharedReportsController {
    reports;
    constructor(reports) {
        this.reports = reports;
    }
    view(token) {
        return this.reports.viewShared(token);
    }
    async pdf(token, res) {
        return send(res, await this.reports.sharedPdf(token));
    }
};
__decorate([
    Get(':token'),
    Authenticated(),
    __param(0, Param('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], SharedReportsController.prototype, "view", null);
__decorate([
    Get(':token/pdf'),
    Authenticated(),
    RateLimit('analyses'),
    __param(0, Param('token')),
    __param(1, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], SharedReportsController.prototype, "pdf", null);
SharedReportsController = __decorate([
    Controller('shared'),
    __metadata("design:paramtypes", [ReportsService])
], SharedReportsController);
export { SharedReportsController };
//# sourceMappingURL=reports.controller.js.map