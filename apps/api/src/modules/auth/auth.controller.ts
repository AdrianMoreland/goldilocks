import {
    Body,
    Controller,
    Get,
    HttpCode,
    HttpStatus,
    Param,
    ParseUUIDPipe,
    Patch,
    Post,
    Put,
    Req,
    UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { RequestMetricsService } from '../request-metrics/request-metrics.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import {
    AnySignedInUser,
    Roles,
} from '../../common/decorators/roles.decorator';
import { Public } from '../../common/decorators/public.decorator';
import {
    AcceptInviteRequestDto,
    CreateUserRequestDto,
    LoginRequestDto,
    LoginResponseDto,
    RefreshRequestDto,
    SessionUserDto,
    InviteUserRequestDto,
    SetUserBranchRequestDto,
    UiSettingsRequestDto,
} from '../../common/dto/dtos';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import { MINUTE_MS } from '../../common/utils/durations';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
    constructor(
        private readonly authService: AuthService,
        private readonly metrics: RequestMetricsService,
    ) {}

    // Public write: tight, per IP, to make password guessing impractical.
    @Public()
    @Throttle({ default: { limit: 10, ttl: MINUTE_MS } })
    @Post('login')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Login with email & password' })
    async login(@Body() body: LoginRequestDto): Promise<LoginResponseDto> {
        try {
            const result = await this.authService.login(
                body.email,
                body.password,
            );
            this.metrics.recordLogin(true);
            return result;
        } catch (error) {
            this.metrics.recordLogin(false);
            throw error;
        }
    }

    // Public because it is called when the access token has already expired; the refresh token is the credential.
    @Public()
    @Throttle({ default: { limit: 30, ttl: MINUTE_MS } })
    @Post('refresh')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Exchange a refresh token for a new session' })
    async refresh(@Body() body: RefreshRequestDto): Promise<LoginResponseDto> {
        return this.authService.refresh(body.refreshToken);
    }

    // Public because the person has no password yet; the token from their invite email is the credential.
    @Public()
    @Throttle({ default: { limit: 10, ttl: 60_000 } })
    @Post('accept-invite')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({
        summary: 'Set a first password from an invite link and sign in',
    })
    async acceptInvite(
        @Body() body: AcceptInviteRequestDto,
    ): Promise<LoginResponseDto> {
        return this.authService.acceptInvite(body.accessToken, body.password);
    }

    @AnySignedInUser()
    @Get('me')
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Current session user' })
    async me(@Req() req: RequestWithUser): Promise<SessionUserDto> {
        const me = await this.authService.me(req.user.id);
        // While an admin views the app as someone else, report that view (so the web app hides what it would hide)
        // but keep canViewAs true so the switcher stays.
        if (!req.viewAs) return me;
        return {
            ...me,
            admin: false,
            role: req.user.role,
            branch: req.user.branch,
            viewAs: req.viewAs,
        };
    }

    @AnySignedInUser()
    @Put('me/ui-settings')
    @HttpCode(204)
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth()
    @ApiOperation({
        summary: 'Save the look the current user chose',
        description:
            'Light or dark plus the theme editor settings, stored on the account so they follow the person to any browser.',
    })
    async saveUiSettings(
        @Req() req: RequestWithUser,
        @Body() body: UiSettingsRequestDto,
    ): Promise<void> {
        await this.authService.saveUiSettings(req.user.id, body);
    }

    @Post('admin/users')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Create a new staff account (admin)' })
    async createUser(
        @Body() body: CreateUserRequestDto,
        @Req() req: RequestWithUser,
    ): Promise<SessionUserDto> {
        return this.authService.createUser(body, req.user.email);
    }

    @Post('admin/users/invite')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOperation({
        summary: 'Invite a new staff member by email (admin)',
        description:
            'Creates the account and emails a link to set a password. Needs the invite email template and site URL set in Supabase.',
    })
    async inviteUser(
        @Body() body: InviteUserRequestDto,
        @Req() req: RequestWithUser,
    ): Promise<SessionUserDto> {
        return this.authService.inviteUser(body, req.user.email);
    }

    @Patch('admin/users/:id/branch')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOperation({
        summary: "Set a staff member's branch (admin)",
        description:
            'UK branches lose the Pricing Workbook and see only SOPs classified for everyone. No branch behaves as an Irish branch.',
    })
    async setUserBranch(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() body: SetUserBranchRequestDto,
        @Req() req: RequestWithUser,
    ): Promise<SessionUserDto> {
        return this.authService.setUserBranch(
            id,
            body.branchId,
            req.user.email,
        );
    }
}
