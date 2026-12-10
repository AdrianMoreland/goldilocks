import { ReplyStyleService } from './reply-style.service';

function build(row: unknown) {
    const tx = { companySetting: { upsert: jest.fn() } };
    const prisma = {
        companySetting: { findUnique: jest.fn(async () => row) },
        $transaction: jest.fn(async (fn: (t: typeof tx) => Promise<void>) =>
            fn(tx),
        ),
    };
    const audit = { record: jest.fn() };
    const service = new ReplyStyleService(prisma as never, audit as never);
    return { service, prisma, tx, audit };
}

describe('ReplyStyleService', () => {
    it('loads null when there is no row or it is malformed', async () => {
        expect(await build(null).service.load()).toBeNull();
        expect(await build({ value: { guide: 1 } }).service.load()).toBeNull();
    });

    it('loads the saved style', async () => {
        const value = { guide: 'g', examples: 'e' };
        expect(await build({ value }).service.load()).toEqual(value);
    });

    it('shows empty text and no author when nothing is saved', async () => {
        expect(await build(null).service.get()).toEqual({
            guide: '',
            examples: '',
            updatedAt: null,
            updatedBy: null,
        });
    });

    it('saves under the key, records who, and audits sizes only', async () => {
        const row = {
            value: { guide: 'secret guide', examples: 'x' },
            updatedBy: 'a@b.ie',
            updatedAt: new Date('2026-12-09T10:00:00Z'),
        };
        const { service, tx, audit } = build(row);

        const saved = await service.save(row.value, 'a@b.ie');

        expect(tx.companySetting.upsert).toHaveBeenCalledWith(
            expect.objectContaining({ where: { key: 'ai.replyStyle' } }),
        );
        expect(audit.record).toHaveBeenCalledWith(
            'a@b.ie',
            'settings',
            expect.not.stringContaining('secret'),
            tx,
        );
        expect(saved.updatedBy).toBe('a@b.ie');
        expect(saved.updatedAt).toBe('2026-12-09T10:00:00.000Z');
    });
});
