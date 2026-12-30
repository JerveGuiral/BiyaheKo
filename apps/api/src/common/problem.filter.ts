import {
  ArgumentsHost,
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Problem } from '@biyaheko/shared-types';
import type { Response } from 'express';

/** Thrown by our code: carries a stable error code that the app maps to a translated message. */
export class AppError extends HttpException {
  constructor(
    status: number,
    readonly code: string,
    detail?: string,
    readonly errors?: Problem['errors'],
  ) {
    super({ code, detail }, status);
  }
}

const TITLES: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  413: 'Payload Too Large',
  415: 'Unsupported Media Type',
  422: 'Unprocessable Entity',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  503: 'Service Unavailable',
};

/** Every error leaves the API as RFC 7807 application/problem+json with a message key. */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly log = new Logger('ProblemFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'internal_error';
    let detail: string | undefined;
    let errors: Problem['errors'];

    if (exception instanceof AppError) {
      status = exception.getStatus();
      code = exception.code;
      detail = (exception.getResponse() as { detail?: string }).detail;
      errors = exception.errors;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      code =
        status === 404 ? 'not_found' : status === 429 ? 'rate_limited' : status === 413 ? 'payload_too_large' : 'http_error';
      const body = exception.getResponse();
      detail = typeof body === 'string' ? body : (body as { message?: string }).message?.toString();
    } else {
      // Never leak internals; log without request bodies (they may contain PII).
      this.log.error(exception instanceof Error ? exception.stack : String(exception));
    }

    const problem: Problem = {
      type: `https://biyaheko.app/problems/${code}`,
      title: TITLES[status] ?? 'Error',
      status,
      code,
      messageKey: `errors.${code}`,
      ...(detail ? { detail } : {}),
      ...(errors ? { errors } : {}),
    };
    res.status(status).type('application/problem+json').json(problem);
  }
}
