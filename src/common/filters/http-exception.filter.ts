import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
  ValidationError,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { I18nValidationException } from 'nestjs-i18n';
import { ApiResponse } from '../types/api-response.type';

interface ValidationErrorResponse {
  errors: Array<{
    field: string;
    messages: string[];
  }>;
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const request = host.switchToHttp().getRequest<Request>();
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
    const errorResponse = this.getErrorResponse(exception, status);
    const body: ApiResponse<Record<string, never> | ValidationErrorResponse> = {
      code: status,
      message: errorResponse.message,
      data: errorResponse.data,
    };

    // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-comparison
    if (status === HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logInternalServerError(exception, request);
    }

    response.status(status).json(body);
  }

  private logInternalServerError(exception: unknown, request: Request): void {
    const message =
      exception instanceof Error ? exception.message : String(exception);
    const stack = exception instanceof Error ? exception.stack : undefined;
    const path = request.originalUrl || request.url;

    this.logger.error(`${request.method} ${path} - ${message}`, stack);
  }

  private getErrorResponse(
    exception: unknown,
    status: number,
  ): {
    message: string;
    data: Record<string, never> | ValidationErrorResponse;
  } {
    if (!(exception instanceof HttpException)) {
      return {
        message: 'Internal Server Error',
        data: {},
      };
    }

    if (exception instanceof I18nValidationException) {
      return {
        message: 'Bad Request',
        data: {
          errors: this.formatValidationErrors(exception.errors),
        },
      };
    }

    const response = exception.getResponse();

    if (typeof response === 'string') {
      return {
        message: response,
        data: {},
      };
    }

    if (typeof response === 'object' && response !== null) {
      const message = (response as { message?: unknown }).message;

      if (Array.isArray(message)) {
        return {
          message: this.getHttpStatusMessage(status),
          data: {
            errors: message.map((item) => ({
              field: '',
              messages: [String(item)],
            })),
          },
        };
      }

      if (typeof message === 'string') {
        return {
          message,
          data: {},
        };
      }
    }

    return {
      message: this.getHttpStatusMessage(status),
      data: {},
    };
  }

  private formatValidationErrors(
    errors: ValidationError[],
    parentPath = '',
  ): ValidationErrorResponse['errors'] {
    return errors.flatMap((error) => {
      const field = parentPath
        ? `${parentPath}.${error.property}`
        : error.property;
      const currentError = error.constraints
        ? [
            {
              field,
              messages: Object.values(error.constraints),
            },
          ]
        : [];
      const children = error.children?.length
        ? this.formatValidationErrors(error.children, field)
        : [];

      return [...currentError, ...children];
    });
  }

  private getHttpStatusMessage(status: number): string {
    const message = HttpStatus[status];

    if (typeof message !== 'string') {
      return 'Error';
    }

    return message
      .toLowerCase()
      .split('_')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }
}
