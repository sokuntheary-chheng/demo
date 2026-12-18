import { Controller, Get } from '@nestjs/common';
import type { AuthContext } from '../identity/identity.service.js';
import { Auth, Authenticated } from '../identity/session.guard.js';
import { SavedService } from './saved.service.js';

@Controller('me/saved')
export class SavedController {
  constructor(private readonly saved: SavedService) {}

  @Get()
  @Authenticated()
  async list(@Auth() auth: AuthContext) {
    return { items: await this.saved.list(auth.user.id) };
  }
}
