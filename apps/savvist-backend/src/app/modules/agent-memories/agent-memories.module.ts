import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CurrentUserGuard } from '../../common/current-user/current-user.guard';
import { UsersModule } from '../users/users.module';
import { AgentMemory, AgentMemorySchema } from './schemas/agent-memory.schema';
import { AgentMemoriesController } from './agent-memories.controller';
import { AgentMemoriesService } from './agent-memories.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: AgentMemory.name, schema: AgentMemorySchema },
    ]),
    UsersModule,
  ],
  controllers: [AgentMemoriesController],
  providers: [AgentMemoriesService, CurrentUserGuard],
  exports: [AgentMemoriesService, MongooseModule],
})
export class AgentMemoriesModule {}
