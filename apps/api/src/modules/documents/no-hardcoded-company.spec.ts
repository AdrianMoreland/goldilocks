import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { COMPANY } from '@goldilocks/shared-types';

function sources(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const p = join(dir, name);
        if (statSync(p).isDirectory())
            return name === 'assets' ? [] : sources(p);
        return p.endsWith('.ts') && !p.endsWith('.spec.ts') ? [p] : [];
    });
}

describe('document renderers', () => {
    it('never hard-code a company line; they come from the company record', () => {
        const lines = [
            COMPANY.legalName,
            COMPANY.tradingName,
            COMPANY.phone,
            COMPANY.website,
            ...COMPANY.address,
        ];
        const offenders = sources(__dirname).filter((f) => {
            const code = readFileSync(f, 'utf8');
            return lines.some((l) => code.includes(l));
        });
        expect(offenders).toEqual([]);
    });
});
