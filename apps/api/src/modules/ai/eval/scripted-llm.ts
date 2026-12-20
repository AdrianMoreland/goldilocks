import {
    LlmError,
    type LlmPort,
    type LlmRequest,
    type LlmResult,
    type LlmStreamEvent,
} from '../../../infrastructure/llm/llm.port';
import { NO_ANSWER_MARKER } from '../prompt-builder';

/**
 * A stand-in model for testing the evaluation itself, never the assistant:
 * it answers from a script, charges a fixed token usage (priced as a real
 * model, so spend and the budget behave), and can be told to fail. Every
 * report made with it says "stub model". A run against it proves the
 * harness, not that the assistant is right.
 */
export interface ScriptedStep {
    /** The reply text; omit with `fail` to simulate a provider fault. */
    text?: string;
    fail?: 'unavailable' | 'rate_limited';
    inputTokens?: number;
    outputTokens?: number;
}

export class ScriptedLlm implements LlmPort {
    readonly model: string;
    calls = 0;
    /** Every request the assistant sent, in order, so a test can assert exactly what reached the model. */
    readonly requests: LlmRequest[] = [];

    constructor(
        /** One step per call; the last step repeats. */
        private readonly script: ScriptedStep[] = [
            {
                text: `${NO_ANSWER_MARKER}: not covered by the approved procedures.`,
            },
        ],
        model = 'claude-haiku-5-5',
    ) {
        this.model = model;
    }

    private next(): ScriptedStep {
        const step = this.script[Math.min(this.calls, this.script.length - 1)];
        this.calls += 1;
        return step;
    }

    generate(request: LlmRequest): Promise<LlmResult> {
        this.requests.push(request);
        const step = this.next();
        if (step.fail)
            return Promise.reject(
                new LlmError(step.fail, `scripted ${step.fail}`),
            );
        return Promise.resolve({
            text: step.text ?? '',
            model: this.model,
            usage: {
                inputTokens: step.inputTokens ?? 12_000,
                cachedInputTokens: 0,
                outputTokens: step.outputTokens ?? 40,
            },
            truncated: false,
        });
    }

    async *stream(request: LlmRequest): AsyncIterable<LlmStreamEvent> {
        const result = await this.generate(request);
        yield { type: 'delta', text: result.text };
        yield { type: 'done', result };
    }
}
