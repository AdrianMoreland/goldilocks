import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import {
    ActivityController,
    AdminActivityController,
} from './activity.controller';
import { ActivityInterceptor } from './activity.interceptor';
import { ActivityService } from './activity.service';

/** Staff activity: recording (POST /activity + the write interceptor) and the admin Activity tab. */
@Module({
    imports: [AuthModule, PrismaModule, RedisModule],
    controllers: [ActivityController, AdminActivityController],
    providers: [
        ActivityService,
        { provide: APP_INTERCEPTOR, useClass: ActivityInterceptor },
    ],
    exports: [ActivityService],
})
export class ActivityModule {}
