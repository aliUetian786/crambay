import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';

/** Normalises every error into { statusCode, message, errors? } and hides internals. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let body: Record<string, unknown> = { statusCode: status, message: 'Something went wrong' };

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const r = exception.getResponse();
      if (typeof r === 'string') body = { statusCode: status, message: r };
      else {
        const obj = r as Record<string, unknown>;
        const msg = Array.isArray(obj.message) ? obj.message.join(', ') : obj.message;
        body = { ...obj, statusCode: status, message: msg ?? exception.message };
        delete body.error;
      }
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') {
        status = HttpStatus.CONFLICT;
        body = { statusCode: status, message: 'A record with these details already exists' };
      } else if (exception.code === 'P2025') {
        status = HttpStatus.NOT_FOUND;
        body = { statusCode: status, message: 'Not found' };
      } else if (exception.code === 'P2003') {
        status = HttpStatus.CONFLICT;
        body = { statusCode: status, message: 'This record is still in use and cannot be removed' };
      } else {
        this.logger.error(exception.message, exception.stack);
      }
    } else if (exception instanceof Error && exception.name === 'PayloadTooLargeError') {
      status = HttpStatus.PAYLOAD_TOO_LARGE;
      body = { statusCode: status, message: 'File is too large' };
    } else {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    }

    if (!res.headersSent) res.status(status).json(body);
  }
}
