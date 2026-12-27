import { Injectable } from '@nestjs/common';
import type {
  AdminSupportMessageView,
  CreateSupportMessage,
  SupportKind,
  SupportMessageView,
  SupportStatus,
} from '@where2open/contracts';
import { AuditService, type AuditActor } from '../audit/audit.service.js';
import { ApiError } from '../common/api-error.js';
import { KeyedLock } from '../common/gate.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const DAILY_LIMIT = 10;

type Row = Prisma.SupportMessageGetPayload<Record<string, never>>;

function toView(row: Row): SupportMessageView {
  return {
    id: row.id,
    kind: row.kind as SupportKind,
    subject: row.subject,
    message: row.message,
    rating: row.rating,
    context: row.context as Record<string, unknown>,
    status: row.status as SupportStatus,
    adminNote: row.adminNote,
    createdAt: row.createdAt.toISOString(),
    handledAt: row.handledAt?.toISOString() ?? null,
  };
}

@Injectable()
export class SupportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private readonly sending = new KeyedLock();

  create(userId: string, input: CreateSupportMessage): Promise<SupportMessageView> {
    return this.sending.run(userId, () => this.send(userId, input));
  }

  private async send(userId: string, input: CreateSupportMessage): Promise<SupportMessageView> {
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

  async listMine(userId: string): Promise<SupportMessageView[]> {
    const rows = await this.prisma.supportMessage.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return rows.map(toView);
  }

  async listForAdmin(status?: SupportStatus, kind?: SupportKind): Promise<AdminSupportMessageView[]> {
    const rows = await this.prisma.supportMessage.findMany({
      where: { ...(status ? { status } : {}), ...(kind ? { kind } : {}) },
      orderBy: { createdAt: 'asc' },
      take: 100,
      include: { user: { select: { id: true, email: true, fullName: true } } },
    });
    return rows.map((row) => ({ ...toView(row), user: row.user }));
  }

  async update(actor: AuditActor, id: string, status: SupportStatus, adminNote?: string): Promise<void> {
    const row = await this.prisma.supportMessage.findUnique({ where: { id }, select: { id: true } });
    if (!row) throw new ApiError(404, 'message_not_found', 'Message not found.');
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
}
