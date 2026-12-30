import { Controller, Get, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { APP_VERSION } from '@memoryjar/shared-types';
import { DatabaseModule } from './database/database.module';
import { EncryptionModule } from './encryption/encryption.module';
import { AuthModule } from './auth/auth.module';
import { PushModule } from './push/push.module';
import { JarsModule } from './jars/jars.module';
import { AdminModule } from './admin/admin.module';

@Controller('health')
export class HealthController {
  @Get()
  check() {
    return {
      status: 'ok',
      service: 'memoryjar-backend',
      version: APP_VERSION,
      timestamp: new Date().toISOString(),
    };
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    DatabaseModule,
    EncryptionModule,
    AuthModule,
    PushModule,
    JarsModule,
    AdminModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
