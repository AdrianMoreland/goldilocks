import { LlmErrorTranslator, type LlmVendor } from './llm-error-translator';
import { LlmError } from './llm.port';

const vendor: LlmVendor = {
    name: 'Acme',
    host: 'api.acme.test',
    status: (error) => (error as { status?: number }).status,
    classify: () => ({ kind: 'unavailable', message: 'Acme is down.' }),
};

function setup() {
    const warn = jest.fn();
    return { warn, errors: new LlmErrorTranslator(vendor, { warn }) };
}

describe('LlmErrorTranslator', () => {
    it('passes an LlmError through without logging it', () => {
        const { warn, errors } = setup();
        const error = new LlmError('rejected', 'no');
        expect(errors.translate(error)).toBe(error);
        expect(warn).not.toHaveBeenCalled();
    });

    it('logs the status and keeps the vendor error as the cause', () => {
        const { warn, errors } = setup();
        const error = Object.assign(new Error('boom'), { status: 503 });
        const result = errors.translate(error);
        expect(result).toMatchObject({
            kind: 'unavailable',
            message: 'Acme is down.',
            cause: error,
        });
        expect(warn.mock.calls[0][0]).toContain(
            'Acme call failed (status 503): ',
        );
    });

    it('names the deepest code and explains a re-signed certificate', () => {
        const { warn, errors } = setup();
        const error = new Error('Connection error', {
            cause: Object.assign(new Error('tls'), {
                code: 'SELF_SIGNED_CERT_IN_CHAIN',
            }),
        });
        errors.translate(error);
        const line = String(warn.mock.calls[0][0]);
        expect(line).toContain('(status none)');
        expect(line).toContain('[SELF_SIGNED_CERT_IN_CHAIN]');
        expect(line).toContain('exclude api.acme.test from scanning');
    });
});
