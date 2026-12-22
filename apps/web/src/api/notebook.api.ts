import { z } from 'zod';
import type {
    NotebookContact,
    NotebookContactLookup,
    NotebookCustomer,
    NotebookNote,
    NotebookNoteCreate,
    NotebookNoteUpdate,
    NotebookQuote,
    NotebookQuoteCreate,
    NotebookRepriceRequest,
    NotebookSearchRequest,
    NotebookSearchResponse,
    NotebookTask,
    NotebookTaskUpdate,
    NotebookTodayResponse,
} from '@goldilocks/shared-types';
import { useApiClient } from '@/api/api-client';

/** The notebook's responses are typed in shared-types without Zod schemas, so only their outer shape is checked. */
const object = <T,>() => z.custom<T>((v) => typeof v === 'object' && v !== null);

/** Saving and deleting a note: the window shows how that went, and offline retries must not pile up toasts. */
const quiet = { quiet: true };

/** The signed-in person's own notes. Customer details travel in request bodies only, never in a URL. */
export function useNotebookApi() {
    const client = useApiClient();
    return {
        create: (body: NotebookNoteCreate) => client.post('/notebook/notes', body, object<NotebookNote>(), quiet),
        search: (body: Partial<NotebookSearchRequest>) => client.post('/notebook/notes/search', body, object<NotebookSearchResponse>()),
        get: (id: number) => client.get(`/notebook/notes/${id}`, object<NotebookNote>()),
        update: (id: number, body: NotebookNoteUpdate) => client.patch(`/notebook/notes/${id}`, body, object<NotebookNote>(), quiet),
        remove: (id: number) => client.del(`/notebook/notes/${id}`, z.unknown(), quiet),
        updateTask: (id: number, body: NotebookTaskUpdate) => client.patch(`/notebook/tasks/${id}`, body, object<NotebookTask>()),
        today: () => client.get('/notebook/today', object<NotebookTodayResponse>()),
        createQuote: (noteId: number, body: NotebookQuoteCreate) => client.post(`/notebook/notes/${noteId}/quotes`, body, object<NotebookQuote>()),
        reprice: (quoteId: number, body: NotebookRepriceRequest) => client.post(`/notebook/quotes/${quoteId}/reprice`, body, object<NotebookQuote>()),
        markSent: (quoteId: number) => client.post(`/notebook/quotes/${quoteId}/sent`, {}, object<NotebookQuote>()),
        findContacts: (body: NotebookContactLookup) => client.post('/notebook/contacts/lookup', body, object<NotebookContact[]>()),
        findCustomers: (q: string) => client.post('/notebook/customers/lookup', { q }, object<NotebookCustomer[]>()),
    };
}
