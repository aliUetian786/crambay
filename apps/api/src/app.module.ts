import { Controller, Get, Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AccessModule } from './access/access.service';
import { ActivityModule } from './activity/activity.service';
import { AdminModule } from './admin/admin.module';
import { AuthModule } from './auth/auth.module';
import { CatalogModule } from './catalog/catalog.module';
import { DevicesModule } from './devices/devices.service';
import { AuthGuard } from './common/auth.guard';
import { Public } from './common/decorators';
import { EdgeCacheInterceptor } from './common/edge-cache';
import { MailModule } from './mail/mail.service';
import { NotesModule } from './notes/notes.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PrismaModule } from './prisma/prisma.service';
import { PurchasesModule } from './purchases/purchases.module';
import { SettingsModule } from './settings/settings.service';
import { StorageModule } from './storage/storage.module';
import { UsersModule } from './users/users.module';

@Controller('health')
class HealthController {
  @Public()
  @Get()
  health() {
    return { ok: true, time: new Date().toISOString() };
  }
}

@Module({
  imports: [
    JwtModule.register({ global: true }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    PrismaModule,
    StorageModule,
    MailModule,
    SettingsModule,
    ActivityModule,
    NotificationsModule,
    AccessModule,
    CatalogModule,
    UsersModule,
    DevicesModule,
    AuthModule,
    NotesModule,
    PurchasesModule,
    AdminModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_INTERCEPTOR, useClass: EdgeCacheInterceptor },
  ],
})
export class AppModule {}
