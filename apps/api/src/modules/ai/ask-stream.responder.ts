import { safeErrorText, stackFrames } from '../../common/utils/safe-log';
import { HttpException, Injectable, Logger } from '@nestjs/common';
import { hasPlaceholder } from './correspondence-mask';
import type { Response } from 'express';
import type { AskStreamEvent } from '@goldilocks/shared-types';

function isMaskedDelta(event: AskStreamEvent): boolean {
    return event.type === 'delta' && hasPlaceholder(event.text);
}

/** Writes the assistant's answer to the browser as server-sent events (AskStreamEvent). */
@Injectable()
export class AskStreamResponder {
    private readonly logger = new Logger(AskStreamResponder.name);

    async pipe(
        stream: AsyncIterable<AskStreamEvent>,
        response: Response,
    ): Promise<void> {
        const events = stream[Symbol.asyncIterator]();

        // Nothing is written until the first event is ready, so a refusal up front (quota, off,
        // paused, out of credit) is a normal HTTP error that the app-wide filter formats, not a stream.
        let step = await events.next();

        response.status(200).set({
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
            'X-Accel-Buffering': 'no', // stop proxies (nginx, Railway's edge) from holding the stream back
        });
        response.flushHeaders();

        try {
            while (!step.done) {
                // A masked reply never streams: a delta carrying a placeholder is held back, and the final
                // `done` replaces the text with the restored answer.
                if (!isMaskedDelta(step.value)) this.send(response, step.value);
                step = await events.next();
            }
        } catch (error) {
            this.send(response, this.errorEvent(error));
        } finally {
            await events.return?.(undefined);
            response.end();
        }
    }

    private send(response: Response, event: AskStreamEvent): void {
        response.write(`data: ${JSON.stringify(event)}\n\n`);
    }

    private errorEvent(error: unknown): AskStreamEvent {
        if (error instanceof HttpException) {
            return {
                type: 'error',
                status: error.getStatus(),
                message: error.message,
            };
        }
        this.logger.error(
            `Streaming answer failed: ${safeErrorText(error)}${stackFrames(error)}`,
        );
        return {
            type: 'error',
            status: 500,
            message: 'The assistant failed unexpectedly.',
        };
    }
}
