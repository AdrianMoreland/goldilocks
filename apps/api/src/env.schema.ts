import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import {
    LLM_PROVIDER_KEY,
    llmModelMismatch,
    resolveLlmProvider,
} from './infrastructure/llm/llm.module';
import { originList } from './common/http/cors';

/** Without any one of these the API does not start. */
const present = z.string().min(1);
export const requiredEnvSchema = z.object({
    DATABASE_URL: present,
    DIRECT_URL: present,
    SUPABASE_URL: present,
    SUPABASE_ANON_KEY: present,
    SUPABASE_SERVICE_ROLE_KEY: present,
    SUPABASE_KEY: present,
    METALPRICE_API_KEY: present,
    REDIS_URL: present,
});

/** An optional format check. The message says what was expected, and never repeats the value. */
const format = (expected: string, ok: (value: string) => boolean) =>
    z.string().refine(ok, expected).optional();

const matches = (expected: string, pattern: RegExp) =>
    format(expected, (value) => pattern.test(value));

const oneOf = (...allowed: string[]) =>
    format(`one of: ${allowed.join(', ')}`, (value) => allowed.includes(value));

const wholeNumber = (min: number, max = Number.MAX_SAFE_INTEGER) =>
    format(
        max === Number.MAX_SAFE_INTEGER
            ? `a whole number, ${min} or more`
            : `a whole number from ${min} to ${max}`,
        (value) => {
            const n = Number(value);
            return Number.isInteger(n) && n >= min && n <= max;
        },
    );

const flag = oneOf('true', 'false');

const postgresUrl = matches(
    'a postgres:// or postgresql:// address',
    /^(postgres|postgresql|prisma|prisma\+postgres):\/\//,
);

const origins = format(
    'comma-separated web origins such as https://app.example.com, without a path or trailing slash',
    (value) =>
        originList(value).every(
            (origin) =>
                /^https?:\/\//.test(origin) &&
                URL.canParse(origin) &&
                new URL(origin).origin === origin,
        ),
);

/** A value that breaks one of these only logs a warning: the API starts and handles it as it always has. */
export const envFormatSchema = z.object({
    DATABASE_URL: postgresUrl,
    DIRECT_URL: postgresUrl,
    SUPABASE_URL: matches('an http:// or https:// address', /^https?:\/\/\S+$/),
    REDIS_URL: matches('a redis:// or rediss:// address', /^rediss?:\/\/\S+$/),
    PORT: wholeNumber(1, 65535),
    TRUST_PROXY_HOPS: wholeNumber(0),
    NODE_ENV: oneOf('development', 'production', 'test'),
    LOG_LEVEL: oneOf(
        'fatal',
        'error',
        'warn',
        'info',
        'debug',
        'trace',
        'silent',
    ),
    FRONTEND_URL: origins,
    SITE_ORIGIN: origins,
    SWAGGER_ENABLED: flag,
    AI_ENABLED: flag,
    AI_EFFORT: oneOf('low', 'medium', 'high', 'xhigh', 'max'),
    AI_DAILY_QUOTA_PER_USER: wholeNumber(1),
    AI_PER_MINUTE_LIMIT: wholeNumber(1),
    AI_LOG_RETENTION_DAYS: wholeNumber(1),
    AI_CACHE_TTL_DAYS: wholeNumber(1),
    AI_MAX_OUTPUT_TOKENS: wholeNumber(1),
    AI_DRAFT_MAX_OUTPUT_TOKENS: wholeNumber(1),
    AI_DAILY_BUDGET_USD: format(
        'a number above 0',
        (value) => Number.isFinite(Number(value)) && Number(value) > 0,
    ),
    AI_PRICE_PER_MILLION: format(
        'three numbers: input,cachedInput,output',
        (value) => {
            const parts = value.split(',').map(Number);
            return (
                parts.length === 3 &&
                parts.every((n) => Number.isFinite(n) && n >= 0)
            );
        },
    ),
    AI_TEMPERATURE: format('a number', (value) =>
        Number.isFinite(Number(value)),
    ),
    RETENTION_FETCH_ATTEMPTS_DAYS: wholeNumber(0),
    RETENTION_NOTIFICATIONS_DAYS: wholeNumber(0),
    RETENTION_AUDIT_LOG_DAYS: wholeNumber(0),
    SPOT_PRICE_RETENTION_DAYS: format(
        'a number, 1 or more',
        (value) => Number.isFinite(Number(value)) && Number(value) >= 1,
    ),
    GITHUB_REPO: matches('owner/name', /^[\w.-]+\/[\w.-]+$/),
    GITHUB_ROADMAP_REPO: matches('owner/name', /^[\w.-]+\/[\w.-]+$/),
    ROADMAP_STATE_REPO: matches('owner/name', /^[\w.-]+\/[\w.-]+$/),
    ROADMAP_DAILY_PUSH: flag,
    ROADMAP_SOURCE: oneOf('scope'),
});

/** The variables a schema names, as the app reads them. An empty value counts as not set. */
function read(
    config: ConfigService,
    shape: Record<string, unknown>,
): Record<string, string | undefined> {
    return Object.fromEntries(
        Object.keys(shape).map((key) => [
            key,
            config.get<string>(key) || undefined,
        ]),
    );
}

export function validateEnv(config: ConfigService): void {
    const logger = new Logger('Bootstrap');

    const required = requiredEnvSchema.safeParse(
        read(config, requiredEnvSchema.shape),
    );
    const missing = required.success
        ? []
        : required.error.issues.map((issue) => String(issue.path[0]));

    // The assistant's key is only required once the assistant is switched on.
    if (config.get<string>('AI_ENABLED') === 'true') {
        const aiKey = LLM_PROVIDER_KEY[resolveLlmProvider(config)];
        if (!config.get<string>(aiKey)) {
            missing.push(`${aiKey} (required because AI_ENABLED=true)`);
        }
        // Not fatal (the rest of the app works), but every assistant question would fail.
        const mismatch = llmModelMismatch(config);
        if (mismatch) logger.error(mismatch);
    }

    const formats = envFormatSchema.safeParse(
        read(config, envFormatSchema.shape),
    );
    for (const issue of formats.success ? [] : formats.error.issues) {
        logger.warn(
            `Environment variable ${String(issue.path[0])} should be ${issue.message}.`,
        );
    }

    if (missing.length > 0) {
        throw new Error(
            `Missing required environment variable(s): ${missing.join(', ')}`,
        );
    }
}
