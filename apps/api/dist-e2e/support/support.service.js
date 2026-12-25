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
import { AuditService } from '../audit/audit.service.js';
import { ApiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
const DAY_MS = 24 * 60 * 60 * 1000;
const DAILY_LIMIT = 10;
function toView(row) {
    return {
        id: row.id,
        kind: row.kind,
        subject: row.subject,
        message: row.message,
        rating: row.rating,
        context: row.context,
        status: row.status,
        adminNote: row.adminNote,
        createdAt: row.createdAt.toISOString(),
        handledAt: row.handledAt?.toISOString() ?? null,
    };
}
let SupportService = class SupportService {
    prisma;
    audit;
    constructor(prisma, audit) {
        this.prisma = prisma;
        this.audit = audit;
    }
    async create(userId, input) {
        const sent = await this.prisma.supportMessage.count({
            where: { userId, createdAt: { gte: new Date(Date.now() - DAY_MS) } },
        });
        if (sent >= DAILY_LIMIT) {
            throw new ApiError(429, 'support_limit', 'You have sent many messages today. Please try again tomorrow.');
        }
        const row = await this.prisma.supportMessage.create({
            data: {
                userId,
                kind: input.kind,
                subject: input.subject,
                message: input.message,
                rating: input.kind === 'feedback' ? (input.rating ?? null) : null,
                context: input.context ?? {},
            },
        });
        return toView(row);
    }
    async listMine(userId) {
        const rows = await this.prisma.supportMessage.findMany({
            where: { userId },
            orderBy: { createdAt: 'desc' },
            take: 50,
        });
        return rows.map(toView);
    }
    async listForAdmin(status, kind) {
        const rows = await this.prisma.supportMessage.findMany({
            where: { ...(status ? { status } : {}), ...(kind ? { kind } : {}) },
            orderBy: { createdAt: 'asc' },
            take: 100,
            include: { user: { select: { id: true, email: true, fullName: true } } },
        });
        return rows.map((row) => ({ ...toView(row), user: row.user }));
    }
    async update(actor, id, status, adminNote) {
        const row = await this.prisma.supportMessage.findUnique({ where: { id }, select: { id: true } });
        if (!row)
            throw new ApiError(404, 'message_not_found', 'Message not found.');
        await this.prisma.supportMessage.update({
            where: { id },
            data: {
                status,
                adminNote: adminNote ?? null,
                handledById: actor.id,
                handledAt: status === 'open' ? null : new Date(),
            },
        });
        await this.audit.record(actor, { action: 'support.updated', targetType: 'support_message', targetId: id, details: { status } });
    }
};
SupportService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService,
        AuditService])
], SupportService);
export { SupportService };
//# sourceMappingURL=support.service.js.map