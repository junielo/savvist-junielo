import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CurrentUserGuard } from '../../common/current-user/current-user.guard';
import { UsersModule } from '../users/users.module';
import { RecordLogsModule } from '../record-logs/record-logs.module';
import { WishlistController } from './wishlist.controller';
import { WishlistService } from './wishlist.service';
import { WishlistSeederService } from './seed/wishlist-seeder.service';
import { WishlistItem, WishlistSchema } from './schemas/wishlist.schema';
import { WishlistContext, WishlistContextSchema } from './schemas/wishlist-context.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: WishlistItem.name, schema: WishlistSchema },
      { name: WishlistContext.name, schema: WishlistContextSchema },
    ]),
    UsersModule,
    RecordLogsModule,
  ],
  controllers: [WishlistController],
  providers: [WishlistService, WishlistSeederService, CurrentUserGuard],
  exports: [WishlistService, MongooseModule],
})
export class WishlistModule {}
