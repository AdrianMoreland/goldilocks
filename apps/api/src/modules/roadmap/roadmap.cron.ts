import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { RoadmapScopeService } from './roadmap-scope.service';

const ACTOR = 'roadmap-schedule';

/**
 * 06:15 Dublin. A safety-net pull of the scope files from the state repository (the webhook that used to
 * do this is gone, so this is the only scheduled refresh; the Refresh button does it on demand).
 */
@Injectable()
export class RoadmapCron {
    constructor(private readonly scope: RoadmapScopeService) {}

    @Cron('15 6 * * *', { timeZone: 'Europe/Dublin' })
    async daily() {
        await this.scope.autoRefresh(ACTOR);
    }
}
