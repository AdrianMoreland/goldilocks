import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Test } from '@nestjs/testing';
import {
    bundleScopeFiles,
    countTasks,
    parseRoadmap,
    parseScopeBundle,
} from '@goldilocks/shared-types';
import { GITHUB } from '../../infrastructure/github/github.port';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import { RoadmapScopeService } from './roadmap-scope.service';
import { readRoadmapState, roadmapStateTarget } from './roadmap-state.reader';

const FIXTURES = join(__dirname, '__fixtures__');
const STATE_DIR = join(FIXTURES, 'roadmap-state');
const OLD_FILE = readFileSync(join(FIXTURES, 'old-roadmap.md'), 'utf8');
const COMMIT = 'abc1234def5678abc1234def5678abc1234def56';

/** A GitHub that serves the fixture folder, as the contents API and the sha media type would. */
function fakeGithub(overrides: { status?: number } = {}) {
    return jest.fn((url: string) => {
        const u = url;
        if (overrides.status)
            return Promise.resolve(
                new Response('no', { status: overrides.status }),
            );
        if (u.includes('/commits/'))
            return Promise.resolve(new Response(COMMIT));
        const name =
            /\/contents\/roadmaps\/goldilocks\/([^?]+)\?ref=(.+)$/.exec(u);
        if (!name || name[2] !== COMMIT)
            return Promise.resolve(new Response('missing', { status: 404 }));
        return Promise.resolve(
            new Response(readFileSync(join(STATE_DIR, name[1]), 'utf8')),
        );
    }) as unknown as typeof fetch & jest.Mock;
}

/** Item and task counts the page shows, from the old numbered file. */
function oldCounts() {
    const sections = parseRoadmap(OLD_FILE).filter((s) => s.id !== null);
    let done = 0;
    let total = 0;
    for (const s of sections) {
        const c = countTasks(s.tasks);
        done += c.done;
        total += c.total;
    }
    return { items: sections.length, done, total };
}

function newCounts(view: ReturnType<typeof parseScopeBundle>) {
    return {
        items: view.items.length,
        done: view.items.reduce(
            (n, i) => n + i.tasks.filter((t) => t.checked).length,
            0,
        ),
        total: view.items.reduce((n, i) => n + i.tasks.length, 0),
    };
}

describe('roadmapStateTarget', () => {
    it('is null while no token is set', () => {
        expect(roadmapStateTarget({})).toBeNull();
        expect(roadmapStateTarget({ ROADMAP_STATE_TOKEN: '  ' })).toBeNull();
    });

    it('defaults the repository, branch and folder', () => {
        expect(roadmapStateTarget({ ROADMAP_STATE_TOKEN: 't' })).toMatchObject({
            token: 't',
            branch: 'main',
            dir: 'roadmaps/goldilocks',
        });
    });
});

describe('readRoadmapState', () => {
    const target = roadmapStateTarget({ ROADMAP_STATE_TOKEN: 'secret' })!;

    it('reads every file at one commit with the token', async () => {
        const fetchImpl = fakeGithub();
        const read = await readRoadmapState(target, fetchImpl);
        expect(read.commit).toBe(COMMIT);
        expect(read.files.map((f) => f.path)).toEqual([
            'docs/roadmap/features.md',
            'docs/roadmap/fixes.md',
            'docs/roadmap/ops.md',
            'docs/roadmap/decisions.md',
            'docs/NOW.md',
        ]);
        for (const call of fetchImpl.mock.calls) {
            expect(call[1].headers.Authorization).toBe('Bearer secret');
        }
    });

    it('rejects when GitHub refuses', async () => {
        await expect(
            readRoadmapState(target, fakeGithub({ status: 401 })),
        ).rejects.toThrow(/401/);
    });

    it('rejects when the network fails', async () => {
        const down = jest
            .fn()
            .mockRejectedValue(new Error('offline')) as unknown as typeof fetch;
        await expect(readRoadmapState(target, down)).rejects.toThrow('offline');
    });

    it('gives the same item and task counts as the old file', async () => {
        const read = await readRoadmapState(target, fakeGithub());
        const view = parseScopeBundle(bundleScopeFiles(read.files));
        expect(newCounts(view)).toEqual(oldCounts());
        expect(oldCounts()).toEqual({ items: 4, done: 4, total: 10 });
    });

    it('keeps the group line out of the item text', async () => {
        const read = await readRoadmapState(target, fakeGithub());
        const view = parseScopeBundle(bundleScopeFiles(read.files));
        expect(view.items.every((i) => !i.body.includes('group:'))).toBe(true);
        expect(view.items.find((i) => i.id === 'F-01')?.was).toBe('0.1');
    });
});

