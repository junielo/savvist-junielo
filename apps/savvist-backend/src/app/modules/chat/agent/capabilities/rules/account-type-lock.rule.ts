import { CapabilityRuleContext, CapabilityCheckOutcome } from '../capability-check.service';
import { Types } from 'mongoose';

/**
 * Account type cannot be changed once an account has records.
 */
export async function accountTypeLockRule(
  ctx: CapabilityRuleContext,
): Promise<CapabilityCheckOutcome | null> {
  if (ctx.intent !== 'manage_account_entry') return null;

  const targetType = ctx.slots?.accountType ?? ctx.slots?.type;
  const isTypeChange = ctx.slots?.action === 'change_type' || !!targetType;

  if (!isTypeChange) return null;

  let hasRecords = ctx.slots?.hasRecords;

  if (hasRecords === undefined && ctx.connection && ctx.userId) {
    try {
      const accountId = ctx.slots?.accountId ?? ctx.slots?.id;
      const accountName = ctx.slots?.accountName ?? ctx.slots?.name;
      const userIdObj = new Types.ObjectId(ctx.userId);

      let entryId: Types.ObjectId | null = null;
      if (accountId && Types.ObjectId.isValid(accountId)) {
        entryId = new Types.ObjectId(accountId);
      } else if (accountName) {
        const acc = await ctx.connection.collection('accountEntries').findOne({
          userId: userIdObj,
          name: { $regex: new RegExp(`^${accountName}$`, 'i') },
        });
        if (acc) entryId = acc._id;
      }

      if (entryId) {
        const count = await ctx.connection.collection('entryRecords').countDocuments(
          { accountEntryId: entryId },
          { limit: 1 },
        );
        hasRecords = count > 0;
      }
    } catch {
      // fallback
    }
  }

  if (hasRecords) {
    return {
      invalid: true,
      reason: 'Changing an account type after it has records is not permitted.',
    };
  }
  return null;
}
