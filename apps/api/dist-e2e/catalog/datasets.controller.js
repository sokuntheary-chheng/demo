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
import { DatasetRepository } from '../spatial/dataset.repository.js';
let DatasetsController = class DatasetsController {
    datasets;
    constructor(datasets) {
        this.datasets = datasets;
    }
    async list() {
        const current = await this.datasets.current();
        return {
            items: [...current.values()].map((d) => ({
                dataset: d.name,
                source: d.sourceName,
                version: d.versionLabel,
                licence: d.licenseName,
                retrievedAt: d.retrievedAt.toISOString().slice(0, 10),
                mode: d.dataMode,
                class: 'open',
                referenceYear: d.referenceYear,
                rowCount: d.rowCount,
                limitations: d.limitations,
            })),
        };
    }
};
__decorate([
    Get(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], DatasetsController.prototype, "list", null);
DatasetsController = __decorate([
    Controller('datasets'),
    __metadata("design:paramtypes", [DatasetRepository])
], DatasetsController);
export { DatasetsController };
//# sourceMappingURL=datasets.controller.js.map