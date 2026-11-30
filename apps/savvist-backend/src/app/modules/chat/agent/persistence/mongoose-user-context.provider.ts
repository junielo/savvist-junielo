import { Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import { UsersService } from '../../../users/users.service';
import { UserContextProvider, UserProfile } from '../graph/turn-context';

@Injectable()
export class MongooseUserContextProvider implements UserContextProvider {
  constructor(private readonly usersService: UsersService) {}

  async getProfile(userId: string): Promise<UserProfile | null> {
    try {
      if (!Types.ObjectId.isValid(userId)) {
        return null;
      }
      const user = await this.usersService.findById(new Types.ObjectId(userId));
      if (!user) return null;

      const baseSalary = user.baseSalary ?? 0;
      const netIncome = baseSalary - baseSalary * 0.15; // standard net income calculation in app

      return {
        displayName: user.displayName,
        locale: user.locale ?? 'en-PH',
        timeZone: user.timeZone ?? 'Asia/Manila',
        baseSalary,
        netIncome,
      };
    } catch {
      return null;
    }
  }
}
