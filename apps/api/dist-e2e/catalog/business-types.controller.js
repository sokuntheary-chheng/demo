var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Controller, Get } from '@nestjs/common';
import { BusinessTypesService } from './business-types.service.js';
let BusinessTypesController = class BusinessTypesController {
    types;
    constructor(types) {
        this.types = types;
    }
    async list() {
        return { items: await this.types.listActive(), note: 'Preset weights are heuristics, not empirically validated.' };
    }
};
__decorate([
    Get(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], BusinessTypesController.prototype, "list", null);
BusinessTypesController = __decorate([
    Controller('business-types'),
    __metadata("design:paramtypes", [BusinessTypesService])
], BusinessTypesController);
export { BusinessTypesController };
//# sourceMappingURL=business-types.controller.js.map