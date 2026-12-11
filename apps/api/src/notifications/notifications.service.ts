import { Injectable } from '@nestjs/common';
import type { NotificationType, NotificationView } from '@where2open/contracts';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  /** A repeated dedupeKey for the same user is ignored, so one event never notifies twice. */
  async create(
    userId: string,
    type: NotificationType,
    data: Record<string, unknown> = {},
    options: { runId?: string; dedupeKey?: string } = {},
  ): Promise<void> {
    await this.prisma.notification.createMany({
      data: [{ userId, type, data: data as Prisma.InputJsonValue, runId: options.runId ?? null, dedupeKey: options.dedupeKey ?? null }],
      skipDuplicates: true,
    });
  }

  async list(userId: string): Promise<{ items: NotificationView[]; unread: number }> {
    const [rows, unread] = await Promise.all([
      this.prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 50 }),
      this.prisma.notification.count({ where: { userId, readAt: null } }),
    ]);
    return {
      unread,
      items: rows.map((n) => ({
        id: n.id,
        type: n.type as NotificationType,
        runId: n.runId,
        data: n.data as Record<string, unknown>,
        read: n.readAt !== null,
        createdAt: n.createdAt.toISOString(),
      })),
    };
  }

  async unread(userId: string): Promise<number> {
    return this.prisma.notification.count({ where: { userId, readAt: null } });
  }

  /** Marks the given notifications read, or every unread one when no ids are given. Scoped to the user. */
  async markRead(userId: string, ids?: string[]): Promise<void> {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null, ...(ids ? { id: { in: ids } } : {}) },
      data: { readAt: new Date() },
    });
  }
}
