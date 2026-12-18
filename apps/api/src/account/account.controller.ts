import { Body, Controller, Get, HttpCode, Post, Res } from '@nestjs/common';
import { deleteAccountSchema } from '@where2open/contracts';
import type { Response } from 'express';
import { RateLimit } from '../common/rate-limit.guard.js';
import { parseOrThrow } from '../common/zod.js';
import { assertNotDemo } from '../identity/demo-lock.js';
import type { AuthContext } from '../identity/identity.service.js';
import { Auth, Authenticated, SESSION_COOKIE } from '../identity/session.guard.js';
import { AccountService } from './account.service.js';

@Controller('me')
export class AccountController {
  constructor(private readonly account: AccountService) {}

  @Get('export')
  @Authenticated()
  @RateLimit('auth')
  async export(@Auth() auth: AuthContext, @Res({ passthrough: true }) res: Response) {
    res.setHeader('Content-Disposition', 'attachment; filename="where2open-my-data.json"');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return this.account.export(auth.user.id);
  }

  @Post('delete')
  @Authenticated()
  @RateLimit('auth')
  @HttpCode(204)
  async delete(@Auth() auth: AuthContext, @Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    assertNotDemo(auth.user);
    const { password } = parseOrThrow(deleteAccountSchema, body);
    await this.account.deleteAccount(auth.user.id, password);
    res.clearCookie(SESSION_COOKIE, { path: '/' });
  }
}
