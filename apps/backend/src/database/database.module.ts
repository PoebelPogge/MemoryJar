import { Logger, Module, OnApplicationShutdown } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';

let inMemoryMongoServer: { stop: () => Promise<boolean> } | null = null;

@Module({
  imports: [
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: async (configService: ConfigService) => {
        const logger = new Logger('DatabaseModule');
        const configuredUri = configService.get<string>('MONGODB_URI');

        if (configuredUri) {
          logger.log('Verbinde mit konfigurierter MongoDB-Instanz...');
          return { uri: configuredUri };
        }

        logger.warn(
          'Keine MONGODB_URI gesetzt – starte eingebetteten MongoMemoryServer für lokale Entwicklung/Tests...',
        );
        // Dynamischer Import damit mongodb-memory-server im Produktions-Image nicht installiert sein muss
        const { MongoMemoryServer } = await import('mongodb-memory-server');
        const mongod = await MongoMemoryServer.create();
        inMemoryMongoServer = mongod;
        const uri = mongod.getUri();
        logger.log(`MongoMemoryServer bereit unter ${uri}`);
        return { uri };
      },
    }),
  ],
})
export class DatabaseModule implements OnApplicationShutdown {
  async onApplicationShutdown() {
    if (inMemoryMongoServer) {
      await inMemoryMongoServer.stop();
      inMemoryMongoServer = null;
    }
  }
}
