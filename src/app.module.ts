import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';
import { validationSchema } from './config/app.config';
import { PrismaModule } from './prisma/prisma.module';
import { PasswordModule } from './password/password.module';
import { JwtAuthModule } from './jwt/jwt.module';
import { RateLimitModule } from './rate-limit/rate-limit.module';
import { EmailModule } from './email/email.module';
import { AuthModule } from './auth/auth.module';
import { CustomThrottlerGuard } from './rate-limit/guards/custom-throttler.guard';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { AppController } from './app.controller';
import { AppService } from './app.service';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
      validationSchema,
    }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const isDevelopment = config.get('NODE_ENV') === 'development';
        return {
          pinoHttp: {
            level: config.get('LOG_LEVEL') || 'info',
            transport: isDevelopment
              ? {
                  target: 'pino-pretty',
                  options: {
                    colorize: true,
                    singleLine: true,
                    translateTime: 'SYS:standard',
                    ignore: 'pid,hostname',
                  },
                }
              : undefined,
            serializers: {
              req: (req: any) => ({
                id: req.id,
                method: req.method,
                url: req.url,
              }),
              res: (res: any) => ({
                statusCode: res.statusCode,
              }),
            },
            redact: {
              paths: [
                'req.headers.authorization',
                'req.body.password',
                'req.body.token',
                'req.body.refreshToken',
                '*.password',
                '*.token',
                '*.secret',
                '*.accessToken',
                '*.refreshToken',
              ],
              censor: '[REDACTED]',
            },
          },
        };
      },
    }),
    PrismaModule,
    PasswordModule,
    JwtAuthModule,
    RateLimitModule,
    EmailModule,
    AuthModule,
  ],
  controllers: [AppController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: CustomThrottlerGuard,
    },
    AllExceptionsFilter,
    HttpExceptionFilter,
    AppService,
  ],
})
export class AppModule {}
