import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { Logger } from 'nestjs-pino';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

async function bootstrap() {
  try {
    const app = await NestFactory.create(AppModule, { bufferLogs: true });

    app.useLogger(app.get(Logger));

    // Register global exception filters
    // Order matters: catch-all first, then specific (NestJS applies in reverse)
    const allExceptionsFilter = app.get(AllExceptionsFilter);
    const httpExceptionFilter = app.get(HttpExceptionFilter);
    app.useGlobalFilters(allExceptionsFilter, httpExceptionFilter);

    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );

    // Configure Swagger documentation
    const config = new DocumentBuilder()
      .setTitle('SAM Auth API')
      .setDescription(
        'Authentication API for SAM (Shoulder Rehabilitation) mobile app. ' +
        'Provides user registration, email verification, login, session management, and password reset functionality. ' +
        'All endpoints are public except /auth/refresh and /auth/logout which require a valid refresh token in the request body. ' +
        'All auth endpoints are rate limited. Exceeding limits returns 429 Too Many Requests with Retry-After header. ' +
        'All errors return JSON with statusCode, message, timestamp, and path fields. ' +
        'Auth flow: Register → Verify email → Login → Use access token → Refresh when expired → Logout when done. ' +
        'Password reset: Forgot password → Verify reset code → Reset password.'
      )
      .setVersion('1.0')
      .addTag('Registration', 'User registration and email verification')
      .addTag('Session', 'Login, token refresh, and logout')
      .addTag('Password Reset', 'Forgot password, verify code, and set new password')
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, document, {
      swaggerOptions: {
        supportedSubmitMethods: [], // Disable "Try it out" buttons (read-only mode)
      },
    });

    await app.listen(process.env.PORT ?? 3000);
  } catch (error) {
    console.error('Failed to start application:', error);
    process.exit(1);
  }
}
void bootstrap();
