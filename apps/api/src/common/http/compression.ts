import compression from 'compression';
import type { Request, RequestHandler, Response } from 'express';

/**
 * gzip/deflate for JSON responses over 1kb. Server-sent events are left alone: the AI answer stream
 * must reach the browser event by event, and a compressor would buffer it. The library already skips
 * responses that carry a Content-Encoding, so a proxy that encodes first is not compressed twice.
 */
export function compressionMiddleware(): RequestHandler {
    return compression({
        threshold: 1024,
        filter: (req: Request, res: Response) => {
            const type = String(res.getHeader('Content-Type') ?? '');
            if (type.includes('text/event-stream')) return false;
            return compression.filter(req, res);
        },
    });
}
