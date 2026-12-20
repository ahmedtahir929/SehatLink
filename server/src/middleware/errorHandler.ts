import type { NextFunction, Request, Response } from 'express';
import type { Logger } from 'pino';
import { isAppError } from '../core/errors';
import { anonymizeUserId } from '../core/logger';

export function createErrorHandler(logger: Logger) {
  return (error: unknown, req: Request, res: Response, _next: NextFunction): void => {
    const requestId = req.requestId ?? 'unknown';
    const userTag = req.authUser ? anonymizeUserId(req.authUser.userId) : undefined;

    if (isAppError(error)) {
      if (error.statusCode >= 500) {
        logger.error({ requestId, userTag, code: error.code, err: error.message }, 'Application error');
      }
      res.status(error.statusCode).json({
        error: {
          code: error.code,
          message: error.message,
          ...(error.fields ? { fields: error.fields } : {}),
          ...(error.meta ? { meta: error.meta } : {}),
          requestId,
        },
      });
      return;
    }

    // Handle Multer file-size error cleanly
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: string }).code === 'LIMIT_FILE_SIZE'
    ) {
      res.status(413).json({
        error: {
          code: 'FILE_TOO_LARGE',
          message: 'File size must be 5 MB or less',
          requestId,
        },
      });
      return;
    }

    logger.error(
      {
        requestId,
        userTag,
        method: req.method,
        path: req.path,
        err: error instanceof Error ? error.message : 'Unknown error',
      },
      'Unhandled server error',
    );

    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred. Please try again',
        requestId,
      },
    });
  };
}
