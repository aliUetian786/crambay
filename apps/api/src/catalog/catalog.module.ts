import { Controller, Get, Global, Module, Query } from '@nestjs/common';
import { MAX_PREVIEW_PAGES } from '@noteloop/shared';
import { Public } from '../common/decorators';
import { EdgeCache } from '../common/edge-cache';
import { SettingsService } from '../settings/settings.service';
import { CatalogService } from './catalog.service';

/** Public lookup data used by sign-up forms and browse filters. */
@Controller('catalog')
@Public()
// Same for everyone and rarely edited: the CDN answers for 2 minutes, then refreshes in the background.
@EdgeCache({ fresh: 120, stale: 86_400 })
export class CatalogController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly settings: SettingsService,
  ) {}

  @Get('universities')
  universities() {
    return this.catalog.universities();
  }

  @Get('departments')
  departments(@Query('universityId') universityId?: string) {
    return this.catalog.departments(universityId);
  }

  @Get('subjects')
  subjects(@Query('departmentId') departmentId?: string) {
    return this.catalog.subjects(departmentId);
  }

  @Get('featured-subjects')
  featured() {
    return this.catalog.featuredSubjects();
  }

  /** Non-sensitive app config the clients need (e.g. upload form defaults). */
  @Get('config')
  async config() {
    return { defaultPreviewPages: await this.settings.defaultPreviewPages(), maxPreviewPages: MAX_PREVIEW_PAGES };
  }
}

@Global()
@Module({ controllers: [CatalogController], providers: [CatalogService], exports: [CatalogService] })
export class CatalogModule {}
