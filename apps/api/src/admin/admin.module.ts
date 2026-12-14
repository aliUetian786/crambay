import { Body, Controller, Delete, Get, HttpCode, Module, Param, Patch, Post, Put, Query } from '@nestjs/common';
import {
  accessGrantSchema,
  AccessGrantInput,
  adminListNotesSchema,
  adminListPurchasesSchema,
  adminListUsersSchema,
  adminUpdateNoteSchema,
  AdminUpdateNoteInput,
  adminUpdateUserSchema,
  AdminUpdateUserInput,
  catalogNameSchema,
  createDepartmentSchema,
  createSubjectSchema,
  createUniversitySchema,
  rejectSchema,
  RejectInput,
  updateSettingsSchema,
  UpdateSettingsInput,
} from '@noteloop/shared';
import type { z } from 'zod';
import { AuthModule } from '../auth/auth.module';
import type { AuthUser } from '../common/auth-user';
import { CurrentUser, Roles } from '../common/decorators';
import { DevicesService } from '../devices/devices.service';
import { ZodPipe } from '../common/zod.pipe';
import { PurchasesModule } from '../purchases/purchases.module';
import { PurchasesService } from '../purchases/purchases.service';
import { SettingsService } from '../settings/settings.service';
import { AdminService } from './admin.service';

@Controller('admin')
@Roles('ADMIN')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly purchases: PurchasesService,
    private readonly settings: SettingsService,
    private readonly devices: DevicesService,
  ) {}

  @Get('stats')
  stats() {
    return this.admin.stats();
  }

  // ---------- users
  @Get('users')
  users(@Query(new ZodPipe(adminListUsersSchema)) q: z.infer<typeof adminListUsersSchema>) {
    return this.admin.listUsers(q);
  }

  @Get('users/:id')
  user(@Param('id') id: string) {
    return this.admin.getUser(id);
  }

  @Patch('users/:id')
  updateUser(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body(new ZodPipe(adminUpdateUserSchema)) body: AdminUpdateUserInput) {
    return this.admin.updateUser(me, id, body);
  }

  @Get('users/:id/devices')
  userDevices(@Param('id') id: string) {
    return this.devices.list(id, null);
  }

  @Post('users/:id/devices/reset')
  @HttpCode(200)
  resetDevices(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    return this.admin.resetDevices(me, id);
  }

  @Delete('users/:id')
  @HttpCode(204)
  deleteUser(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    return this.admin.deleteUser(me, id);
  }

  // ---------- notes
  @Get('notes')
  notes(@Query(new ZodPipe(adminListNotesSchema)) q: z.infer<typeof adminListNotesSchema>) {
    return this.admin.listNotes(q);
  }

  @Get('notes/:id')
  note(@Param('id') id: string) {
    return this.admin.getNote(id);
  }

  @Patch('notes/:id')
  updateNote(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body(new ZodPipe(adminUpdateNoteSchema)) body: AdminUpdateNoteInput) {
    return this.admin.updateNote(me, id, body);
  }

  @Post('notes/:id/approve')
  @HttpCode(200)
  approveNote(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    return this.admin.reviewNote(me, id, 'APPROVED');
  }

  @Post('notes/:id/reject')
  @HttpCode(200)
  rejectNote(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body(new ZodPipe(rejectSchema)) body: RejectInput) {
    return this.admin.reviewNote(me, id, 'REJECTED', body);
  }

  @Delete('notes/:id')
  @HttpCode(204)
  deleteNote(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    return this.admin.deleteNote(me, id);
  }

  // ---------- payments & access
  @Get('purchases')
  listPurchases(@Query(new ZodPipe(adminListPurchasesSchema)) q: z.infer<typeof adminListPurchasesSchema>) {
    return this.purchases.adminList(q);
  }

  @Post('purchases/:id/approve')
  @HttpCode(200)
  approve(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body(new ZodPipe(accessGrantSchema)) body: AccessGrantInput) {
    return this.purchases.approve(me, id, body);
  }

  @Post('purchases/:id/reject')
  @HttpCode(200)
  reject(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body(new ZodPipe(rejectSchema)) body: RejectInput) {
    return this.purchases.reject(me, id, body);
  }

  @Post('purchases/:id/extend')
  @HttpCode(200)
  extend(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body(new ZodPipe(accessGrantSchema)) body: AccessGrantInput) {
    return this.purchases.extend(me, id, body);
  }

  @Post('purchases/:id/revoke')
  @HttpCode(200)
  revoke(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    return this.purchases.revoke(me, id);
  }

  // ---------- settings
  @Get('settings')
  getSettings() {
    return this.settings.getAll();
  }

  @Put('settings')
  updateSettings(@Body(new ZodPipe(updateSettingsSchema)) body: UpdateSettingsInput) {
    return this.settings.update(body);
  }

  // ---------- catalog (universities -> departments -> subjects)
  @Post('universities')
  createUniversity(@Body(new ZodPipe(createUniversitySchema)) b: z.infer<typeof createUniversitySchema>) {
    return this.admin.createUniversity(b.name, b.emailDomains);
  }

  @Patch('universities/:id')
  updateUniversity(@Param('id') id: string, @Body(new ZodPipe(createUniversitySchema)) b: z.infer<typeof createUniversitySchema>) {
    return this.admin.updateUniversity(id, b.name, b.emailDomains);
  }

  @Delete('universities/:id')
  @HttpCode(204)
  async deleteUniversity(@Param('id') id: string) {
    await this.admin.deleteUniversity(id);
  }

  @Post('departments')
  createDepartment(@Body(new ZodPipe(createDepartmentSchema)) b: z.infer<typeof createDepartmentSchema>) {
    return this.admin.createDepartment(b.universityId, b.name);
  }

  @Patch('departments/:id')
  updateDepartment(@Param('id') id: string, @Body(new ZodPipe(catalogNameSchema)) b: z.infer<typeof catalogNameSchema>) {
    return this.admin.updateDepartment(id, b.name);
  }

  @Delete('departments/:id')
  @HttpCode(204)
  async deleteDepartment(@Param('id') id: string) {
    await this.admin.deleteDepartment(id);
  }

  @Post('subjects')
  createSubject(@Body(new ZodPipe(createSubjectSchema)) b: z.infer<typeof createSubjectSchema>) {
    return this.admin.createSubject(b.departmentId, b.name, b.code);
  }

  @Patch('subjects/:id')
  updateSubject(@Param('id') id: string, @Body(new ZodPipe(createSubjectSchema.omit({ departmentId: true }))) b: { name: string; code?: string }) {
    return this.admin.updateSubject(id, b.name, b.code);
  }

  @Delete('subjects/:id')
  @HttpCode(204)
  async deleteSubject(@Param('id') id: string) {
    await this.admin.deleteSubject(id);
  }
}

@Module({
  imports: [AuthModule, PurchasesModule],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
