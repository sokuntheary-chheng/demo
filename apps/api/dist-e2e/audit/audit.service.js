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
import { PrismaService } from '../prisma/prisma.service.js';
let AuditService = class AuditService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async record(actor, entry) {
        await this.prisma.auditEvent.create({
            data: {
                actorId: actor?.id ?? null,
                actorEmail: actor?.email ?? null,
                action: entry.action,
                targetType: entry.targetType ?? null,
                targetId: entry.targetId ?? null,
                details: entry.details ?? {},
            },
        });
    }
    async list(options) {
        const rows = await this.prisma.auditEvent.findMany({
            where: {
                ...(options.action ? { action: options.action } : {}),
                ...(options.before ? { createdAt: { lt: options.before } } : {}),
            },
            orderBy: { createdAt: 'desc' },
            take: options.limit,
        });
        return rows.map((row) => ({
            id: row.id,
            actorEmail: row.actorEmail,
            action: row.action,
            targetType: row.targetType,
            targetId: row.targetId,
            details: row.details,
            createdAt: row.createdAt.toISOString(),
        }));
    }
};
AuditService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], AuditService);
export { AuditService };
//# sourceMappingURL=audit.service.js.map