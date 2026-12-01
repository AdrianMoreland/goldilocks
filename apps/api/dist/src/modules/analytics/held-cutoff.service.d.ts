import { type HeldCutoff } from '@goldilocks/shared-types';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';
export declare class HeldCutoffService {
    private readonly prisma;
    private readonly audit;
    constructor(prisma: PrismaService, audit: AuditLogService);
    get(): Promise<HeldCutoff>;
    save(cutoff: HeldCutoff, actor: string): Promise<HeldCutoff>;
}
//# sourceMappingURL=held-cutoff.service.d.ts.map