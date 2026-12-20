import {
    AnySignedInUser,
    Roles,
} from '../../common/decorators/roles.decorator';
import { RequiresCapability } from '../../common/decorators/capability.decorator';
import { RequiresPermission } from '../../common/decorators/permission.decorator';
import {
    Body,
    Controller,
    ForbiddenException,
    Get,
    HttpCode,
    NotFoundException,
    Param,
    ParseIntPipe,
    Post,
    Put,
    Req,
    Res,
    UseGuards,
} from '@nestjs/common';
import {
    ApiBearerAuth,
    ApiOperation,
    ApiResponse,
    ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import {
    JwtAuthGuard,
    type RequestWithUser,
} from '../../common/guards/jwt-auth.guard';
import {
    AiFeedbackRequestDto,
    AiStatusDto,
    AskRequestDto,
    AskResponseDto,
    ReplyStyleDto,
} from '../../common/dto/dtos';
import {
    assistantAccess,
    canUseAssistantMode,
    type AiMode,
    type ReplyStyleResponse,
} from '@goldilocks/shared-types';
import { capabilitiesOf } from '../../common/guards/capability.guard';
import { PermissionsService } from '../permissions/permissions.service';
import { ReplyStyleService } from './reply-style.service';
import { AskService, type Actor } from './ask.service';
import { QuestionLogService } from './question-log.service';
import { AskStreamResponder } from './ask-stream.responder';

const actorOf = (request: RequestWithUser): Actor => ({
    id: request.user.id,
    email: request.user.email,
    branchRegion: request.user.branch?.region ?? null,
    admin: request.user.admin,
});

/** If the browser goes away before the answer is ready, stop the model call: it still bills tokens. */
function cancelOnClose(response: Response): AbortSignal {
    const cancel = new AbortController();
    response.on('close', () => {
        if (!response.writableFinished) cancel.abort();
    });
    return cancel.signal;
}

// Who may use it (decisions D-24, D-25): an Irish branch (the capability) and the `assistant.use` permission for every
// route here; drafting a customer reply (Email, WhatsApp) also needs `assistant.draft`, checked per request on the ask
// routes because the mode is in the body. assistantAccess() in shared-types is the one rule; the web app offers the
// assistant from the same function. The per-user daily and per-minute limits, the cost log and the company-wide daily
// spend breaker (docs/AI-AGENT-PLAN.md, phase 2) are what bound the cost.
@ApiTags('ai')
@RequiresCapability('assistant')
@RequiresPermission('assistant.use')
@Controller('ai')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class AiController {
    constructor(
        private readonly ask: AskService,
        private readonly streams: AskStreamResponder,
        private readonly questionLog: QuestionLogService,
        private readonly replyStyle: ReplyStyleService,
        private readonly permissions: PermissionsService,
    ) {}

    /** Refuses a mode this person may not use (drafting without `assistant.draft`) before anything is sent to the model. */
    private async assertMayUse(
        request: RequestWithUser,
        mode: AiMode,
    ): Promise<void> {
        const held = await this.permissions.forUser(request.user);
        const access = assistantAccess(capabilitiesOf(request.user), (key) =>
            held.includes(key),
        );
        if (!canUseAssistantMode(access, mode)) {
            throw new ForbiddenException(
                'You do not have access to drafting customer replies.',
            );
        }
    }

    @Get('reply-style')
    @Roles('admin')
    @ApiOperation({
        summary: 'The private reply style used for drafts (admin)',
    })
    getReplyStyle(): Promise<ReplyStyleResponse> {
        return this.replyStyle.get();
    }

    @Put('reply-style')
    @Roles('admin')
    @ApiOperation({ summary: 'Save the private reply style (admin)' })
    saveReplyStyle(
        @Body() body: ReplyStyleDto,
        @Req() request: RequestWithUser,
    ): Promise<ReplyStyleResponse> {
        return this.replyStyle.save(body, request.user.email);
    }

    @AnySignedInUser()
    @Post('questions/:id/feedback')
    @HttpCode(204)
    @ApiOperation({
        summary: 'Rate an answer as helpful or not',
        description:
            'Only the person who asked can rate it; rating again replaces the earlier rating.',
    })
    async rate(
        @Param('id', ParseIntPipe) id: number,
        @Body() body: AiFeedbackRequestDto,
        @Req() request: RequestWithUser,
    ): Promise<void> {
        const saved = await this.questionLog.rate(
            id,
            request.user.id,
            body.helpful,
        );
        if (!saved) throw new NotFoundException('Question not found');
    }

    @AnySignedInUser()
    @Get('status')
    @ApiOperation({
        summary:
            'Whether the assistant is switched on, and which model it uses',
    })
    @ApiResponse({ status: 200, type: AiStatusDto })
    getStatus(): AiStatusDto {
        return this.ask.status();
    }

    @AnySignedInUser()
    @Post('ask')
    @ApiOperation({
        summary: 'Ask the assistant a question',
        description:
            "Answers only from approved SOPs and cites the sections it used. One question in, one answer out - no conversation history. For an email or WhatsApp draft, `question` is the customer's message and the optional `staffNotes` holds the staff member's instructions for the reply (refused in procedures mode). Subject to a per-user rate and daily allowance (429) and a company-wide daily spend limit (503).",
    })
    @ApiResponse({ status: 201, type: AskResponseDto })
    async askQuestion(
        @Body() body: AskRequestDto,
        @Req() request: RequestWithUser,
        @Res({ passthrough: true }) response: Response,
    ): Promise<AskResponseDto> {
        await this.assertMayUse(request, body.mode);
        return this.ask.ask(body, actorOf(request), cancelOnClose(response));
    }

    @AnySignedInUser()
    @Post('ask/stream')
    @HttpCode(200)
    @ApiOperation({
        summary: 'Ask the assistant, streaming the answer as it is written',
        description:
            'Server-sent events (AskStreamEvent): `delta` pieces, then `done` with the validated answer, which replaces what was streamed. Problems found before the first byte (limits, switched off, out of credit) are ordinary HTTP errors; later ones arrive as an `error` event. Read it with fetch - EventSource cannot POST or send the Authorization header.',
    })
    async askQuestionStream(
        @Body() body: AskRequestDto,
        @Req() request: RequestWithUser,
        @Res() response: Response,
    ): Promise<void> {
        // Before the stream opens, so a refusal is an ordinary 403 rather than an `error` event.
        await this.assertMayUse(request, body.mode);
        return this.streams.pipe(
            this.ask.askStream(body, actorOf(request), cancelOnClose(response)),
            response,
        );
    }
}
