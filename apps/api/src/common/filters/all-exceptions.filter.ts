import { ArgumentsHost, Catch, ExceptionFilter } from '@nestjs/common';
import type { Response } from 'express';
import type { RequestWithUser } from '../guards/jwt-auth.guard';
import {
    ErrorLogService,
    type RecordErrorInput,
} from '../../modules/error-log/error-log.service';
import { mapException } from './exception-mappers';

/**
 * The single app-wide exception filter. Replaces the old Prisma-only filter
 * (which answered "Unexpected database error." and recorded nothing):
 *  - 4xx HttpExceptions pass through unchanged - they're answers, not faults.
 *  - Prisma P2002/P2025 still become clean 409/404.
 *  - Everything else is recorded in the error log with method, path, user,
 *    Prisma code and stack, and the response carries a short `reference`
 *    that the web app shows in its toast, so staff can quote it and admins
 *    can find the exact entry in the Admin panel's Error log.
 * Which answer each exception gets is decided in exception-mappers.ts.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
    constructor(private readonly errorLog: ErrorLogService) {}

    async catch(exception: unknown, host: ArgumentsHost): Promise<void> {
        if (host.getType() !== 'http') {
            await this.errorLog.record({
                kind: 'crash',
                message: 'Unhandled error outside an HTTP request',
                error: exception,
            });
            return;
        }

        const ctx = host.switchToHttp();
        const request = ctx.getRequest<RequestWithUser>();
        const response = ctx.getResponse<Response>();
        const context: Pick<
            RecordErrorInput,
            'method' | 'path' | 'user' | 'userAgent'
        > = {
            method: request.method,
            path: request.originalUrl ?? request.url,
            user: request.user?.email ?? null,
            userAgent: request.headers['user-agent'] ?? null,
        };

        const { status, body, record } = mapException(exception);
        const reference = record
            ? await this.errorLog.record({ ...context, ...record })
            : undefined;
        if (!response.headersSent) {
            response.status(status).json({
                statusCode: status,
                ...body,
                ...(record ? { reference } : {}),
            });
        }
    }
}
