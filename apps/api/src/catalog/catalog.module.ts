import { Controller, Get, Global, Module, Query } from '@nestjs/common';
import { MAX_PREVIEW_PAGES } from '@nootloop/shared';
import { Public } from '../common/decorators';
import { SettingsService } from '../settings/settings.service';
import { CatalogService } from './catalog.service';

/** Public lookup data used by sign-up forms and browse filters. */
@Controller('catalog')
@Public()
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
