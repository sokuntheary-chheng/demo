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
import { Auth, Authenticated } from '../identity/session.guard.js';
import { ComparisonsService } from './comparisons.service.js';
let MyComparisonsController = class MyComparisonsController {
    comparisons;
    constructor(comparisons) {
        this.comparisons = comparisons;
    }
    async list(auth) {
        return { items: await this.comparisons.listForUser(auth.user.id) };
    }
    preview(auth, body) {
        return this.comparisons.previewForUser(auth.user.id, body);
    }
    create(auth, body) {
        return this.comparisons.createForUser(auth.user.id, body);
    }
    get(auth, id) {
        return this.comparisons.getForUser(auth.user.id, id);
    }
    update(auth, id, body) {
        return this.comparisons.updateForUser(auth.user.id, id, body);
    }
    async remove(auth, id) {
        await this.comparisons.removeForUser(auth.user.id, id);
    }
};
__decorate([
    Get(),
    Authenticated(),
    __param(0, Auth()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], MyComparisonsController.prototype, "list", null);
__decorate([
    Post('preview'),
    Authenticated(),
    HttpCode(200),
    __param(0, Auth()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], MyComparisonsController.prototype, "preview", null);
__decorate([
    Post(),
    Authenticated(),
    HttpCode(201),
    __param(0, Auth()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], MyComparisonsController.prototype, "create", null);
__decorate([
    Get(':id'),
    Authenticated(),
    __param(0, Auth()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], MyComparisonsController.prototype, "get", null);
__decorate([
    Put(':id'),
    Authenticated(),
    __param(0, Auth()),
    __param(1, Param('id')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], MyComparisonsController.prototype, "update", null);
__decorate([
    Delete(':id'),
    Authenticated(),
    HttpCode(204),
    __param(0, Auth()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], MyComparisonsController.prototype, "remove", null);
MyComparisonsController = __decorate([
    Controller('me/comparisons'),
    __metadata("design:paramtypes", [ComparisonsService])
], MyComparisonsController);
export { MyComparisonsController };
//# sourceMappingURL=my-comparisons.controller.js.map