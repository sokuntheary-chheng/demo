import { Body, Controller, Get, HttpCode, Post, Put } from '@nestjs/common';
import { markReadSchema, notificationPreferencesSchema } from '@where2open/contracts';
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

  @Get('preferences')
  @Authenticated()
  async preferences(@Auth() auth: AuthContext) {
    return { preferences: await this.notifications.preferences(auth.user.id) };
  }

  @Put('preferences')
  @Authenticated()
  async setPreferences(@Auth() auth: AuthContext, @Body() body: unknown) {
    const prefs = parseOrThrow(notificationPreferencesSchema, body);
    return { preferences: await this.notifications.setPreferences(auth.user.id, prefs) };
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
