import express, { json } from 'express';
import request from 'supertest';
import {
    DEFAULT_JSON_LIMIT,
    IMPORT_BODY_ROUTES,
    registerBodyParsers,
} from './body-limits';

const MB = 1024 * 1024;

function app() {
    const a = express();
    // Stands in for the Nest adapter: use() is express's, useBodyParser() installs express.json.
    registerBodyParsers({
        use: (...args: unknown[]) =>
            (a.use as (...x: unknown[]) => void)(...args),
        useBodyParser: (_type: 'json', options?: object) => {
            a.use(json(options));
            return undefined as never;
        },
    } as never);
    a.post('/login', (req, res) =>
        res.json({ len: req.body?.pad?.length ?? 0 }),
    );
    a.post('/stocktake/:id/bars/import', (req, res) =>
        res.json({ len: req.body?.pad?.length ?? 0 }),
    );
    a.post('/tradesheet-import/preview', (req, res) =>
        res.json({ len: req.body?.pad?.length ?? 0 }),
    );
    return a;
}

const body = (bytes: number) => ({ pad: 'x'.repeat(bytes) });

describe('registerBodyParsers', () => {
    it('uses a 1mb default', () => {
        expect(DEFAULT_JSON_LIMIT).toBe('1mb');
    });

    it('accepts a normal route body under 1mb', async () => {
        const res = await request(app())
            .post('/login')
            .send(body(MB - 1024));
        expect(res.status).toBe(200);
    });

    it('rejects a normal route body over 1mb with 413', async () => {
        const res = await request(app())
            .post('/login')
            .send(body(MB + 1024));
        expect(res.status).toBe(413);
    });

    it('accepts a large body on an import route', async () => {
        const res = await request(app())
            .post('/tradesheet-import/preview')
            .send(body(5 * MB));
        expect(res.status).toBe(200);
        expect(res.body.len).toBe(5 * MB);
    });

    it('accepts a large body on a parameterised import route', async () => {
        const res = await request(app())
            .post('/stocktake/12/bars/import')
            .send(body(2 * MB));
        expect(res.status).toBe(200);
    });

    it('still caps import routes at 10mb', async () => {
        const res = await request(app())
            .post('/tradesheet-import/preview')
            .send(body(10 * MB + 1024));
        expect(res.status).toBe(413);
    });

    it('lists only import routes', () => {
        expect(IMPORT_BODY_ROUTES).not.toContain('/auth/login');
        expect(new Set(IMPORT_BODY_ROUTES).size).toBe(
            IMPORT_BODY_ROUTES.length,
        );
    });
});
