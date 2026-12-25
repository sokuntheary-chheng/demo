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
import { DemoService } from './demo.service.js';
let DemoController = class DemoController {
    demo;
    constructor(demo) {
        this.demo = demo;
    }
    async sites() {
        return {
            items: await this.demo.list(),
            note: 'Demo candidates: three reference points scored at 1 km for the demonstration. They are not listings or recommendations.',
        };
    }
};
__decorate([
    Get('sites'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], DemoController.prototype, "sites", null);
DemoController = __decorate([
    Controller('demo'),
    __metadata("design:paramtypes", [DemoService])
], DemoController);
export { DemoController };
//# sourceMappingURL=demo.controller.js.map