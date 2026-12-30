import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Jar, JarSchema } from '../schemas/jar.schema';
import { Entry, EntrySchema } from '../schemas/entry.schema';
import { User, UserSchema } from '../schemas/user.schema';
import { AuthModule } from '../auth/auth.module';
import { PushModule } from '../push/push.module';
import { JarsService } from './jars.service';
import { JarsController } from './jars.controller';

@Module({
  imports: [
    AuthModule,
    PushModule,
    MongooseModule.forFeature([
      { name: Jar.name, schema: JarSchema },
      { name: Entry.name, schema: EntrySchema },
      { name: User.name, schema: UserSchema },
    ]),
  ],
  controllers: [JarsController],
  providers: [JarsService],
  exports: [JarsService],
})
export class JarsModule {}
