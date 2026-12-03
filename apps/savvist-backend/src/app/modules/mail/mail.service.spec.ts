import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { MailService } from './mail.service';

describe('MailService', () => {
  let service: MailService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MailService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              if (key === 'mail.host') return undefined;
              if (key === 'auth.appUrl') return 'http://localhost:4200';
              return undefined;
            }),
          },
        },
      ],
    }).compile();

    service = module.get<MailService>(MailService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should log verification email when SMTP host is not configured', async () => {
    const spy = jest.spyOn((service as any).logger, 'log');
    await service.sendVerificationEmail('test@example.com', 'raw-token-123');
    expect(spy).toHaveBeenCalledWith(
      expect.stringContaining('[DEV MAIL] To: test@example.com'),
    );
  });

  it('should log password reset email when SMTP host is not configured', async () => {
    const spy = jest.spyOn((service as any).logger, 'log');
    await service.sendPasswordResetEmail('test@example.com', 'reset-token-123');
    expect(spy).toHaveBeenCalledWith(
      expect.stringContaining('[DEV MAIL] To: test@example.com'),
    );
  });
});
