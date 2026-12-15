import { BadRequestException, ConflictException, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import type { AuthResponse, CompleteProfileInput, LoginInput, RegisterInput } from '@noteloop/shared';
import { ActivityService } from '../activity/activity.service';
import { CatalogService } from '../catalog/catalog.service';
import { randomToken, sha256 } from '../common/crypto';
import { DeviceInfo, DevicesService, signedOut } from '../devices/devices.service';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { userInclude, UserMapper } from '../users/user.mapper';
import { EmailPolicyService } from './email-policy.service';
import { GoogleService } from './google.service';
import { TokensService } from './tokens.service';

const BCRYPT_ROUNDS = 12;
// Used to keep login timing similar whether or not the email exists.
const DUMMY_HASH = bcrypt.hashSync('noteloop-timing-dummy', BCRYPT_ROUNDS);
const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokensService,
    private readonly googleVerifier: GoogleService,
    private readonly catalog: CatalogService,
    private readonly emailPolicy: EmailPolicyService,
    private readonly mail: MailService,
    private readonly mapper: UserMapper,
    private readonly activity: ActivityService,
    private readonly devices: DevicesService,
  ) {}

  async register(input: RegisterInput, device: DeviceInfo): Promise<AuthResponse> {
    await this.emailPolicy.assertAllowed(input.email, input.universityId);
    await this.catalog.assertHierarchy(input.universityId, input.departmentId, input.subjectIds);
    const existing = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (existing) throw new ConflictException({ statusCode: 409, message: 'An account with this email already exists', errors: { email: ['Already registered'] } });

    const user = await this.prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash: await bcrypt.hash(input.password, BCRYPT_ROUNDS),
        authProvider: 'EMAIL',
        role: input.role,
        universityId: input.universityId,
        departmentId: input.departmentId,
        subjects: { create: input.subjectIds.map((subjectId) => ({ subjectId })) },
      },
    });
    await this.activity.log(user.id, 'ACCOUNT_CREATED', 'Created account with email');
    await this.sendVerification(user.id, user.email, user.name);
    return this.respond(user.id, { info: device });
  }

  async login(input: LoginInput, device: DeviceInfo): Promise<AuthResponse> {
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    const ok = await bcrypt.compare(input.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || user.deletedAt) throw new UnauthorizedException('Incorrect email or password');
    if (!user.passwordHash) throw new UnauthorizedException('This account uses Google sign-in. Use "Continue with Google".');
    if (!ok) throw new UnauthorizedException('Incorrect email or password');
    if (user.isBlocked) throw new ForbiddenException({ statusCode: 403, message: 'Your account has been blocked. Contact support.', code: 'BLOCKED' });
    return this.respond(user.id, { info: device });
  }

  /** Sign up or log in with a Google ID token. New users must then complete their profile. */
  async google(idToken: string, device: DeviceInfo): Promise<AuthResponse & { isNewUser: boolean }> {
    const g = await this.googleVerifier.verify(idToken);
    if (!g.emailVerified) throw new UnauthorizedException('Your Google email is not verified');

    let user = await this.prisma.user.findFirst({ where: { OR: [{ googleId: g.googleId }, { email: g.email }] } });
    let isNewUser = false;
    if (user?.deletedAt) throw new UnauthorizedException('This account has been deleted');
    if (user?.isBlocked) throw new ForbiddenException({ statusCode: 403, message: 'Your account has been blocked. Contact support.', code: 'BLOCKED' });

    if (!user) {
      await this.emailPolicy.assertAllowed(g.email, null);
      user = await this.prisma.user.create({
        data: { name: g.name, email: g.email, googleId: g.googleId, authProvider: 'GOOGLE', emailVerified: true },
      });
      isNewUser = true;
      await this.activity.log(user.id, 'ACCOUNT_CREATED', 'Created account with Google');
    } else if (!user.googleId || !user.emailVerified) {
      // Link Google to an existing email account (Google has verified the address).
      user = await this.prisma.user.update({ where: { id: user.id }, data: { googleId: g.googleId, emailVerified: true } });
    }
    return { ...(await this.respond(user.id, { info: device })), isNewUser };
  }

  async completeProfile(userId: string, deviceId: string | null, input: CompleteProfileInput) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.role === 'ADMIN') throw new BadRequestException('Admins do not need a profile');
    if (user.role && user.role !== input.role) {
      throw new BadRequestException('Your role is already set. Contact an admin to change it.');
    }
    await this.emailPolicy.assertAllowed(user.email, input.universityId);
    await this.catalog.assertHierarchy(input.universityId, input.departmentId, input.subjectIds);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { role: input.role, universityId: input.universityId, departmentId: input.departmentId },
      });
      await tx.userSubject.deleteMany({ where: { userId } });
      await tx.userSubject.createMany({ data: input.subjectIds.map((subjectId) => ({ userId, subjectId })) });
    });
    await this.activity.log(userId, 'PROFILE_COMPLETED', `Completed profile as ${input.role.toLowerCase()}`);
    // Role is embedded in the access token, so issue fresh tokens (same device).
    return this.respond(userId, { deviceId });
  }

  /**
   * Called on every page load of a logged-in user, so it is built for few round trips: validate the
   * token (1), then retire it, load the user with relations and check the device in parallel (1),
   * then issue the new tokens, mark the device as seen and build the profile in parallel (1).
   * The checks and their order are unchanged: the old token is always retired first.
   */
  async refresh(refreshToken: string, userAgent?: string): Promise<AuthResponse> {
    const row = await this.tokens.check(refreshToken);
    const [, user, deviceActive] = await Promise.all([
      this.tokens.markUsed(row.id),
      this.prisma.user.findUnique({ where: { id: row.userId }, include: userInclude }),
      row.deviceId ? this.devices.isActive(row.deviceId) : Promise.resolve(true),
    ]);
    if (!user || user.deletedAt) throw new UnauthorizedException('Account not found');
    if (user.isBlocked) throw new ForbiddenException({ statusCode: 403, message: 'Your account has been blocked', code: 'BLOCKED' });
    if (!deviceActive) throw signedOut();
    // Sessions from before an admin promotion/demotion: re-bind so the device rules always match the current role.
    if (!row.deviceId && user.role !== 'ADMIN') throw new UnauthorizedException({ statusCode: 401, message: 'Please log in again', code: 'REFRESH_INVALID' });

    const deviceId = user.role === 'ADMIN' ? null : row.deviceId;
    const [tokens, dto] = await Promise.all([
      this.tokens.issue(user, deviceId, userAgent),
      this.mapper.toDto(user),
      row.deviceId ? this.devices.touch(row.deviceId) : undefined,
    ]);
    return { user: dto, ...tokens };
  }

  /** Logging out on a device frees its slot (device limit), so another device can be used. */
  async logout(refreshToken: string | undefined, currentDeviceId?: string | null) {
    const deviceId = (refreshToken ? await this.tokens.revoke(refreshToken) : null) ?? currentDeviceId ?? null;
    if (deviceId) await this.devices.release(deviceId);
  }

  async verifyEmail(token: string) {
    const row = await this.prisma.emailVerificationToken.findUnique({ where: { tokenHash: sha256(token) } });
    if (!row || row.usedAt || row.expiresAt < new Date()) {
      throw new BadRequestException('This verification link is invalid or has expired');
    }
    await this.prisma.$transaction([
      this.prisma.emailVerificationToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
      this.prisma.user.update({ where: { id: row.userId }, data: { emailVerified: true } }),
    ]);
    return { verified: true };
  }

  async resendVerification(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.emailVerified) return { sent: false, alreadyVerified: true };
    const recent = await this.prisma.emailVerificationToken.count({
      where: { userId, createdAt: { gt: new Date(Date.now() - 60_000) } },
    });
    if (recent) throw new BadRequestException('Please wait a minute before requesting another email');
    await this.sendVerification(user.id, user.email, user.name);
    return { sent: true, alreadyVerified: false };
  }

  private async sendVerification(userId: string, email: string, name: string) {
    const token = randomToken(32);
    await this.prisma.emailVerificationToken.create({
      data: { userId, tokenHash: sha256(token), expiresAt: new Date(Date.now() + VERIFY_TTL_MS) },
    });
    await this.mail.sendVerification(email, name, token);
  }

  /** Issue tokens for an existing device ({ deviceId }) or register/refresh the calling device ({ info }). */
  private async respond(userId: string, device: { deviceId: string | null } | { info: DeviceInfo }, userAgent?: string): Promise<AuthResponse> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, include: userInclude });
    const deviceId = 'info' in device ? await this.devices.bind(user, device.info) : device.deviceId;
    const tokens = await this.tokens.issue(user, deviceId, 'info' in device ? device.info.userAgent : userAgent);
    return { user: await this.mapper.toDto(user), ...tokens };
  }
}
