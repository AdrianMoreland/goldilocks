import { HttpException, HttpStatus } from '@nestjs/common';
import {
    PrismaClientInitializationError,
    PrismaClientKnownRequestError,
    PrismaClientRustPanicError,
    PrismaClientUnknownRequestError,
    PrismaClientValidationError,
} from '../../../prisma/generated/internal/prismaNamespace';
import type { ErrorLogKind } from '@goldilocks/shared-types';

/** What a failed request is answered with, and what (if anything) goes in the error log first. */
export interface MappedException {
    status: number;
    body: Record<string, unknown>;
    /** Set for faults: the filter records it and adds the reference to the body. */
    record?: {
        kind: ErrorLogKind;
        statusCode: number;
        message: string;
        detail: string;
        code?: string | null;
        error: unknown;
    };
}

/** Turns one family of exceptions into an answer; null when it is not its family. */
type ExceptionMapper = (exception: unknown) => MappedException | null;

// Prisma codes that mean "can't reach / can't talk to the database" rather
// than "this query was wrong" - answered as 503 so the client can say so.
const CONNECTIVITY_CODES = new Set([
    'P1001',
    'P1002',
    'P1008',
    'P1017',
    'P2024',
]);

function truncate(value: string, max = 2000): string {
    return value.length > max ? `${value.slice(0, max)}…` : value;
}

/** 4xx HttpExceptions pass through unchanged - they're answers, not faults. */
const mapHttpException: ExceptionMapper = (exception) => {
    if (!(exception instanceof HttpException)) return null;
    const status = exception.getStatus();
    const body = exception.getResponse();
    if (status < 500) {
        return {
            status,
            body:
                typeof body === 'string'
                    ? { message: body }
                    : (body as Record<string, unknown>),
        };
    }
    return {
        status,
        body: { message: exception.message },
        record: {
            kind: 'http',
            statusCode: status,
            message: exception.message,
            detail:
                typeof body === 'string'
                    ? body
                    : truncate(JSON.stringify(body)),
            error: exception,
        },
    };
};

/** Prisma P2002/P2025 become clean 409/404; other codes are faults. */
const mapPrismaKnownError: ExceptionMapper = (exception) => {
    if (!(exception instanceof PrismaClientKnownRequestError)) return null;
    if (exception.code === 'P2002') {
        const target = Array.isArray(exception.meta?.target)
            ? exception.meta.target.join(', ')
            : 'field';
        return {
            status: HttpStatus.CONFLICT,
            body: { message: `A record with this ${target} already exists.` },
        };
    }
    if (exception.code === 'P2025') {
        return {
            status: HttpStatus.NOT_FOUND,
            body: { message: 'Record not found.' },
        };
    }
    const unavailable = CONNECTIVITY_CODES.has(exception.code);
    const status = unavailable
        ? HttpStatus.SERVICE_UNAVAILABLE
        : HttpStatus.INTERNAL_SERVER_ERROR;
    const message = unavailable
        ? 'The database is unreachable right now.'
        : 'The database rejected the request.';
    return {
        status,
        body: { message },
        record: {
            kind: 'database',
            statusCode: status,
            code: exception.code,
            message,
            detail: truncate(
                `${exception.message}${exception.meta ? `\nmeta: ${JSON.stringify(exception.meta)}` : ''}`,
            ),
            error: exception,
        },
    };
};

const mapPrismaClientError: ExceptionMapper = (exception) => {
    if (
        !(
            exception instanceof PrismaClientInitializationError ||
            exception instanceof PrismaClientUnknownRequestError ||
            exception instanceof PrismaClientRustPanicError ||
            exception instanceof PrismaClientValidationError
        )
    ) {
        return null;
    }
    const unavailable = exception instanceof PrismaClientInitializationError;
    const status = unavailable
        ? HttpStatus.SERVICE_UNAVAILABLE
        : HttpStatus.INTERNAL_SERVER_ERROR;
    const message = unavailable
        ? 'The database is unreachable right now.'
        : 'The database request failed.';
    return {
        status,
        body: { message },
        record: {
            kind: 'database',
            statusCode: status,
            code:
                'errorCode' in exception ? (exception.errorCode ?? null) : null,
            message,
            detail: truncate(exception.message),
            error: exception,
        },
    };
};

/** Anything else is a crash: recorded in full, answered without detail. */
function mapCrash(exception: unknown): MappedException {
    return {
        status: HttpStatus.INTERNAL_SERVER_ERROR,
        body: { message: 'Something went wrong on the server.' },
        record: {
            kind: 'crash',
            statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
            message:
                exception instanceof Error
                    ? exception.message
                    : 'Unexpected server error',
            detail:
                exception instanceof Error
                    ? exception.name
                    : truncate(String(exception)),
            error: exception,
        },
    };
}

const MAPPERS: ExceptionMapper[] = [
    mapHttpException,
    mapPrismaKnownError,
    mapPrismaClientError,
];

export function mapException(exception: unknown): MappedException {
    for (const mapper of MAPPERS) {
        const mapped = mapper(exception);
        if (mapped) return mapped;
    }
    return mapCrash(exception);
}
