import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { MailService } from '../mail/mail.service';

describe('AuthService', () => {
  let service: AuthService;
  let usersService: any;
  let mailService: any;
  let jwtService: any;

  beforeEach(async () => {
    usersService = {
      findByEmailWithSecrets: jest.fn(),
      findByVerificationTokenHash: jest.fn(),
      findByPasswordResetTokenHash: jest.fn(),
      toSanitizedUser: jest.fn((u) => u),
      userModel: {
        create: jest.fn(),
      },
    };

    mailService = {
      sendVerificationEmail: jest.fn().mockResolvedValue(undefined),
      sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
    };

    jwtService = {
      signAsync: jest.fn().mockResolvedValue('mock-jwt-token'),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: usersService },
        { provide: MailService, useValue: mailService },
        { provide: JwtService, useValue: jwtService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should throw ConflictException on registration if email already exists', async () => {
    usersService.findByEmailWithSecrets.mockResolvedValue({ email: 'test@example.com' });

    await expect(
      service.register({
        email: 'test@example.com',
        password: 'password123',
        confirmPassword: 'password123',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('should throw UnauthorizedException on login for invalid credentials', async () => {
    usersService.findByEmailWithSecrets.mockResolvedValue(null);

    await expect(
      service.login({
        email: 'nonexistent@example.com',
        password: 'wrongpassword',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('should throw ForbiddenException on login if email is not verified', async () => {
    const passwordHash = await bcrypt.hash('password123', 10);
    usersService.findByEmailWithSecrets.mockResolvedValue({
      email: 'test@example.com',
      passwordHash,
      isEmailVerified: false,
    });

    await expect(
      service.login({
        email: 'test@example.com',
        password: 'password123',
      }),
    ).rejects.toThrow(ForbiddenException);
  });
});
