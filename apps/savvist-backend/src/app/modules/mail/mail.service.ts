import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter | null = null;

  constructor(private readonly configService: ConfigService) {
    const host = this.configService.get<string>('mail.host');
    const port = this.configService.get<number>('mail.port');
    const secure = this.configService.get<boolean>('mail.secure');
    const user = this.configService.get<string>('mail.user');
    const pass = this.configService.get<string>('mail.pass');

    if (host) {
      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure,
        auth: user && pass ? { user, pass } : undefined,
      });
      this.logger.log(`SMTP transport configured with host ${host}:${port}`);
    } else {
      this.logger.warn('SMTP_HOST not configured. Emails will be logged to console.');
    }
  }

  async sendVerificationEmail(to: string, rawToken: string): Promise<void> {
    const appUrl = this.configService.get<string>('auth.appUrl') ?? 'http://localhost:4200';
    const verifyUrl = `${appUrl}/confirm-email?token=${rawToken}`;
    const from = this.configService.get<string>('mail.from') ?? 'Savvist <no-reply@savvist.local>';

    const subject = 'Confirm your Savvist account';
    const html = `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
        <h2>Welcome to Savvist!</h2>
        <p>Please confirm your email address by clicking the button below:</p>
        <p style="margin: 24px 0;">
          <a href="${verifyUrl}" style="background: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">Confirm Email</a>
        </p>
        <p>Or paste this link into your browser:</p>
        <p><a href="${verifyUrl}">${verifyUrl}</a></p>
        <p><small>This link expires in 24 hours.</small></p>
      </div>
    `;

    if (this.transporter) {
      await this.transporter.sendMail({ from, to, subject, html });
    } else {
      this.logger.log(`[DEV MAIL] To: ${to} | Subject: ${subject} | URL: ${verifyUrl}`);
    }
  }

  async sendPasswordResetEmail(to: string, rawToken: string): Promise<void> {
    const appUrl = this.configService.get<string>('auth.appUrl') ?? 'http://localhost:4200';
    const resetUrl = `${appUrl}/reset-password?token=${rawToken}`;
    const from = this.configService.get<string>('mail.from') ?? 'Savvist <no-reply@savvist.local>';

    const subject = 'Reset your Savvist password';
    const html = `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
        <h2>Password Reset Request</h2>
        <p>You requested to reset your password. Click the button below to proceed:</p>
        <p style="margin: 24px 0;">
          <a href="${resetUrl}" style="background: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">Reset Password</a>
        </p>
        <p>Or paste this link into your browser:</p>
        <p><a href="${resetUrl}">${resetUrl}</a></p>
        <p><small>This link expires in 60 minutes. If you did not request this, please ignore this email.</small></p>
      </div>
    `;

    if (this.transporter) {
      await this.transporter.sendMail({ from, to, subject, html });
    } else {
      this.logger.log(`[DEV MAIL] To: ${to} | Subject: ${subject} | URL: ${resetUrl}`);
    }
  }
}
