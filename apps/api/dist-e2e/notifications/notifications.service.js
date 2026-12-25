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
import { isNotificationEnabled, resolveNotificationPreferences, } from '@where2open/contracts';
import { PrismaService } from '../prisma/prisma.service.js';
let NotificationsService = class NotificationsService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async preferences(userId) {
        const row = await this.prisma.userPreference.findUnique({
            where: { userId },
            select: { notificationPreferences: true },
        });
        return resolveNotificationPreferences(row?.notificationPreferences);
    }
    async setPreferences(userId, prefs) {
        const notificationPreferences = { inApp: prefs };
        await this.prisma.userPreference.upsert({
            where: { userId },
            create: { userId, notificationPreferences },
            update: { notificationPreferences },
        });
        return this.preferences(userId);
    }
    async create(userId, type, data = {}, options = {}) {
        if (!isNotificationEnabled(await this.preferences(userId), type))
            return;
        await this.prisma.notification.createMany({
            data: [{ userId, type, data: data, runId: options.runId ?? null, dedupeKey: options.dedupeKey ?? null }],
            skipDuplicates: true,
        });
    }
    async list(userId) {
        const [rows, unread] = await Promise.all([
            this.prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 50 }),
            this.prisma.notification.count({ where: { userId, readAt: null } }),
        ]);
        return {
            unread,
            items: rows.map((n) => ({
                id: n.id,
                type: n.type,
                runId: n.runId,
                data: n.data,
                read: n.readAt !== null,
                createdAt: n.createdAt.toISOString(),
            })),
        };
    }
    async unread(userId) {
        return this.prisma.notification.count({ where: { userId, readAt: null } });
    }
    async markRead(userId, ids) {
        await this.prisma.notification.updateMany({
            where: { userId, readAt: null, ...(ids ? { id: { in: ids } } : {}) },
            data: { readAt: new Date() },
        });
    }
};
NotificationsService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], NotificationsService);
export { NotificationsService };
//# sourceMappingURL=notifications.service.js.map