describe('RoadmapScopeService with the state repository', () => {
    const env = { ...process.env };
    const tx = {
        roadmapDocument: { create: jest.fn(), updateMany: jest.fn() },
    };
    const prisma = {
        roadmapDocument: { findUnique: jest.fn() },
        $transaction: jest.fn(),
    };
    const github = { isConfigured: jest.fn(), readFile: jest.fn() };
    let service: RoadmapScopeService;
    let stored: string | null;

    beforeEach(async () => {
        jest.resetAllMocks();
        process.env = { ...env };
        delete process.env.ROADMAP_SOURCE;
        delete process.env.ROADMAP_STATE_TOKEN;
        stored = null;
        github.isConfigured.mockReturnValue(false);
        prisma.roadmapDocument.findUnique.mockImplementation(() =>
            Promise.resolve(
                stored === null
                    ? null
                    : {
                          markdown: stored,
                          version: 1,
                          updatedBy: 'boss',
                          updatedAt: new Date(),
                      },
            ),
        );
        prisma.$transaction.mockImplementation(
            (fn: (t: typeof tx) => unknown) => fn(tx),
        );
        tx.roadmapDocument.create.mockImplementation(
            ({ data }: { data: { markdown: string } }) => {
                stored = data.markdown;
                return Promise.resolve({});
            },
        );
        const moduleRef = await Test.createTestingModule({
            providers: [
                RoadmapScopeService,
                { provide: PrismaService, useValue: prisma },
                { provide: AuditLogService, useValue: { record: jest.fn() } },
                { provide: GITHUB, useValue: github },
            ],
        }).compile();
        service = moduleRef.get(RoadmapScopeService);
    });

    afterEach(() => jest.restoreAllMocks());
    afterAll(() => {
        process.env = env;
    });

    it('stays off, so the page shows docs/ROADMAP.md, while the token is unset', async () => {
        const spy = jest.spyOn(global, 'fetch');
        await service.autoRefresh('startup');
        expect(spy).not.toHaveBeenCalled();
        expect((await service.get()).enabled).toBe(false);
    });

    it('pulls once when the API starts, only while the state token is set', async () => {
        const nodeEnv = process.env.NODE_ENV;
        process.env.NODE_ENV = 'production';
        try {
            const spy = jest.spyOn(global, 'fetch');
            service.onApplicationBootstrap();
            await Promise.resolve();
            expect(spy).not.toHaveBeenCalled(); // token unset: nothing is fetched
            process.env.ROADMAP_STATE_TOKEN = 'secret';
            spy.mockImplementation(fakeGithub());
            const pull = jest.spyOn(service, 'autoRefresh');
            service.onApplicationBootstrap();
            expect(pull).toHaveBeenCalledWith('startup');
            await pull.mock.results[0].value;
            expect((await service.get()).enabled).toBe(true);
        } finally {
            process.env.NODE_ENV = nodeEnv;
        }
    });

    it('serves the state copy with the same counts as the old file once pulled', async () => {
        process.env.ROADMAP_STATE_TOKEN = 'secret';
        jest.spyOn(global, 'fetch').mockImplementation(fakeGithub());
        expect((await service.get()).enabled).toBe(false); // nothing stored yet: fallback until the first pull
        await service.autoRefresh('startup');
        const scope = await service.get();
        expect(scope.enabled).toBe(true);
        expect(scope.commit).toBe(COMMIT);
        expect(newCounts(scope.view)).toEqual(oldCounts());
    });

    it('falls back to the docs/ROADMAP.md page when the fetch fails and nothing is stored', async () => {
        process.env.ROADMAP_STATE_TOKEN = 'secret';
        jest.spyOn(global, 'fetch').mockImplementation(
            fakeGithub({ status: 500 }),
        );
        await expect(service.autoRefresh('startup')).resolves.toBeUndefined();
        expect(prisma.$transaction).not.toHaveBeenCalled();
        expect((await service.get()).enabled).toBe(false);
    });

    it('keeps the last stored copy when a later fetch fails', async () => {
        process.env.ROADMAP_STATE_TOKEN = 'secret';
        jest.spyOn(global, 'fetch').mockImplementation(fakeGithub());
        await service.autoRefresh('startup');
        jest.spyOn(global, 'fetch').mockRejectedValue(new Error('offline'));
        await expect(service.autoRefresh('cron')).resolves.toBeUndefined();
        const scope = await service.get();
        expect(scope.enabled).toBe(true);
        expect(newCounts(scope.view)).toEqual(oldCounts());
    });
});
