import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  Injectable,
} from '@nestjs/common';
import { Response, Request } from 'express';
import { PinoLogger } from 'nestjs-pino';

/**
 * Global catch-all filter for unhandled exceptions.
 * Always returns 500 with generic message, logs sanitized error details.
 */
@Injectable()
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly sensitiveKeys = [
    'password',
    'token',
    'accessToken',
    'refreshToken',
    'secret',
    'authorization',
    'cookie',
  ];

  constructor(private readonly logger: PinoLogger) {}

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    // Extract error details for logging
    const errorName = exception instanceof Error ? exception.name : 'Unknown';
    const errorMessage =
      exception instanceof Error ? exception.message : 'Unknown error';
    const stack = exception instanceof Error ? exception.stack : undefined;

    // Log error with sanitized context
    this.logger.error({
      statusCode: 500,
      path: request.url,
      method: request.method,
      errorName,
      errorMessage: this.sanitizeForLog({ message: errorMessage }),
    });

    // Build response object
    const responseBody: any = {
      statusCode: 500,
      message: 'Internal server error',
      timestamp: new Date().toISOString(),
      path: request.url,
    };

    // Include stack trace only in development
    if (process.env.NODE_ENV === 'development' && stack) {
      responseBody.stack = stack;
    }

    response.status(500).json(responseBody);
  }

  /**
   * Recursively sanitize object to strip sensitive keys.
   * Sensitive keys are replaced with '[REDACTED]'.
   */
  private sanitizeForLog(obj: any): any {
    if (obj === null || obj === undefined) {
      return obj;
    }

    // Handle arrays
    if (Array.isArray(obj)) {
      return obj.map((item) => this.sanitizeForLog(item));
    }

    // Handle objects
    if (typeof obj === 'object') {
      const sanitized: any = {};
      for (const [key, value] of Object.entries(obj)) {
        // Check if key is sensitive
        const isSensitive = this.sensitiveKeys.some(
          (sensitiveKey) =>
            key.toLowerCase().includes(sensitiveKey.toLowerCase()),
        );

        if (isSensitive) {
          sanitized[key] = '[REDACTED]';
        } else if (typeof value === 'object') {
          sanitized[key] = this.sanitizeForLog(value);
        } else {
          sanitized[key] = value;
        }
      }
      return sanitized;
    }

    return obj;
  }
}
