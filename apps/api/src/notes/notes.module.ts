import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Module,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import {
  browseNotesSchema,
  BrowseNotesQuery,
  createNoteFromUploadSchema,
  CreateNoteFromUploadInput,
  createNoteSchema,
  CreateNoteInput,
  updateNoteSchema,
  UpdateNoteInput,
} from '@noteloop/shared';
import { ActivityService } from '../activity/activity.service';
import type { AuthUser } from '../common/auth-user';
import { CurrentUser, OptionalUser, Public, RequireVerified, Roles } from '../common/decorators';
import { EdgeCache } from '../common/edge-cache';
import { NOTE_UPLOAD_LIMIT } from '../common/files';
import { ZodPipe } from '../common/zod.pipe';
import { NotesService } from './notes.service';
import { PdfService } from './pdf.service';

/** Public catalogue + protected viewer sessions. */
@Controller('notes')
export class NotesController {
  constructor(private readonly notes: NotesService) {}

  // Public lists change only when notes are approved/edited: anonymous visitors get them from the CDN.
  @Public()
  @EdgeCache({ fresh: 30, stale: 600 })
  @Get()
  browse(@Query(new ZodPipe(browseNotesSchema)) q: BrowseNotesQuery) {
    return this.notes.browse(q);
  }

  @Public()
  @EdgeCache({ fresh: 30, stale: 600 })
  @Get('home')
  home(@OptionalUser() user?: AuthUser) {
    return this.notes.home(user);
  }

  /** Only the personalised "for you" list, so the web can take the shared home feeds from the CDN. */
  @Get('for-you')
  forYou(@CurrentUser() user: AuthUser) {
    return this.notes.forYou(user);
  }

  @Public()
  @EdgeCache({ fresh: 30, stale: 600 })
  @Get(':id')
  detail(@Param('id') id: string, @OptionalUser() user?: AuthUser) {
    return this.notes.detail(id, user);
  }

  /** Returns a short-lived, access-checked URL for the in-app viewer (preview or full). */
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get(':id/viewer')
  viewer(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.notes.viewerSession(id, user);
  }
}

@Controller('viewer')
export class ViewerController {
  constructor(private readonly notes: NotesService) {}

  /** @Public so the guard doesn't reject; NotesService.stream enforces Bearer + signed token itself. */
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get('stream/:token')
  async stream(@Param('token') token: string, @OptionalUser() user: AuthUser | undefined, @Res() res: Response) {
    const bytes = await this.notes.stream(token, user);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline; filename="noteloop-protected.pdf"');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Content-Length', String(bytes.byteLength));
    res.end(Buffer.from(bytes));
  }
}

@Controller('seller')
@Roles('SELLER')
export class SellerController {
  constructor(
    private readonly notes: NotesService,
    private readonly activity: ActivityService,
  ) {}

  @Get('notes')
  mine(@CurrentUser() user: AuthUser) {
    return this.notes.mine(user.id);
  }

  @Get('notes/:id')
  one(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.notes.mineOne(user.id, id);
  }

  /** Step 1 of a direct upload: a one-time storage URL the app PUTs the PDF to (skips this function). */
  @RequireVerified()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('notes/upload-url')
  uploadUrl(@CurrentUser() user: AuthUser) {
    return this.notes.uploadTarget(user);
  }

  /** Step 2 of a direct upload: check the uploaded PDF and create the note. */
  @RequireVerified()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('notes/from-upload')
  createFromUpload(@CurrentUser() user: AuthUser, @Body(new ZodPipe(createNoteFromUploadSchema)) body: CreateNoteFromUploadInput) {
    return this.notes.createFromUpload(user, body);
  }

  /** Upload through the API (multipart). Used with local storage; on Vercel bodies over 4.5 MB are refused. */
  @RequireVerified()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('notes')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: NOTE_UPLOAD_LIMIT } }))
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodPipe(createNoteSchema)) body: CreateNoteInput,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.notes.create(user, body, file);
  }

  @Patch('notes/:id')
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body(new ZodPipe(updateNoteSchema)) body: UpdateNoteInput) {
    return this.notes.update(user, id, body);
  }

  @Delete('notes/:id')
  @HttpCode(204)
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.notes.remove(user, id);
  }

  @Get('stats')
  stats(@CurrentUser() user: AuthUser) {
    return this.notes.sellerStats(user);
  }

  @Get('history')
  history(@CurrentUser() user: AuthUser) {
    return this.activity.forUser(user.id);
  }
}

@Module({
  controllers: [NotesController, ViewerController, SellerController],
  providers: [NotesService, PdfService],
  exports: [NotesService, PdfService],
})
export class NotesModule {}
