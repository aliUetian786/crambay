import { Body, Controller, Get, HttpCode, Module, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import {
  AuthResponse,
  completeProfileSchema,
  CompleteProfileInput,
  googleAuthSchema,
  GoogleAuthInput,
  loginSchema,
  LoginInput,
  refreshSchema,
  registerSchema,
  RegisterInput,
  verifyEmailSchema,
} from '@nootloop/shared';
import type { z } from 'zod';
import type { AuthUser } from '../common/auth-user';
import { AllowIncompleteProfile, CurrentUser, OptionalUser, Public } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { env } from '../config/env';
import { deviceInfoFrom } from '../devices/devices.service';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';
import { EmailPolicyService } from './email-policy.service';
import { GoogleService } from './google.service';
import { TokensService } from './tokens.service';

const REFRESH_COOKIE = 'nl_refresh';
const COOKIE_PATH = '/api/auth';

/**
 * Web clients send `X-Client: web`: they get the refresh token as an httpOnly cookie only
 * (never readable by JS). Mobile clients get it in the body and keep it in SecureStore.
 */
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly users: UsersService,
  ) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('register')
  async register(@Body(new ZodPipe(registerSchema)) body: RegisterInput, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.send(await this.auth.register(body, deviceInfoFrom(req)), req, res);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(200)
  @Post('login')
  async login(@Body(new ZodPipe(loginSchema)) body: LoginInput, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.send(await this.auth.login(body, deviceInfoFrom(req)), req, res);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(200)
  @Post('google')
  async google(@Body(new ZodPipe(googleAuthSchema)) body: GoogleAuthInput, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const result = await this.auth.google(body.idToken, deviceInfoFrom(req));
    return { ...this.send(result, req, res), isNewUser: result.isNewUser };
  }

  @AllowIncompleteProfile()
  @HttpCode(200)
  @Post('complete-profile')
  async completeProfile(
    @CurrentUser() user: AuthUser,
    @Body(new ZodPipe(completeProfileSchema)) body: CompleteProfileInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.send(await this.auth.completeProfile(user.id, user.deviceId, body), req, res);
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @HttpCode(200)
  @Post('refresh')
  async refresh(@Body(new ZodPipe(refreshSchema)) body: z.infer<typeof refreshSchema>, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = body.refreshToken ?? req.cookies?.[REFRESH_COOKIE];
    if (!token) {
      res.status(401);
      return { statusCode: 401, message: 'Session expired, please log in again', code: 'REFRESH_INVALID' };
    }
    try {
      return this.send(await this.auth.refresh(token, req.headers['user-agent']), req, res);
    } catch (e) {
      res.clearCookie(REFRESH_COOKIE, { path: COOKIE_PATH });
      throw e;
    }
  }

  @Public()
  @HttpCode(204)
  @Post('logout')
  async logout(
    @Body(new ZodPipe(refreshSchema)) body: z.infer<typeof refreshSchema>,
    @OptionalUser() user: AuthUser | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.auth.logout(body.refreshToken ?? req.cookies?.[REFRESH_COOKIE], user?.deviceId);
    res.clearCookie(REFRESH_COOKIE, { path: COOKIE_PATH });
  }

  @Public()
  @HttpCode(200)
  @Post('verify-email')
  verifyEmail(@Body(new ZodPipe(verifyEmailSchema)) body: z.infer<typeof verifyEmailSchema>) {
    return this.auth.verifyEmail(body.token);
  }

  @AllowIncompleteProfile()
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @HttpCode(200)
  @Post('resend-verification')
  resend(@CurrentUser() user: AuthUser) {
    return this.auth.resendVerification(user.id);
  }

  @AllowIncompleteProfile()
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.users.me(user.id);
  }

  private send(result: AuthResponse, req: Request, res: Response): AuthResponse {
    const isWeb = (req.headers['x-client'] as string | undefined)?.toLowerCase() === 'web';
    if (!isWeb) return result;
    res.cookie(REFRESH_COOKIE, result.refreshToken, {
      httpOnly: true,
      secure: env().COOKIE_SECURE,
      sameSite: 'lax',
      path: COOKIE_PATH,
      maxAge: env().JWT_REFRESH_TTL_DAYS * 86_400_000,
    });
    return { ...result, refreshToken: '' };
  }
}

@Module({
  controllers: [AuthController],
  providers: [AuthService, TokensService, GoogleService, EmailPolicyService],
  exports: [TokensService],
})
export class AuthModule {}
