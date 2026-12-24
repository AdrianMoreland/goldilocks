import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { validateEnv } from './env.schema';

// The variables and shapes a working deployment uses; values are made up.
const valid: Record<string, string> = {
    DATABASE_URL: 'postgresql://u:p%40ss@pooler.example.com:6543/postgres',
    DIRECT_URL: 'postgresql://u:p@db.example.com:5432/postgres',
    SUPABASE_URL: 'https://project.supabase.co',
    SUPABASE_ANON_KEY: 'sb_publishable_test',
    SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test',
    SUPABASE_KEY: 'sb_secret_test',
    METALPRICE_API_KEY: 'key',
    REDIS_URL: 'redis://default:p@redis.example.com:6379',
};

const config = (env: Record<string, string>) =>
    ({ get: (key: string) => env[key] }) as unknown as ConfigService;

describe('validateEnv', () => {
    let warn: jest.SpyInstance;
    let error: jest.SpyInstance;

    beforeEach(() => {
        warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
        error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    });

    afterEach(() => jest.restoreAllMocks());

    it('accepts the required variables alone, without a warning', () => {
        expect(() => validateEnv(config(valid))).not.toThrow();
        expect(warn).not.toHaveBeenCalled();
    });

    it.each(Object.keys(valid))('stops the start without %s', (name) => {
        const env = { ...valid };
        delete env[name];
        expect(() => validateEnv(config(env))).toThrow(
            `Missing required environment variable(s): ${name}`,
        );
    });

    it('treats an empty required variable as missing and names them all', () => {
        expect(() =>
            validateEnv(config({ ...valid, DIRECT_URL: '', REDIS_URL: '' })),
        ).toThrow('DIRECT_URL, REDIS_URL');
    });

    it('only warns about bad formats, without printing the value', () => {
        const env = {
            ...valid,
            REDIS_URL: 'secret-host:6379',
            PORT: 'abc',
            FRONTEND_URL: 'https://app.example.com/',
            SWAGGER_ENABLED: 'yes',
        };
        expect(() => validateEnv(config(env))).not.toThrow();
        const warnings = warn.mock.calls.map(([line]) => String(line));
        expect(warnings).toHaveLength(4);
        for (const name of [
            'REDIS_URL',
            'PORT',
            'FRONTEND_URL',
            'SWAGGER_ENABLED',
        ]) {
            expect(warnings.join('\n')).toContain(name);
        }
        expect(warnings.join('\n')).not.toContain('secret-host');
    });

    it('ignores optional variables left empty, as copied from .env.example', () => {
        validateEnv(config({ ...valid, PORT: '', GITHUB_REPO: '' }));
        expect(warn).not.toHaveBeenCalled();
    });

    it('requires the provider key only when the assistant is on', () => {
        expect(() =>
            validateEnv(config({ ...valid, AI_ENABLED: 'true' })),
        ).toThrow('ANTHROPIC_API_KEY (required because AI_ENABLED=true)');
        expect(() =>
            validateEnv(config({ ...valid, AI_ENABLED: 'false' })),
        ).not.toThrow();
    });

    it('logs a model that belongs to the other vendor, and still starts', () => {
        validateEnv(
            config({
                ...valid,
                AI_ENABLED: 'true',
                ANTHROPIC_API_KEY: 'key',
                AI_MODEL: 'gpt-4o-mini',
            }),
        );
        expect(error).toHaveBeenCalledWith(
            expect.stringContaining('not a Claude model'),
        );
    });
});
