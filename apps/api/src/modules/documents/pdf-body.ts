import {
    PayloadTooLargeException,
    UnsupportedMediaTypeException,
} from '@nestjs/common';
import type { Request } from 'express';
import { MAX_PDF_BYTES } from './correction/pdf-doc';

/** Reads the request body as PDF bytes, stopping as soon as it passes the cap. */
export async function readPdfBody(req: Request): Promise<Buffer> {
    if (!req.is('application/pdf')) {
        throw new UnsupportedMediaTypeException(
            'Send the file as application/pdf.',
        );
    }
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req as AsyncIterable<Buffer>) {
        size += chunk.length;
        if (size > MAX_PDF_BYTES) {
            throw new PayloadTooLargeException('The file is larger than 5 MB.');
        }
        chunks.push(chunk);
    }
    return Buffer.concat(chunks);
}
