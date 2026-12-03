import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { Types } from 'mongoose';
import { CurrentUserGuard } from './current-user.guard';
import { UsersService } from '../../modules/users/users.service';

describe('CurrentUserGuard', () => {
  let guard: CurrentUserGuard;
  let jwtService: jest.Mocked<JwtService>;
  let reflector: jest.Mocked<Reflector>;
  let usersService: jest.Mocked<UsersService>;

  const userId = new Types.ObjectId();

  beforeEach(() => {
    jwtService = {
      verifyAsync: jest.fn(),
    } as unknown as jest.Mocked<JwtService>;

    reflector = {
      getAllAndOverride: jest.fn(),
    } as unknown as jest.Mocked<Reflector>;

    usersService = {
      findByIdOrNull: jest.fn(),
    } as unknown as jest.Mocked<UsersService>;

    guard = new CurrentUserGuard(jwtService, reflector, usersService);
  });

  it('should allow request if handler is marked @Public()', async () => {
    reflector.getAllAndOverride.mockReturnValue(true);
    const mockContext = {
      switchToHttp: () => ({ getRequest: () => ({}) }),
      getHandler: () => ({}),
      getClass: () => ({}),
    } as unknown as ExecutionContext;

    const result = await guard.canActivate(mockContext);
    expect(result).toBe(true);
  });

  it('should throw UnauthorizedException if authorization header is missing', async () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    const mockRequest = { headers: {} };
    const mockContext = {
      switchToHttp: () => ({ getRequest: () => mockRequest }),
      getHandler: () => ({}),
      getClass: () => ({}),
    } as unknown as ExecutionContext;

    await expect(guard.canActivate(mockContext)).rejects.toThrow(UnauthorizedException);
  });

  it('should attach user to request for valid token and matching version', async () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    const mockUser = { _id: userId, tokenVersion: 1 };
    jwtService.verifyAsync.mockResolvedValue({ sub: userId.toHexString(), tokenVersion: 1 });
    usersService.findByIdOrNull.mockResolvedValue(mockUser as any);

    const mockRequest = { headers: { authorization: `Bearer valid-token` } };
    const mockContext = {
      switchToHttp: () => ({ getRequest: () => mockRequest }),
      getHandler: () => ({}),
      getClass: () => ({}),
    } as unknown as ExecutionContext;

    const result = await guard.canActivate(mockContext);
    expect(result).toBe(true);
    expect(mockRequest['user']).toEqual(mockUser);
  });

  it('should throw UnauthorizedException if token version has been revoked', async () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    const mockUser = { _id: userId, tokenVersion: 2 };
    jwtService.verifyAsync.mockResolvedValue({ sub: userId.toHexString(), tokenVersion: 1 });
    usersService.findByIdOrNull.mockResolvedValue(mockUser as any);

    const mockRequest = { headers: { authorization: `Bearer valid-token` } };
    const mockContext = {
      switchToHttp: () => ({ getRequest: () => mockRequest }),
      getHandler: () => ({}),
      getClass: () => ({}),
    } as unknown as ExecutionContext;

    await expect(guard.canActivate(mockContext)).rejects.toThrow(UnauthorizedException);
  });
});
