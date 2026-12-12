import { Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { OAuth2Client } from 'google-auth-library';
import { env } from '../config/env';

export interface GoogleProfile {
  googleId: string;
  email: string;
  name: string;
  emailVerified: boolean;
}

/**
 * Verifies Google ID tokens coming from Google Sign-In on mobile (expo-auth-session)
 * and Google Identity Services on the web. The audience must be one of our client IDs.
 */
@Injectable()
export class GoogleService {
  private readonly client = new OAuth2Client();

  async verify(idToken: string): Promise<GoogleProfile> {
    const audiences = env().GOOGLE_CLIENT_IDS;
    if (!audiences.length) throw new ServiceUnavailableException('Google sign-in is not configured');
    try {
      const ticket = await this.client.verifyIdToken({ idToken, audience: audiences });
      const p = ticket.getPayload();
      if (!p?.sub || !p.email) throw new Error('missing claims');
      return {
        googleId: p.sub,
        email: p.email.toLowerCase(),
        name: p.name || p.email.split('@')[0],
        emailVerified: !!p.email_verified,
      };
    } catch {
      throw new UnauthorizedException('Google sign-in failed, please try again');
    }
  }
}
