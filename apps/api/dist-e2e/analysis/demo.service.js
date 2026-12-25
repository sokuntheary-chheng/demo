var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable } from '@nestjs/common';
import { AnalysisService } from './analysis.service.js';
import { DEMO_LABEL_PREFIX, GuestWorkspaceService } from './guest-workspace.service.js';
export const DEMO_SITES = [
    { id: 'sensok-st1003', khan: 'Sen Sok', lng: 104.8832, lat: 11.5945 },
    { id: 'tk-st315', khan: 'Toul Kork', lng: 104.8984, lat: 11.5762 },
    { id: 'ttp-st155', khan: 'Chamkar Mon', lng: 104.9148, lat: 11.5385 },
];
export const DEMO_RADIUS_M = 1000;
export const DEMO_BUSINESS_TYPE = 'specialty-cafe';
export function demoLabel(khan) {
    return `${DEMO_LABEL_PREFIX} ${khan}`;
}
let DemoService = class DemoService {
    analyses;
    workspace;
    constructor(analyses, workspace) {
        this.analyses = analyses;
        this.workspace = workspace;
    }
    list() {
        return this.workspace.listDemo();
    }
    async seed() {
        const have = new Set((await this.workspace.listDemo()).map((r) => r.label));
        const created = [];
        const existing = [];
        for (const site of DEMO_SITES) {
            const label = demoLabel(site.khan);
            if (have.has(label)) {
                existing.push(label);
                continue;
            }
            await this.analyses.create({ lng: site.lng, lat: site.lat, radiusM: DEMO_RADIUS_M, businessTypeId: DEMO_BUSINESS_TYPE }, { label });
            created.push(label);
        }
        return { created, existing };
    }
    reset() {
        return this.workspace.deleteDemo();
    }
};
DemoService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [AnalysisService,
        GuestWorkspaceService])
], DemoService);
export { DemoService };
//# sourceMappingURL=demo.service.js.map