import { Controller, Get, Param, Query } from '@nestjs/common';
import { z } from 'zod';
import { RateLimit } from '../common/rate-limit.guard.js';
import { parseOrThrow } from '../common/zod.js';
import { Authenticated } from '../identity/session.guard.js';
import { AreasService, type AreaQuery } from './areas.service.js';

const COVERAGE = ['High', 'Medium', 'Low'] as const;
const SORTS = ['name', 'population', 'density', 'places', 'placesPer10k', 'roadKm', 'gap'] as const;

const csv = (raw: string | undefined): string[] | undefined => (raw ? raw.split(',').map((s) => s.trim()).filter(Boolean) : undefined);

const querySchema = z
  .object({
    khan: z.string().max(60).optional(),
    coverage: z.string().max(40).optional(),
    sort: z.enum(SORTS).default('name'),
    order: z.enum(['asc', 'desc']).optional(),
    businessType: z.string().max(100).optional(),
    subcategories: z.string().max(300).optional(),
  })
  .superRefine((q, ctx) => {
    const bad = csv(q.coverage)?.filter((c) => !(COVERAGE as readonly string[]).includes(c));
    if (bad?.length) ctx.addIssue({ code: 'custom', path: ['coverage'], message: `coverage must be ${COVERAGE.join(', ')} (comma separated).` });
    if (q.sort === 'gap' && !q.businessType && !q.subcategories) {
      ctx.addIssue({ code: 'custom', path: ['sort'], message: 'sort=gap needs businessType or subcategories.' });
    }
  });

const detailSchema = z.object({ businessType: z.string().max(100).optional(), subcategories: z.string().max(300).optional() });
const codeSchema = z.string().min(1).max(20);

function toQuery(q: z.infer<typeof querySchema>): AreaQuery {
  return { khan: q.khan, coverage: csv(q.coverage), sort: q.sort, order: q.order, businessType: q.businessType, subcategories: csv(q.subcategories) };
}

@Controller()
export class AreasController {
  constructor(private readonly areas: AreasService) {}

  @Get('sangkats')
  @Authenticated()
  @RateLimit('analyses')
  list(@Query() query: unknown) {
    return this.areas.listSangkats(toQuery(parseOrThrow(querySchema, query)));
  }

  @Get('sangkats/:pcode')
  @Authenticated()
  @RateLimit('analyses')
  one(@Param('pcode') pcode: string, @Query() query: unknown) {
    const q = parseOrThrow(detailSchema, query);
    return this.areas.sangkat(parseOrThrow(codeSchema, pcode), { businessType: q.businessType, subcategories: csv(q.subcategories) });
  }

  @Get('khan-summaries')
  @Authenticated()
  @RateLimit('analyses')
  khans(@Query() query: unknown) {
    return this.areas.listKhans(toQuery(parseOrThrow(querySchema, query)));
  }
}
