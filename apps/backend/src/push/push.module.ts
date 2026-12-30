import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  PushSubscriptionRecord,
  PushSubscriptionSchema,
} from '../schemas/push-subscription.schema';
import { User, UserSchema } from '../schemas/user.schema';
import { AuthModule } from '../auth/auth.module';
import { PushService } from './push.service';
import { PushController } from './push.controller';
import { ReminderSchedulerService } from './reminder-scheduler.service';

@Module({
  imports: [
    AuthModule,
    MongooseModule.forFeature([
      { name: PushSubscriptionRecord.name, schema: PushSubscriptionSchema },
      { name: User.name, schema: UserSchema },
    ]),
  ],
  controllers: [PushController],
  providers: [PushService, ReminderSchedulerService],
  exports: [PushService, ReminderSchedulerService],
})
export class PushModule {}
