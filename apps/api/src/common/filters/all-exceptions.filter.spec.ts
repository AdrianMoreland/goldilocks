import {
    ArgumentsHost,
    BadRequestException,
    HttpException,
    ServiceUnavailableException,
} from '@nestjs/common';
import {
    PrismaClientInitializationError,
    PrismaClientKnownRequestError,
    PrismaClientRustPanicError,
    PrismaClientUnknownRequestError,
    PrismaClientValidationError,
} from '../../../prisma/generated/internal/prismaNamespace';
import type { ErrorLogService } from '../../modules/error-log/error-log.service';
import { AllExceptionsFilter } from './all-exceptions.filter';

const request = {
    method: 'POST',
    originalUrl: '/things?x=1',
    url: '/things',
    user: { email: 'staff@example.test' },
    headers: { 'user-agent': 'jest' },
};
const context = {
    method: 'POST',
    path: '/things?x=1',
    user: 'staff@example.test',
    userAgent: 'jest',
};

async function run(exception: unknown, headersSent = false) {
    const record = jest.fn().mockResolvedValue('REF1');
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const host = {
        getType: () => 'http',
        switchToHttp: () => ({
            getRequest: () => request,
            getResponse: () => ({ headersSent, status }),
        }),
    } as unknown as ArgumentsHost;
    await new AllExceptionsFilter({
        record,
    } as unknown as ErrorLogService).catch(exception, host);
    return { record, status, json };
}

const known = (code: string, meta?: Record<string, unknown>) =>
    new PrismaClientKnownRequestError('boom', {
        code,
        clientVersion: 'test',
        meta,
    });

describe('AllExceptionsFilter', () => {
    it('records a failure outside an HTTP request and answers nothing', async () => {
        const record = jest.fn().mockResolvedValue('REF1');
        const error = new Error('cron');
        await new AllExceptionsFilter({
            record,
        } as unknown as ErrorLogService).catch(error, {
            getType: () => 'rpc',
        } as unknown as ArgumentsHost);
        expect(record).toHaveBeenCalledWith({
            kind: 'crash',
            message: 'Unhandled error outside an HTTP request',
            error,
        });
    });

    it('passes a 4xx object body through without recording it', async () => {
        const { record, status, json } = await run(
            new BadRequestException('Nope'),
        );
        expect(record).not.toHaveBeenCalled();
        expect(status).toHaveBeenCalledWith(400);
        expect(json).toHaveBeenCalledWith({
            statusCode: 400,
            message: 'Nope',
            error: 'Bad Request',
        });
    });

    it('wraps a 4xx string body in a message', async () => {
        const { json } = await run(new HttpException('Gone', 410));
        expect(json).toHaveBeenCalledWith({
            statusCode: 410,
            message: 'Gone',
        });
    });

    it('records a 5xx HttpException and answers with a reference', async () => {
        const error = new ServiceUnavailableException('Later');
        const { record, json } = await run(error);
        expect(record).toHaveBeenCalledWith({
            ...context,
            kind: 'http',
            statusCode: 503,
            message: 'Later',
            detail: JSON.stringify(error.getResponse()),
            error,
        });
        expect(json).toHaveBeenCalledWith({
            statusCode: 503,
            message: 'Later',
            reference: 'REF1',
        });
    });

    it('keeps a 5xx string body as the detail', async () => {
        const { record } = await run(new HttpException('Down', 502));
        expect(record.mock.calls[0][0].detail).toBe('Down');
    });

    it.each([
        [{ target: ['a', 'b'] }, 'A record with this a, b already exists.'],
        [undefined, 'A record with this field already exists.'],
    ])('answers P2002 with 409 (%j)', async (meta, message) => {
        const { record, json } = await run(known('P2002', meta));
        expect(record).not.toHaveBeenCalled();
        expect(json).toHaveBeenCalledWith({ statusCode: 409, message });
    });

    it('answers P2025 with 404', async () => {
        const { record, json } = await run(known('P2025'));
        expect(record).not.toHaveBeenCalled();
        expect(json).toHaveBeenCalledWith({
            statusCode: 404,
            message: 'Record not found.',
        });
    });

    it.each(['P1001', 'P1002', 'P1008', 'P1017', 'P2024'])(
        'answers %s as unreachable',
        async (code) => {
            const { record, json } = await run(known(code));
            expect(record.mock.calls[0][0]).toMatchObject({
                ...context,
                kind: 'database',
                statusCode: 503,
                code,
                detail: 'boom',
            });
            expect(json).toHaveBeenCalledWith({
                statusCode: 503,
                message: 'The database is unreachable right now.',
                reference: 'REF1',
            });
        },
    );

    it('answers another Prisma code with 500 and records its meta', async () => {
        const { record, json } = await run(known('P2003', { field: 'x' }));
        expect(record.mock.calls[0][0].detail).toBe(
            'boom\nmeta: {"field":"x"}',
        );
        expect(json).toHaveBeenCalledWith({
            statusCode: 500,
            message: 'The database rejected the request.',
            reference: 'REF1',
        });
    });

    it('answers an initialization error with 503 and its error code', async () => {
        const { record, json } = await run(
            new PrismaClientInitializationError('no db', 'test', 'P1000'),
        );
        expect(record.mock.calls[0][0]).toMatchObject({
            kind: 'database',
            statusCode: 503,
            code: 'P1000',
            detail: 'no db',
        });
        expect(json).toHaveBeenCalledWith({
            statusCode: 503,
            message: 'The database is unreachable right now.',
            reference: 'REF1',
        });
    });

    it.each([
        new PrismaClientUnknownRequestError('odd', { clientVersion: 'test' }),
        new PrismaClientRustPanicError('odd', 'test'),
        new PrismaClientValidationError('odd', { clientVersion: 'test' }),
    ])('answers other Prisma failures with 500', async (error) => {
        const { record, json } = await run(error);
        expect(record.mock.calls[0][0]).toMatchObject({
            kind: 'database',
            statusCode: 500,
            code: null,
        });
        expect(json).toHaveBeenCalledWith({
            statusCode: 500,
            message: 'The database request failed.',
            reference: 'REF1',
        });
    });

    it('records anything else as a crash, without leaking it', async () => {
        const error = new TypeError('secret detail');
        const { record, json } = await run(error);
        expect(record).toHaveBeenCalledWith({
            ...context,
            kind: 'crash',
            statusCode: 500,
            message: 'secret detail',
            detail: 'TypeError',
            error,
        });
        expect(json).toHaveBeenCalledWith({
            statusCode: 500,
            message: 'Something went wrong on the server.',
            reference: 'REF1',
        });
    });

    it('handles a thrown non-Error and truncates long text', async () => {
        const { record } = await run('x'.repeat(2500));
        expect(record.mock.calls[0][0].message).toBe('Unexpected server error');
        expect(record.mock.calls[0][0].detail).toBe(`${'x'.repeat(2000)}…`);
    });

    it('does not answer twice when headers were already sent', async () => {
        const { record, status } = await run(new Error('late'), true);
        expect(record).toHaveBeenCalled();
        expect(status).not.toHaveBeenCalled();
    });
});
