import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Internal server error';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (typeof body === 'object' && body !== null) {
        const msg = (body as { message?: string | string[] }).message;
        message = Array.isArray(msg) ? msg.join(', ') : msg || exception.message;
      }
    } else if (exception instanceof Error) {
      if (exception.message.startsWith('Unsupported file type')) {
        status = HttpStatus.BAD_REQUEST;
      }
      message = exception.message;
    }

    if (status >= 500) {
      this.logger.error(`${req.method} ${req.url} -> ${status}: ${message}`, (exception as Error)?.stack);
    }

    res.status(status).json({
      statusCode: status,
      error: message,
      message,
      timestamp: new Date().toISOString(),
    });
  }
}
