import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { markReadSchema } from '@where2open/contracts';
import { parseOrThrow } from '../common/zod.js';
import type { AuthContext } from '../identity/identity.service.js';
import { Auth, Authenticated } from '../identity/session.guard.js';
import { NotificationsService } from './notifications.service.js';

@Controller('me/notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @Authenticated()
  list(@Auth() auth: AuthContext) {
    return this.notifications.list(auth.user.id);
  }

  @Get('unread-count')
  @Authenticated()
  async unread(@Auth() auth: AuthContext) {
    return { unread: await this.notifications.unread(auth.user.id) };
  }

  @Post('read')
  @Authenticated()
  @HttpCode(204)
  async read(@Auth() auth: AuthContext, @Body() body: unknown) {
    await this.notifications.markRead(auth.user.id, parseOrThrow(markReadSchema, body ?? {}).ids);
  }
}
