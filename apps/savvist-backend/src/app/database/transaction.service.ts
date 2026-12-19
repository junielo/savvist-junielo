import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { ClientSession, Connection } from 'mongoose';

@Injectable()
export class TransactionService {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  async run<T>(work: (session: ClientSession) => Promise<T>): Promise<T> {
    try {
      return await this.connection.transaction(work);
    } catch (error: any) {
      if (
        error?.message?.includes('Transaction numbers are only allowed on a replica set') ||
        error?.message?.includes('transactions are not supported')
      ) {
        return await work(undefined as any);
      }
      throw error;
    }
  }
}