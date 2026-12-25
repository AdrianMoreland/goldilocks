import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { NewsList } from '@goldilocks/shared-types';
import { RequiresPermission } from '../../common/decorators/permission.decorator';
import { NewsService } from './news.service';

@ApiTags('news')
@ApiBearerAuth()
@RequiresPermission('page.news')
@Controller('news')
export class NewsController {
    constructor(private readonly service: NewsService) {}

    @Get()
    @ApiOperation({ summary: 'Market news headlines from fixed public feeds' })
    list(): Promise<NewsList> {
        return this.service.list();
    }
}
