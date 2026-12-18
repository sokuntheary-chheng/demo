import { Injectable } from '@nestjs/common';
import { COMING_SOON_CITIES } from '@where2open/contracts';
import { ApiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class WaitlistService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string): Promise<string[]> {
    const rows = await this.prisma.waitlistRequest.findMany({ where: { userId }, select: { cityCode: true }, orderBy: { createdAt: 'asc' } });
    return rows.map((r) => r.cityCode);
  }

  async join(userId: string, cityCode: string): Promise<string[]> {
    await this.prisma.waitlistRequest.upsert({
      where: { userId_cityCode: { userId, cityCode } },
      create: { userId, cityCode },
      update: {},
    });
    return this.list(userId);
  }

  async leave(userId: string, cityCode: string): Promise<void> {
    if (!COMING_SOON_CITIES.some((c) => c.code === cityCode)) throw new ApiError(404, 'city_not_found', 'Unknown city.');
    await this.prisma.waitlistRequest.deleteMany({ where: { userId, cityCode } });
  }
}
