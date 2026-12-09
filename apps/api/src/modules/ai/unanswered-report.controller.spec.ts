import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from '../../common/guards/roles.guard';
import { QuestionLogService } from './question-log.service';
import { UnansweredReportController } from './unanswered-report.controller';

function contextFor(user: object) {
    return {
        getHandler: () => () => undefined,
        getClass: () => UnansweredReportController,
        switchToHttp: () => ({ getRequest: () => ({ user }) }),
    } as unknown as ExecutionContext;
}

describe('UnansweredReportController', () => {
    const guard = new RolesGuard(new Reflector());

    it('lets an admin in', () => {
        expect(guard.canActivate(contextFor({ admin: true }))).toBe(true);
    });

    it.each([
        ['a manager', { admin: false, role: 'MANAGER' }],
        ['a staff member', { admin: false, role: 'STAFF' }],
    ])('turns away %s', (_label, user) => {
        expect(() => guard.canActivate(contextFor(user))).toThrow(
            ForbiddenException,
        );
    });

    it('passes the query to the question log', async () => {
        const report = {
            items: [],
            page: 1,
            pageSize: 20,
            total: 0,
            weeks: [],
        };
        const unanswered = jest.fn(async () => report);
        const controller = new UnansweredReportController({
            unanswered,
        } as unknown as QuestionLogService);
        const query = { status: 'uncited' as const, page: 2, pageSize: 5 };
        await expect(controller.unanswered(query)).resolves.toBe(report);
        expect(unanswered).toHaveBeenCalledWith(query);
    });
});
