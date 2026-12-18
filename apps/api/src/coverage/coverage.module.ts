import { Module } from '@nestjs/common';
import { CandidatesRepository } from '../candidates/candidates.repository.js';
import { CandidatesService } from '../candidates/candidates.service.js';
import { IdentityModule } from '../identity/identity.module.js';
import { SpatialModule } from '../spatial/spatial.module.js';
import { CoverageController } from './coverage.controller.js';
import { CoverageRepository } from './coverage.repository.js';
import { CoverageService } from './coverage.service.js';
import { WaitlistService } from './waitlist.service.js';

@Module({
  imports: [IdentityModule, SpatialModule],
  controllers: [CoverageController],
  providers: [CoverageRepository, CoverageService, CandidatesRepository, CandidatesService, WaitlistService],
  exports: [CoverageService, CandidatesService],
})
export class CoverageModule {}
