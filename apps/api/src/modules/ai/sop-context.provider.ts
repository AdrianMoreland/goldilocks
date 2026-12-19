import { Injectable, Optional } from '@nestjs/common';
import {
    sopScopeFor,
    type BranchRegion,
    type SopScopeTable,
} from '@goldilocks/shared-types';
import { KnowledgeService } from '../knowledge/knowledge.service';
import { buildPrompt, type BuiltPrompt } from './prompt-builder';
import { ReplyStyleService } from './reply-style.service';

/**
 * Decides which procedures the assistant sees for a question. Today that is
 * every approved one the caller's branch may use (a few thousand tokens, far too
 * little for retrieval to pay for itself). The interface is the seam for roadmap 1.5's "later: RAG" -
 * a retrieval-based implementation replaces FullCorpusContext without
 * touching AskService.
 */
/** Who is asking, as far as the SOP scope is concerned. */
export interface SopActor {
    branchRegion?: BranchRegion | null;
    admin?: boolean;
}

export interface SopContextProvider {
    load(actor: SopActor): Promise<BuiltPrompt>;
}

export const SOP_CONTEXT = Symbol('SOP_CONTEXT');

@Injectable()
export class FullCorpusContext implements SopContextProvider {
    constructor(
        private readonly knowledge: KnowledgeService,
        @Optional() private readonly replyStyle?: ReplyStyleService,
    ) {}

    /** Test seam only: the region table defaults to SOP_SCOPE_BY_REGION. */
    scopes?: SopScopeTable;

    async load(actor: SopActor): Promise<BuiltPrompt> {
        const [docs, style] = await Promise.all([
            this.knowledge.listApproved(
                sopScopeFor(
                    {
                        branchRegion: actor.branchRegion ?? null,
                        admin: actor.admin ?? false,
                    },
                    this.scopes,
                ),
            ),
            this.replyStyle?.load() ?? null,
        ]);
        return buildPrompt(docs, style);
    }
}
