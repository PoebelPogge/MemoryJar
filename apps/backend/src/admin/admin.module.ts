import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { User, UserSchema } from '../schemas/user.schema';
import { Jar, JarSchema } from '../schemas/jar.schema';
import { Entry, EntrySchema } from '../schemas/entry.schema';
import {
  PushSubscriptionRecord,
  PushSubscriptionSchema,
} from '../schemas/push-subscription.schema';
import { AuthModule } from '../auth/auth.module';
import { AdminService } from './admin.service';
import { AdminController } from './admin.controller';

@Module({
  imports: [
    AuthModule,
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: Jar.name, schema: JarSchema },
      { name: Entry.name, schema: EntrySchema },
      { name: PushSubscriptionRecord.name, schema: PushSubscriptionSchema },
    ]),
  ],
  controllers: [AdminController],
  providers: [AdminService],
  exports: [AdminService],
})
export class AdminModule {}
