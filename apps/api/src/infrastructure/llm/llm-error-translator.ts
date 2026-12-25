import type { Logger } from '@nestjs/common';
import { safeErrorText } from '../../common/utils/safe-log';
import { LlmError, type LlmFailureKind } from './llm.port';

/** Certificate errors that mean something between this machine and the vendor is presenting its own certificate. */
const TLS_INTERCEPTION_CODES = new Set([
    'SELF_SIGNED_CERT_IN_CHAIN',
    'DEPTH_ZERO_SELF_SIGNED_CERT',
    'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
    'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
]);

/** Why a call failed, as worked out by one vendor's classifier. */
export interface LlmFailure {
    kind: LlmFailureKind;
    message: string;
}

export interface LlmVendor {
    /** As written in the log, e.g. "OpenAI". */
    name: string;
    /** Named in the advice about something re-signing HTTPS traffic. */
    host: string;
    /** The HTTP status of a vendor error, when it has one. */
    status(error: unknown): number | undefined;
    classify(error: unknown, status: number | undefined): LlmFailure;
}

/** The deepest error code in a chain of causes - the real reason behind "Connection error". */
function rootCause(error: unknown): string | undefined {
    let current: unknown = error;
    let found: string | undefined;
    for (let depth = 0; depth < 6 && current instanceof Error; depth++) {
        const code = (current as { code?: unknown }).code;
        if (typeof code === 'string') found = code;
        current = current.cause;
    }
    return found;
}

/** Vendor errors → LlmError. The raw SDK error is kept as `cause` for the log, never shown to a user. */
export class LlmErrorTranslator {
    constructor(
        private readonly vendor: LlmVendor,
        private readonly logger: Pick<Logger, 'warn'>,
    ) {}

    translate(error: unknown): LlmError {
        if (error instanceof LlmError) return error;

        const { name, host } = this.vendor;
        const status = this.vendor.status(error);
        const cause = rootCause(error);
        const detail =
            // The vendor's message can quote part of the request (the customer's text), so only a redacted first line is kept.
            safeErrorText(error) +
            (cause ? ` [${cause}]` : '') +
            (cause && TLS_INTERCEPTION_CODES.has(cause)
                ? ` - something on this machine or network is re-signing HTTPS traffic (antivirus HTTPS scanning or a proxy). Trust its root certificate with NODE_EXTRA_CA_CERTS, or exclude ${host} from scanning. Never disable certificate checks: that exposes the API key.`
                : '');
        this.logger.warn(
            `${name} call failed (status ${status ?? 'none'}): ${detail}`,
        );

        const { kind, message } = this.vendor.classify(error, status);
        return new LlmError(kind, message, { cause: error });
    }
}
