import { describe, expect, it } from 'vitest';
import { ApiError } from '@/api/http-client';
import { isEditConflict } from './use-knowledge-admin.hook';

describe('isEditConflict', () => {
    it('is true for a 409 from the API', () => {
        expect(isEditConflict(new ApiError('changed by someone else', 409, 'ref'))).toBe(true);
    });

    it('is false for other failures', () => {
        expect(isEditConflict(new ApiError('bad', 400, 'ref'))).toBe(false);
        expect(isEditConflict(new ApiError('offline', null, 'ref'))).toBe(false);
        expect(isEditConflict(new Error('409'))).toBe(false);
    });
});
