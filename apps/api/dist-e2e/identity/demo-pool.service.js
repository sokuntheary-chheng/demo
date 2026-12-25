var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var DemoPoolService_1;
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiError } from '../common/api-error.js';
import { positiveInt } from '../common/env.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { eraseDemoData } from './demo-erase.js';
import { issueToken } from './tokens.js';
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const SWEEP_MS = 10 * 60 * 1000;
const CLOSING_GRACE_SECONDS = 20;
let DemoPoolService = DemoPoolService_1 = class DemoPoolService {
    prisma;
    config;
    logger = new Logger(DemoPoolService_1.name);
    timer;
    constructor(prisma, config) {
        this.prisma = prisma;
        this.config = config;
    }
    enabled() {
        return this.config.get('DEMO_MODE') === 'true';
    }
    idleMinutes() {
        return positiveInt(this.config.get('DEMO_IDLE_MINUTES'), 30);
    }
    sessionTtlMs() {
        const minutes = positiveInt(this.config.get('DEMO_SESSION_MINUTES'), 0);
        return minutes > 0 ? minutes * MINUTE_MS : positiveInt(this.config.get('DEMO_SESSION_HOURS'), 1) * HOUR_MS;
    }
    awaySeconds() {
        return positiveInt(this.config.get('DEMO_AWAY_MINUTES'), 5) * 60;
    }
    scope() {
        const domain = this.config.get('DEMO_EMAIL_DOMAIN')?.trim();
        return domain ? Prisma.sql `AND u.email LIKE ${`%@${domain}`}` : Prisma.empty;
    }
    onApplicationBootstrap() {
        if (!this.enabled() || this.config.get('RUN_WORKER_ENABLED') === 'false')
            return;
        this.timer = setInterval(() => void this.sweep().catch((e) => this.logger.warn(`Demo sweep failed: ${String(e)}`)), SWEEP_MS);
        this.logger.log(`Demo pool on: idle after ${this.idleMinutes()} min`);
    }
    onModuleDestroy() {
        if (this.timer)
            clearInterval(this.timer);
    }
    free(idle) {
        return Prisma.sql `NOT EXISTS (
      SELECT 1 FROM sessions s
       WHERE s.user_id = u.id AND s.revoked_at IS NULL AND s.expires_at > now()
         AND s.last_seen_at > now() - make_interval(mins => ${idle}::int))`;
    }
    async available() {
        const rows = await this.prisma.$queryRaw `
      SELECT split_part(u.email, '@', 1) AS slot, u.email AS email, ${this.free(this.idleMinutes())} AS free FROM users u
       WHERE u.is_demo AND u.is_active AND u.deleted_at IS NULL ${this.scope()}
       ORDER BY u.email`;
        return { accounts: rows.filter((r) => r.free).map(({ slot, email }) => ({ slot, email })), total: rows.length };
    }
    async claim(client, account) {
        const idle = this.idleMinutes();
        const ttlMs = this.sessionTtlMs();
        const scope = this.scope();
        const named = account ? Prisma.sql `AND split_part(u.email, '@', 1) = ${account}` : Prisma.empty;
        const claimed = await this.prisma.$transaction(async (tx) => {
            const rows = await tx.$queryRaw `
        SELECT u.id::text AS id FROM users u
         WHERE u.is_demo AND u.is_active AND u.deleted_at IS NULL ${scope} ${named}
           AND ${this.free(idle)}
         ORDER BY EXISTS (SELECT 1 FROM sessions s WHERE s.user_id = u.id), random()
         LIMIT 1
         FOR UPDATE OF u SKIP LOCKED`;
            const userId = rows[0]?.id;
            if (!userId)
                return null;
            await this.erase(tx, userId);
            const { token, hash } = issueToken();
            await tx.session.create({
                data: {
                    userId,
                    tokenHash: hash,
                    ip: client.ip?.slice(0, 64) ?? null,
                    userAgent: client.userAgent?.slice(0, 300) ?? null,
                    expiresAt: new Date(Date.now() + ttlMs),
                },
            });
            return { token, userId, ttlMs };
        });
        if (!claimed && account) {
            throw new ApiError(409, 'demo_taken', 'That demo account was just taken. Choose another one.');
        }
        if (!claimed) {
            throw new ApiError(503, 'demo_busy', 'All demo accounts are in use right now. Try again in a few minutes.');
        }
        return claimed;
    }
    async leave(sessionId, reason) {
        const seconds = reason === 'closing' ? CLOSING_GRACE_SECONDS : this.awaySeconds();
        await this.prisma.$executeRaw `
      UPDATE sessions SET expires_at = LEAST(expires_at, now() + make_interval(secs => ${seconds}::int))
       WHERE id = ${sessionId}::uuid AND revoked_at IS NULL`;
    }
    async stay(sessionId) {
        const seconds = Math.round(this.sessionTtlMs() / 1000);
        await this.prisma.$executeRaw `
      UPDATE sessions SET expires_at = created_at + make_interval(secs => ${seconds}::int)
       WHERE id = ${sessionId}::uuid AND revoked_at IS NULL AND expires_at > now()`;
    }
    async sweep() {
        const idle = this.idleMinutes();
        const scope = this.scope();
        const rows = await this.prisma.$queryRaw `
      SELECT u.id::text AS id FROM users u
       WHERE u.is_demo ${scope}
         AND ${this.free(idle)}
         AND (EXISTS (SELECT 1 FROM sessions s WHERE s.user_id = u.id)
           OR EXISTS (SELECT 1 FROM business_profiles b WHERE b.user_id = u.id)
           OR EXISTS (SELECT 1 FROM usage_records r WHERE r.user_id = u.id)
           OR EXISTS (SELECT 1 FROM notifications n WHERE n.user_id = u.id)
           OR EXISTS (SELECT 1 FROM support_messages m WHERE m.user_id = u.id))`;
        let erased = 0;
        for (const { id } of rows) {
            const done = await this.prisma.$transaction(async (tx) => {
                const locked = await tx.$queryRaw `
          SELECT u.id::text AS id FROM users u
           WHERE u.id = ${id}::uuid AND u.is_demo ${scope}
             AND ${this.free(idle)}
           FOR UPDATE OF u SKIP LOCKED`;
                if (locked.length === 0)
                    return false;
                await this.erase(tx, id);
                return true;
            });
            if (done)
                erased++;
        }
        if (erased > 0)
            this.logger.log(`Erased the data of ${erased} idle demo account(s)`);
        return erased;
    }
    erase(tx, userId) {
        return eraseDemoData(tx, userId);
    }
};
DemoPoolService = DemoPoolService_1 = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService,
        ConfigService])
], DemoPoolService);
export { DemoPoolService };
//# sourceMappingURL=demo-pool.service.js.map