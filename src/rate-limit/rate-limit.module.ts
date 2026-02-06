import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        // Create singleton Redis client for throttler storage
        const redisUrl = config.get<string>('REDIS_URL', 'redis://localhost:6379');
        const redisClient = new Redis(redisUrl);

        return {
          throttlers: [
            {
              name: 'default',
              ttl: 60000, // 60 seconds
              limit: 20,
            },
            {
              name: 'strict',
              ttl: 60000, // 60 seconds
              limit: 3,
              skipIf: () => true, // Only active when explicitly enabled with @Throttle()
            },
          ],
          storage: new ThrottlerStorageRedisService(redisClient),
        };
      },
    }),
  ],
  exports: [ThrottlerModule],
})
export class RateLimitModule {}
