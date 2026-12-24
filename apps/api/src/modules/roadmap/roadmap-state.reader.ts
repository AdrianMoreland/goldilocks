import { ROADMAP_SCOPE_FILES } from '@goldilocks/shared-types';
import { SECOND_MS } from '../../common/utils/durations';

/** Where the roadmap lives in the state repository, unless the environment says otherwise. */
export const STATE_DEFAULTS = {
    repo: 'AdrianMoreland/adrian-claude-kit-private',
    branch: 'main',
    dir: 'roadmaps/goldilocks',
} as const;

const API = 'https://api.github.com';
const TIMEOUT_MS = 10 * SECOND_MS;

/** Where each scope file sits inside the state folder (the NOW file keeps its name there). */
const STATE_NAMES: Record<string, string> = {
    features: 'features.md',
    fixes: 'fixes.md',
    ops: 'ops.md',
    decisions: 'decisions.md',
    now: 'NOW.md',
};

/** True while the roadmap is read from the state repository (ROADMAP_STATE_TOKEN is set); the old pull and push of docs/ROADMAP.md are then off. */
export function roadmapFromStateRepo(
    env: NodeJS.ProcessEnv = process.env,
): boolean {
    return roadmapStateTarget(env) !== null;
}

export const STATE_ONLY_MESSAGE =
    'The roadmap is read from the state repository (ROADMAP_STATE_TOKEN is set), so pull and push of docs/ROADMAP.md are switched off.';

export interface RoadmapStateTarget {
    token: string;
    repo: string;
    branch: string;
    dir: string;
}

export interface RoadmapStateRead {
    commit: string;
    /** Content under the paths `bundleScopeFiles` expects, so the bundle parses like any scope bundle. */
    files: { path: string; content: string }[];
}

/** The state folder settings from the environment; null while no read token is set (the fallback path). */
export function roadmapStateTarget(
    env: NodeJS.ProcessEnv = process.env,
): RoadmapStateTarget | null {
    const token = env.ROADMAP_STATE_TOKEN?.trim();
    if (!token) return null;
    return {
        token,
        repo: env.ROADMAP_STATE_REPO?.trim() || STATE_DEFAULTS.repo,
        branch: env.ROADMAP_STATE_BRANCH?.trim() || STATE_DEFAULTS.branch,
        dir: (env.ROADMAP_STATE_DIR?.trim() || STATE_DEFAULTS.dir).replace(
            /^\/+|\/+$/g,
            '',
        ),
    };
}

/**
 * Reads the roadmap folder of the state repository at one commit: the branch is resolved to a commit
 * first and every file is read at that commit, so the files always belong together. Throws on any
 * failure (no token rights, a missing required file, a timeout); the caller falls back.
 */
export async function readRoadmapState(
    target: RoadmapStateTarget,
    fetchImpl: typeof fetch = fetch,
): Promise<RoadmapStateRead> {
    const headers = (accept: string) => ({
        Authorization: `Bearer ${target.token}`,
        Accept: accept,
        'X-GitHub-Api-Version': '2022-11-28',
    });
    const get = async (url: string, accept: string, allow404 = false) => {
        const res = await fetchImpl(url, {
            headers: headers(accept),
            signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (allow404 && res.status === 404) return null;
        if (!res.ok)
            throw new Error(`GitHub answered ${res.status} for ${url}`);
        return res.text();
    };

    const base = `${API}/repos/${target.repo}`;
    const commit = (
        await get(
            `${base}/commits/${encodeURIComponent(target.branch)}`,
            'application/vnd.github.sha',
        )
    )?.trim();
    if (!commit) throw new Error('The state repository gave no commit.');

    const files: RoadmapStateRead['files'] = [];
    for (const f of ROADMAP_SCOPE_FILES) {
        const name = STATE_NAMES[f.key];
        const content = await get(
            `${base}/contents/${target.dir}/${name}?ref=${commit}`,
            'application/vnd.github.raw+json',
            !f.required,
        );
        if (content !== null && content !== undefined)
            files.push({ path: f.path, content });
    }
    return { commit, files };
}
