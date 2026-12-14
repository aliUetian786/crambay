import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { Resend } from 'resend';
import { APP_NAME } from '@nootloop/shared';
import { env } from '../config/env';

interface MailMessage {
  to: string;
  subject: string;
  heading: string;
  body: string;
  cta?: { label: string; url: string };
}

/**
 * Transactional email via Resend. Without RESEND_API_KEY (local dev) mails are logged instead.
 * Sending never throws: a failed email must not fail the request that triggered it.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly resend = env().RESEND_API_KEY ? new Resend(env().RESEND_API_KEY) : null;

  async send(msg: MailMessage): Promise<void> {
    if (!this.resend) {
      this.logger.log(`[DEV EMAIL] to=${msg.to} subject="${msg.subject}"\n${msg.body}${msg.cta ? `\n${msg.cta.label}: ${msg.cta.url}` : ''}`);
      return;
    }
    try {
      const { error } = await this.resend.emails.send({
        from: env().MAIL_FROM,
        to: msg.to,
        subject: msg.subject,
        html: this.render(msg),
        text: `${msg.heading}\n\n${msg.body}${msg.cta ? `\n\n${msg.cta.label}: ${msg.cta.url}` : ''}`,
      });
      if (error) this.logger.warn(`Email to ${msg.to} failed: ${error.message}`);
    } catch (e) {
      this.logger.warn(`Email to ${msg.to} failed: ${(e as Error).message}`);
    }
  }

  sendVerification(to: string, name: string, token: string) {
    const url = `${env().WEB_URL}/verify-email?token=${encodeURIComponent(token)}`;
    return this.send({
      to,
      subject: `Verify your ${APP_NAME} email`,
      heading: `Welcome to ${APP_NAME}, ${name}!`,
      body: 'Confirm your email address to start buying and selling notes. This link expires in 24 hours.',
      cta: { label: 'Verify email', url },
    });
  }

  private render(msg: MailMessage) {
    const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
    const cta = msg.cta
      ? `<p style="margin:28px 0"><a href="${esc(msg.cta.url)}" style="background:#4f46e5;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:600">${esc(msg.cta.label)}</a></p>`
      : '';
    return `<!doctype html><html><body style="margin:0;background:#f5f5f7;font-family:-apple-system,Segoe UI,Roboto,sans-serif">
<div style="max-width:520px;margin:32px auto;background:#fff;border-radius:16px;padding:32px;color:#18181b">
<div style="font-weight:800;font-size:20px;color:#4f46e5">${APP_NAME}</div>
<h1 style="font-size:20px;margin:20px 0 8px">${esc(msg.heading)}</h1>
<p style="line-height:1.6;color:#3f3f46">${esc(msg.body)}</p>${cta}
<p style="font-size:12px;color:#a1a1aa">You received this email because you have a ${APP_NAME} account.</p>
</div></body></html>`;
  }
}

@Global()
@Module({ providers: [MailService], exports: [MailService] })
export class MailModule {}
