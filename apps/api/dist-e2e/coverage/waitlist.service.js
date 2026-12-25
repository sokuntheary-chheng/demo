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
import { COMING_SOON_CITIES } from '@where2open/contracts';
import { ApiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
let WaitlistService = class WaitlistService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async list(userId) {
        const rows = await this.prisma.waitlistRequest.findMany({ where: { userId }, select: { cityCode: true }, orderBy: { createdAt: 'asc' } });
        return rows.map((r) => r.cityCode);
    }
    async join(userId, cityCode) {
        await this.prisma.waitlistRequest.upsert({
            where: { userId_cityCode: { userId, cityCode } },
            create: { userId, cityCode },
            update: {},
        });
        return this.list(userId);
    }
    async leave(userId, cityCode) {
        if (!COMING_SOON_CITIES.some((c) => c.code === cityCode))
            throw new ApiError(404, 'city_not_found', 'Unknown city.');
        await this.prisma.waitlistRequest.deleteMany({ where: { userId, cityCode } });
    }
};
WaitlistService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], WaitlistService);
export { WaitlistService };
//# sourceMappingURL=waitlist.service.js.map