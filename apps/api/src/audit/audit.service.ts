import { Injectable } from '@nestjs/common';
import type { AuditEventView } from '@where2open/contracts';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface AuditActor {
  id: string;
  email: string;
}

export interface AuditEntry {
  action: string;
  targetType?: string;
  targetId?: string;
  details?: Prisma.InputJsonObject;
}

/**
 * Append-only record of admin actions. Details hold ids and short codes only, never emails, messages or secrets,
 * so deleting an account does not leave personal data behind in this table.
 */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(actor: AuditActor | null, entry: AuditEntry): Promise<void> {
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

  async list(options: { action?: string; before?: Date; limit: number }): Promise<AuditEventView[]> {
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
      details: row.details as Record<string, unknown>,
      createdAt: row.createdAt.toISOString(),
    }));
  }
}
