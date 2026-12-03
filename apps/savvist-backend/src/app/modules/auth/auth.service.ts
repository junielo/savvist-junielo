import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'crypto';
import { UsersService } from '../users/users.service';
import { MailService } from '../mail/mail.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { ConfirmEmailDto } from './dto/confirm-email.dto';
import { ResendVerificationDto } from './dto/resend-verification.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly mailService: MailService,
    private readonly jwtService: JwtService,
  ) {}

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  private hashToken(raw: string): string {
    return createHash('sha256').update(raw).digest('hex');
  }

  async register(dto: RegisterDto) {
    const email = this.normalizeEmail(dto.email);
    const existing = await this.usersService.findByEmailWithSecrets(email);
    if (existing) {
      throw new ConflictException('Email is already registered');
    }

    const displayName =
      dto.displayName?.trim() || email.split('@')[0].slice(0, 60);
    const passwordHash = await bcrypt.hash(dto.password, 10);

    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(rawToken);
    const expires = new Date(Date.now() + 24 * 60 * 60 * 1000);

    let user;
    try {
      user = await (this.usersService as any).userModel.create({
        email,
        displayName,
        passwordHash,
        isEmailVerified: false,
        emailVerificationTokenHash: tokenHash,
        emailVerificationExpires: expires,
        emailVerificationLastSentAt: new Date(),
        tokenVersion: 0,
      });
    } catch (err: any) {
      if (err.code === 11000) {
        throw new ConflictException('Email is already registered');
      }
      throw err;
    }

    await this.mailService.sendVerificationEmail(email, rawToken);

    return {
      message:
        'Registration successful. Please check your email to confirm your account.',
    };
  }

  async confirmEmail(dto: ConfirmEmailDto) {
    const tokenHash = this.hashToken(dto.token);
    const user = await this.usersService.findByVerificationTokenHash(tokenHash);

    if (!user) {
      throw new BadRequestException({
        message: 'Verification link is invalid or has expired.',
        code: 'INVALID_OR_EXPIRED_TOKEN',
      });
    }

    user.isEmailVerified = true;
    user.emailVerificationTokenHash = undefined as any;
    user.emailVerificationExpires = undefined as any;
    user.emailVerificationLastSentAt = undefined as any;
    await user.save();

    return {
      message: 'Email confirmed successfully. You may now log in.',
    };
  }

  async resendVerification(dto: ResendVerificationDto) {
    const email = this.normalizeEmail(dto.email);
    const user = await this.usersService.findByEmailWithSecrets(email);

    if (!user || user.isEmailVerified) {
      return {
        message:
          'If an unverified account matches, a new confirmation email has been sent.',
      };
    }

    const now = new Date();
    if (
      user.emailVerificationLastSentAt &&
      now.getTime() - user.emailVerificationLastSentAt.getTime() < 60000
    ) {
      throw new HttpException(
        {
          message: 'Please wait before requesting another confirmation email.',
          code: 'RESEND_COOLDOWN',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const rawToken = randomBytes(32).toString('hex');
    user.emailVerificationTokenHash = this.hashToken(rawToken);
    user.emailVerificationExpires = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    user.emailVerificationLastSentAt = now;
    await user.save();

    await this.mailService.sendVerificationEmail(email, rawToken);

    return {
      message:
        'If an unverified account matches, a new confirmation email has been sent.',
    };
  }

  async login(dto: LoginDto) {
    const email = this.normalizeEmail(dto.email);
    const user = await this.usersService.findByEmailWithSecrets(email);

    if (!user || !user.passwordHash) {
      throw new UnauthorizedException({
        message: 'Invalid email or password.',
        code: 'INVALID_CREDENTIALS',
      });
    }

    const isMatch = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isMatch) {
      throw new UnauthorizedException({
        message: 'Invalid email or password.',
        code: 'INVALID_CREDENTIALS',
      });
    }

    if (!user.isEmailVerified) {
      throw new ForbiddenException({
        message: 'Please verify your email address before logging in.',
        code: 'EMAIL_NOT_VERIFIED',
      });
    }

    const payload = {
      sub: user._id.toString(),
      email: user.email,
      tokenVersion: user.tokenVersion ?? 0,
    };
    const accessToken = await this.jwtService.signAsync(payload);

    return {
      accessToken,
      user: this.usersService.toSanitizedUser(user),
    };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const email = this.normalizeEmail(dto.email);
    const user = await this.usersService.findByEmailWithSecrets(email);

    if (!user) {
      return {
        message:
          'If an account matches that email, a password reset link has been sent.',
      };
    }

    const now = new Date();
    if (
      user.passwordResetLastSentAt &&
      now.getTime() - user.passwordResetLastSentAt.getTime() < 60000
    ) {
      return {
        message:
          'If an account matches that email, a password reset link has been sent.',
      };
    }

    const rawToken = randomBytes(32).toString('hex');
    user.passwordResetTokenHash = this.hashToken(rawToken);
    user.passwordResetExpires = new Date(now.getTime() + 60 * 60 * 1000);
    user.passwordResetLastSentAt = now;
    await user.save();

    await this.mailService.sendPasswordResetEmail(email, rawToken);

    return {
      message:
        'If an account matches that email, a password reset link has been sent.',
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const tokenHash = this.hashToken(dto.token);
    const user = await this.usersService.findByPasswordResetTokenHash(tokenHash);

    if (!user) {
      throw new BadRequestException({
        message: 'Password reset link is invalid or has expired.',
        code: 'INVALID_OR_EXPIRED_TOKEN',
      });
    }

    user.passwordHash = await bcrypt.hash(dto.newPassword, 10);
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    user.isEmailVerified = true;
    user.passwordResetTokenHash = undefined as any;
    user.passwordResetExpires = undefined as any;
    user.passwordResetLastSentAt = undefined as any;
    await user.save();

    return {
      message:
        'Password reset successful. You may now log in with your new password.',
    };
  }
}
