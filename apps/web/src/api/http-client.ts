import { toast } from 'sonner';
import { API_URL } from '@/api/base';
import { flushClientErrors, recordClientError } from '@/lib/error-log';
import { authorizedFetch } from '@/lib/session';

/**
 * Thrown for every failed request. `logged` tells global handlers (window
 * unhandledrejection, the error boundary) that this failure is already in
 * the error log and the user already saw a toast.
 */
export class ApiError extends Error {
    readonly logged = true;

    constructor(
        message: string,
        readonly status: number | null,
        readonly reference: string,
    ) {
        super(message);
        this.name = 'ApiError';
    }
}

/** The API's error bodies: {statusCode, message, reference?}; message may be an array (validation). */
async function readErrorBody(res: Response): Promise<{ message: string; reference: string | null; raw: string }> {
    const raw = await res.text();
    try {
        const body = JSON.parse(raw) as { message?: unknown; reference?: unknown };
        const message = Array.isArray(body.message) ? body.message.join('; ') : typeof body.message === 'string' ? body.message : '';
        return { message, reference: typeof body.reference === 'string' ? body.reference : null, raw };
    } catch {
        return { message: raw.slice(0, 300), reference: null, raw };
    }
}

/**
 * One JSON request: a path goes on the API address, the session token is attached, and every failure ends
 * in an ApiError. `quiet`: no toast and no error-log entry, for calls whose screen shows the failure itself.
 */
export async function request<T = unknown>(url: string, options?: RequestInit, { quiet = false } = {}): Promise<T> {
    const headers = new Headers(options?.headers || {});
    const isFormData = options?.body instanceof FormData;
    if (!isFormData && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');

    const finalUrl = url.startsWith('http') ? url : `${API_URL}${url}`;
    const method = (options?.method ?? 'GET').toUpperCase();

    const send = async () => {
        try {
            return await authorizedFetch(finalUrl, { ...options, headers });
        } catch (err) {
            // fetch only rejects when no response arrived at all: API down,
            // network dropped, CORS, DNS. (It used to share one catch with
            // HTTP errors, so a server 500 also showed "Connection error".)
            if (err instanceof DOMException && err.name === 'AbortError') throw err;
            if (quiet) throw new ApiError("Couldn't reach the server", null, '');
            const reference = recordClientError({
                kind: 'network',
                message: "Couldn't reach the server",
                detail: `${method} ${finalUrl}\n${err instanceof Error ? err.message : String(err)}\nBrowser online: ${navigator.onLine}`,
                method,
                path: url,
            });
            toast.error("Can't reach the server", {
                description: `Check the connection, then try again. Ref ${reference}`,
            });
            throw new ApiError("Couldn't reach the server", null, reference);
        }
    };

    const res = await send();

    if (!res.ok) {
        const { message, reference: serverReference, raw } = await readErrorBody(res);
        if (quiet) throw new ApiError(message || `HTTP ${res.status}`, res.status, serverReference ?? '');
        const serverFault = res.status >= 500;
        const reference = recordClientError({
            kind: 'http',
            severity: serverFault ? 'error' : 'warning',
            message: message || `Request failed (${res.status})`,
            detail: `${method} ${finalUrl}\n${raw.slice(0, 2000)}`,
            statusCode: res.status,
            method,
            path: url,
            // A 5xx with a reference is already in the server log - keep
            // it here for this browser's history, but don't send a copy.
            reference: serverReference ?? undefined,
            reportable: serverFault && !serverReference,
        });

        if (serverFault) {
            toast.error(message || 'Something went wrong on the server.', {
                description: `Ref ${reference} - details in Admin panel → Error log.`,
            });
        } else {
            toast.error(message || `Request failed (${res.status})`);
        }
        throw new ApiError(message || `HTTP ${res.status}`, res.status, reference);
    }

    // The API is answering - a good moment to send anything recorded while it wasn't.
    void flushClientErrors();

    const ct = res.headers.get('Content-Type');
    return ct?.includes('application/json') ? (await res.json()) as T : (await res.text() as unknown as T);
}

/** A PDF as bytes and the file name the server chose. JSON helpers would read a PDF as text. */
export async function requestFile(
    path: string,
    fallbackName: string,
    init?: RequestInit,
): Promise<{ blob: Blob; filename: string }> {
    const res = await authorizedFetch(`${API_URL}${path}`, init);
    if (!res.ok) {
        let message = `Request failed (${res.status})`;
        try {
            const body = (await res.json()) as { message?: unknown };
            if (typeof body.message === 'string') message = body.message;
        } catch {
            /* keep the status line */
        }
        throw new ApiError(message, res.status, '');
    }
    const named = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '');
    return { blob: await res.blob(), filename: named?.[1] ?? fallbackName };
}

/** Sends a PDF as the raw request body and returns the JSON answer. */
export async function postPdf(path: string, file: File): Promise<unknown> {
    const res = await authorizedFetch(`${API_URL}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/pdf' },
        body: file,
    });
    const body = (await res.json().catch(() => ({}))) as { message?: unknown };
    if (!res.ok) {
        throw new ApiError(typeof body.message === 'string' ? body.message : `Request failed (${res.status})`, res.status, '');
    }
    return body;
}
