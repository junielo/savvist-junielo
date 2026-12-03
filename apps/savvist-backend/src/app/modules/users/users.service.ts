import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { UpdateUserDto } from './dto/update-user.dto';
import { User, UserDocument } from './schemas/user.schema';
import { TransactionService } from '../../database/transaction.service';
import { RecordLogsService } from '../record-logs/record-logs.service';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectModel(User.name) private readonly userModel: Model<User>,
    private readonly transactionService: TransactionService,
    private readonly recordLogsService: RecordLogsService,
  ) {}

  toSanitizedUser(user: UserDocument) {
    const obj = user.toObject();
    delete obj.passwordHash;
    delete obj.emailVerificationTokenHash;
    delete obj.emailVerificationExpires;
    delete obj.emailVerificationLastSentAt;
    delete obj.passwordResetTokenHash;
    delete obj.passwordResetExpires;
    delete obj.passwordResetLastSentAt;
    return obj;
  }

  async findById(id: Types.ObjectId): Promise<UserDocument> {
    const user = await this.userModel.findById(id);
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async findByIdOrNull(id: Types.ObjectId): Promise<UserDocument | null> {
    return this.userModel.findById(id);
  }

  async findByEmailWithSecrets(email: string): Promise<UserDocument | null> {
    return this.userModel
      .findOne({ email })
      .select('+passwordHash +emailVerificationLastSentAt +passwordResetLastSentAt');
  }

  async findByVerificationTokenHash(tokenHash: string): Promise<UserDocument | null> {
    return this.userModel
      .findOne({
        emailVerificationTokenHash: tokenHash,
        emailVerificationExpires: { $gt: new Date() },
      })
      .select('+emailVerificationTokenHash +emailVerificationExpires');
  }

  async findByPasswordResetTokenHash(tokenHash: string): Promise<UserDocument | null> {
    return this.userModel
      .findOne({
        passwordResetTokenHash: tokenHash,
        passwordResetExpires: { $gt: new Date() },
      })
      .select('+passwordResetTokenHash +passwordResetExpires');
  }

  async updateUser(userId: Types.ObjectId, dto: UpdateUserDto): Promise<UserDocument> {
    return this.transactionService.run(async (session) => {
      const user = await this.userModel.findById(userId).session(session);
      if (!user) throw new NotFoundException('User not found');

      const oldBaseSalary = user.baseSalary;

      if (dto.displayName !== undefined) user.displayName = dto.displayName;
      if (dto.salaryDay1 !== undefined) user.salaryDay1 = dto.salaryDay1;
      if (dto.salaryDay2 !== undefined) user.salaryDay2 = dto.salaryDay2;

      const isUnemployed = dto.isUnemployed ?? user.isUnemployed;
      user.isUnemployed = isUnemployed;
      const newBaseSalary = isUnemployed ? 0 : (dto.baseSalary ?? user.baseSalary);
      user.baseSalary = newBaseSalary;

      await user.save({ session });

      if (newBaseSalary !== oldBaseSalary) {
        const existingLog = await this.recordLogsService.findOne(
          {
            userId: user._id,
            sourceCollection: 'users',
            name: 'Base salary updated',
          },
          session,
        );

        const action = existingLog ? 'updated' : 'created';

        await this.recordLogsService.create(
          {
            userId: user._id,
            name: 'Base salary updated',
            amount: newBaseSalary,
            recordType: 'cash',
            action,
            date: new Date(),
            sourceCollection: 'users',
            sourceId: user._id,
            previousAmount: oldBaseSalary,
          },
          session,
        );

        this.logger.log(`Logged base salary update (${action}) for user ${user._id}: ${oldBaseSalary} -> ${newBaseSalary}`);
      }

      return user;
    });
  }
}
