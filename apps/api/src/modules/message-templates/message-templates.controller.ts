import {
    Body,
    Controller,
    Delete,
    Get,
    HttpCode,
    Param,
    ParseIntPipe,
    Patch,
    Post,
    Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { MessageTemplate } from '@goldilocks/shared-types';
import { Roles } from '../../common/decorators/roles.decorator';
import { MessageTemplateInputDto } from '../../common/dto/dtos';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import { MessageTemplatesService } from './message-templates.service';

/** Stored message wording. Admin only, reading included, until a screen for staff uses it. */
@ApiTags('message-templates')
@ApiBearerAuth()
@Roles('admin')
@Controller('message-templates')
export class MessageTemplatesController {
    constructor(private readonly service: MessageTemplatesService) {}

    @Get()
    @ApiOperation({ summary: 'List message templates (admin)' })
    list(): Promise<MessageTemplate[]> {
        return this.service.list();
    }

    @Post()
    @ApiOperation({ summary: 'Create a message template (admin)' })
    create(
        @Body() body: MessageTemplateInputDto,
        @Req() req: RequestWithUser,
    ): Promise<MessageTemplate> {
        return this.service.create(body, req.user.email);
    }

    @Patch(':id')
    @ApiOperation({ summary: 'Change a message template (admin)' })
    update(
        @Param('id', ParseIntPipe) id: number,
        @Body() body: MessageTemplateInputDto,
        @Req() req: RequestWithUser,
    ): Promise<MessageTemplate> {
        return this.service.update(id, body, req.user.email);
    }

    @Delete(':id')
    @HttpCode(204)
    @ApiOperation({ summary: 'Delete a message template (admin)' })
    async remove(
        @Param('id', ParseIntPipe) id: number,
        @Req() req: RequestWithUser,
    ): Promise<void> {
        await this.service.remove(id, req.user.email);
    }
}
