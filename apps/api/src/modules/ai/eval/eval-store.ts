import { mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
    compareRuns,
    renderMarkdown,
    type Comparison,
    type Report,
} from './eval-harness';

const FILE = /^run-.+\.json$/;

/** The newest earlier run of the same kind (stub runs are only compared with stub runs). */
export async function loadPrevious(
    dir: string,
    modelMode: Report['scope']['modelMode'],
    exceptRunId: string,
): Promise<Report | null> {
    let names: string[];
    try {
        names = (await readdir(dir))
            .filter((n) => FILE.test(n))
            .sort()
            .reverse();
    } catch {
        return null;
    }
    for (const name of names) {
        try {
            const report = JSON.parse(
                await readFile(join(dir, name), 'utf8'),
            ) as Report;
            if (
                report.schemaVersion === 1 &&
                report.runId !== exceptRunId &&
                report.scope.modelMode === modelMode &&
                !report.partial
            )
                return report;
        } catch {
            // an unreadable file is not history
        }
    }
    return null;
}

/**
 * Writes the JSON and the Markdown summary. Written to a temporary name and renamed, so a stop or crash
 * never leaves half a file; called after every case, so the last write is the partial report.
 */
export async function writeReport(
    dir: string,
    report: Report,
    previous: Report | null,
): Promise<{ json: string; markdown: string; comparison: Comparison | null }> {
    await mkdir(dir, { recursive: true });
    const comparison = previous ? compareRuns(previous, report) : null;
    const stem = `run-${report.runId}`;
    const json = join(dir, `${stem}.json`);
    const markdown = join(dir, `${stem}.md`);
    await writeFile(`${json}.tmp`, `${JSON.stringify(report, null, 2)}\n`);
    await rename(`${json}.tmp`, json);
    await writeFile(`${markdown}.tmp`, renderMarkdown(report, comparison));
    await rename(`${markdown}.tmp`, markdown);
    return { json, markdown, comparison };
}
