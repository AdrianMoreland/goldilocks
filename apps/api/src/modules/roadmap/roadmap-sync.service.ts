import { Inject, Injectable, Logger } from '@nestjs/common';
import { mergeRoadmap, type RoadmapSyncStatus } from '@goldilocks/shared-types';
import {
    GITHUB,
    type GithubPort,
} from '../../infrastructure/github/github.port';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { diffRoadmap, normalizeRoadmap } from './roadmap-file';
import { RoadmapService } from './roadmap.service';
import { APP_REPO_BRANCH } from './roadmap-branch';
import { roadmapFromStateRepo } from './roadmap-state.reader';

const FILE_PATH = 'docs/ROADMAP.md';
const BRANCH = APP_REPO_BRANCH;
const PREVIEW_LINES = 40;

/**
 * Read-only: how the app's roadmap compares with `docs/ROADMAP.md` on main (roadmap 1.20, slice 1).
 * It never throws for a GitHub problem: the page shows the state `unavailable` and the reason instead.
 */
@Injectable()
export class RoadmapSyncService {
    private readonly logger = new Logger(RoadmapSyncService.name);

    constructor(
        private readonly roadmap: RoadmapService,
        private readonly prisma: PrismaService,
        @Inject(GITHUB) private readonly github: GithubPort,
    ) {}

    async status(): Promise<RoadmapSyncStatus> {
        const app = await this.roadmap.get();
        const base: RoadmapSyncStatus = {
            state: 'unconfigured',
            repo: this.github.repo,
            branch: BRANCH,
            masterCommit: null,
            appVersion: app.version,
            appUpdatedAt: app.updatedAt,
            appOnlyLines: 0,
            masterOnlyLines: 0,
            preview: [],
            openSyncPr: null,
            tokenExpiresAt: null,
            error: null,
            appEditsToPush: null,
        };
        if (roadmapFromStateRepo() || !this.github.isConfigured()) return base;

        try {
            const [file, prs, state] = await Promise.all([
                this.github.readFile(FILE_PATH, BRANCH),
                this.github.listOpenPullRequests(),
                this.prisma.roadmapSyncState.findUnique({ where: { id: 1 } }),
            ]);
            const syncPr = prs.find(
                (p) =>
                    p.title.startsWith('[roadmap-sync]') ||
                    p.branch.startsWith('roadmap-sync/'),
            );
            const same =
                normalizeRoadmap(file.content) ===
                normalizeRoadmap(app.markdown);
            // diffRoadmap(from, to): `removed` are lines only in `from`, `added` lines only in `to`.
            const diff = same
                ? { added: 0, removed: 0, lines: [] as string[] }
                : diffRoadmap(file.content, app.markdown);
            return {
                ...base,
                state: same ? 'in-sync' : 'differs',
                masterCommit: file.commit,
                appOnlyLines: diff.added,
                masterOnlyLines: diff.removed,
                preview: diff.lines.slice(0, PREVIEW_LINES),
                openSyncPr: syncPr
                    ? {
                          number: syncPr.number,
                          title: syncPr.title,
                          url: syncPr.url,
                      }
                    : null,
                tokenExpiresAt:
                    this.github.tokenExpiresAt()?.toISOString() ?? null,
                appEditsToPush:
                    state && app.version > 0
                        ? mergeRoadmap(
                              state.baseMarkdown,
                              file.content,
                              app.markdown,
                          ).log.filter((e) => e.kind === 'to-file').length
                        : null,
            };
        } catch (e) {
            const message =
                e instanceof Error ? e.message : 'GitHub could not be read';
            this.logger.warn(`Roadmap sync status: ${message}`);
            return {
                ...base,
                state: 'unavailable',
                tokenExpiresAt:
                    this.github.tokenExpiresAt()?.toISOString() ?? null,
                error: message,
            };
        }
    }
}
