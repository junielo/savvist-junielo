import { Test, TestingModule } from '@nestjs/testing';
import { TransactionService } from './transaction.service';
import { getConnectionToken } from '@nestjs/mongoose';

describe('TransactionService', () => {
  let service: TransactionService;
  let mockConnection: any;

  beforeEach(async () => {
    mockConnection = {
      transaction: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TransactionService,
        {
          provide: getConnectionToken(),
          useValue: mockConnection,
        },
      ],
    }).compile();

    service = module.get<TransactionService>(TransactionService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should run work inside connection.transaction', async () => {
    const work = jest.fn().mockResolvedValue('result');
    mockConnection.transaction.mockImplementationOnce((cb) => cb({} as any));

    const result = await service.run(work);
    expect(result).toBe('result');
    expect(mockConnection.transaction).toHaveBeenCalledWith(work);
  });

  it('should fallback to running work without session if transaction numbers error occurs', async () => {
    const work = jest.fn().mockResolvedValue('fallback-result');
    mockConnection.transaction.mockRejectedValueOnce(
      new Error('Transaction numbers are only allowed on a replica set member or mongos'),
    );

    const result = await service.run(work);
    expect(result).toBe('fallback-result');
    expect(work).toHaveBeenCalledWith(undefined);
  });

  it('should rethrow other errors from connection.transaction', async () => {
    const work = jest.fn();
    const otherError = new Error('Some other database error');
    mockConnection.transaction.mockRejectedValueOnce(otherError);

    await expect(service.run(work)).rejects.toThrow('Some other database error');
  });
});
