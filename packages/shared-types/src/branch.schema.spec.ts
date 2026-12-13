import { describe, expect, it } from 'vitest';
import { UpdateBranchRequestSchema } from './branch.schema';

describe('UpdateBranchRequestSchema', () => {
  it('accepts a partial update', () => {
    expect(UpdateBranchRequestSchema.parse({ phone: ' 01 555 0100 ' })).toEqual({ phone: '01 555 0100' });
  });

  it('turns an empty string into null so the field is cleared', () => {
    expect(UpdateBranchRequestSchema.parse({ phone: '', openingHours: null })).toEqual({
      phone: null,
      openingHours: null,
    });
  });

  it('trims email and whatsapp and clears them when empty', () => {
    expect(UpdateBranchRequestSchema.parse({ email: ' info@example.ie ', whatsapp: '' })).toEqual({
      email: 'info@example.ie',
      whatsapp: null,
    });
  });

  it('rejects a blank name and an unknown region', () => {
    expect(UpdateBranchRequestSchema.safeParse({ name: '  ' }).success).toBe(false);
    expect(UpdateBranchRequestSchema.safeParse({ region: 'FR' }).success).toBe(false);
  });
});
