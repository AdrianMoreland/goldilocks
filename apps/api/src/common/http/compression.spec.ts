import express from 'express';
import request from 'supertest';
import { compressionMiddleware } from './compression';

function app() {
    const a = express();
    a.use(compressionMiddleware());
    a.get('/big', (_req, res) => res.json({ rows: 'x'.repeat(5000) }));
    a.get('/small', (_req, res) => res.json({ ok: true }));
    a.get('/sse', (_req, res) => {
        res.set('Content-Type', 'text/event-stream');
        res.end(`data: ${'x'.repeat(5000)}\n\n`);
    });
    return a;
}

describe('compressionMiddleware', () => {
    it('gzips large JSON', async () => {
        const res = await request(app())
            .get('/big')
            .set('Accept-Encoding', 'gzip');
        expect(res.headers['content-encoding']).toBe('gzip');
    });
    it('leaves small responses alone', async () => {
        const res = await request(app())
            .get('/small')
            .set('Accept-Encoding', 'gzip');
        expect(res.headers['content-encoding']).toBeUndefined();
    });
    it('never compresses event streams', async () => {
        const res = await request(app())
            .get('/sse')
            .set('Accept-Encoding', 'gzip')
            .buffer(true)
            .parse((r, cb) => {
                let d = '';
                r.on('data', (c) => (d += c));
                r.on('end', () => cb(null, d));
            });
        expect(res.headers['content-encoding']).toBeUndefined();
    });
});
