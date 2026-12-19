import type { Response } from 'express';
import type { AskStreamEvent } from '@goldilocks/shared-types';
import { AskStreamResponder } from './ask-stream.responder';

describe('AskStreamResponder', () => {
    it('forwards a delta as written, even one containing ⟦ or ⟧ (masked replies are held back upstream)', async () => {
        const written: string[] = [];
        const response = {
            status: () => response,
            set: () => response,
            flushHeaders: () => undefined,
            write: (chunk: string) => void written.push(chunk),
            end: () => undefined,
        } as unknown as Response;
        async function* events(): AsyncGenerator<AskStreamEvent> {
            yield { type: 'delta', text: 'literal ⟦ bracket' };
        }

        await new AskStreamResponder().pipe(events(), response);

        expect(written.join('')).toContain('literal ⟦ bracket');
    });
});
