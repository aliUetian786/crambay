import { Body, Controller, Get, Global, HttpCode, Module, Patch, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { changePasswordSchema, updateProfileSchema, UpdateProfileInput } from '@nootloop/shared';
import type { z } from 'zod';
import type { AuthUser } from '../common/auth-user';
import { AllowIncompleteProfile, CurrentUser } from '../common/decorators';
import { IMAGE_UPLOAD_LIMIT } from '../common/files';
import { ZodPipe } from '../common/zod.pipe';
import { UserMapper } from './user.mapper';
import { UsersService } from './users.service';

@Controller('users/me')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @AllowIncompleteProfile()
  me(@CurrentUser() user: AuthUser) {
    return this.users.me(user.id);
  }

  @Patch()
  update(@CurrentUser() user: AuthUser, @Body(new ZodPipe(updateProfileSchema)) body: UpdateProfileInput) {
    return this.users.updateProfile(user.id, body);
  }

  @Post('avatar')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: IMAGE_UPLOAD_LIMIT } }))
  avatar(@CurrentUser() user: AuthUser, @UploadedFile() file: Express.Multer.File) {
    return this.users.setAvatar(user.id, file);
  }

  @Post('password')
  @HttpCode(204)
  async password(@CurrentUser() user: AuthUser, @Body(new ZodPipe(changePasswordSchema)) body: z.infer<typeof changePasswordSchema>) {
    await this.users.changePassword(user.id, body.currentPassword, body.newPassword);
  }
}

@Global()
@Module({
  controllers: [UsersController],
  providers: [UsersService, UserMapper],
  exports: [UsersService, UserMapper],
})
export class UsersModule {}
