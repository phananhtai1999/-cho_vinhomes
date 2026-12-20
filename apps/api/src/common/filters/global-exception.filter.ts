import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Request, Response } from 'express';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request & { id?: string }>();
    const requestId = request.id || (request.headers['x-request-id'] as string | undefined) || undefined;

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let errorCode = 'INTERNAL_ERROR';
    let message: string | string[] = 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (typeof body === 'object' && body !== null) {
        const obj = body as Record<string, unknown>;
        if (typeof obj.errorCode === 'string') {
          errorCode = obj.errorCode;
        } else {
          errorCode = HttpStatus[status] || 'HTTP_ERROR';
        }
        if (typeof obj.message === 'string' || Array.isArray(obj.message)) {
          message = obj.message as string | string[];
        }
      }
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      switch (exception.code) {
        case 'P2000':
          status = HttpStatus.BAD_REQUEST;
          errorCode = 'INPUT_TOO_LONG';
          message = 'Dữ liệu nhập vào vượt quá độ dài cho phép.';
          break;
        case 'P2002':
          status = HttpStatus.CONFLICT;
          errorCode = 'UNIQUE_CONFLICT';
          message = 'Dữ liệu đã tồn tại hoặc bị trùng lặp.';
          break;
        case 'P2003':
          status = HttpStatus.BAD_REQUEST;
          errorCode = 'INVALID_REFERENCE';
          message = 'Dữ liệu liên kết không hợp lệ hoặc không tồn tại.';
          break;
        case 'P2025':
          status = HttpStatus.NOT_FOUND;
          errorCode = 'RECORD_NOT_FOUND';
          message = 'Không tìm thấy dữ liệu yêu cầu.';
          break;
        default:
          this.logger.error(
            `Unhandled Prisma error ${exception.code} on ${request.method} ${request.url} [${requestId ?? 'no-req-id'}]`,
            exception.stack,
          );
          break;
      }
    } else {
      this.logger.error(
        `Unhandled exception on ${request.method} ${request.url} [${requestId ?? 'no-req-id'}]`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    response.status(status).json({
      statusCode: status,
      errorCode,
      message,
      requestId,
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }
}
