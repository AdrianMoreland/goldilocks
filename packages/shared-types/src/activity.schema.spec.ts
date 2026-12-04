import { describe, expect, it } from 'vitest';
import { ActivityBatchSchema, activityActionLabel, activityAreaOf } from './activity.schema';

describe('activityAreaOf', () => {
  it('takes the first part of the path', () => {
    expect(activityAreaOf('/orders/12')).toBe('orders');
    expect(activityAreaOf('/customer-orders?x=1')).toBe('customer-orders');
    expect(activityAreaOf('/dashboard')).toBe('dashboard');
  });
  it('falls back to other', () => {
    expect(activityAreaOf('/')).toBe('other');
    expect(activityAreaOf('/somewhere-new')).toBe('other');
  });
});

describe('ActivityBatchSchema', () => {
  it('defaults an empty batch', () => {
    expect(ActivityBatchSchema.parse({})).toEqual({ events: [], activeSeconds: 0 });
  });
  it('rejects unknown areas, odd action keys, long details and too many events', () => {
    expect(ActivityBatchSchema.safeParse({ events: [{ kind: 'view', area: 'nowhere' }] }).success).toBe(false);
    expect(ActivityBatchSchema.safeParse({ events: [{ kind: 'action', area: 'orders', action: 'DROP TABLE' }] }).success).toBe(false);
    expect(ActivityBatchSchema.safeParse({ events: [{ kind: 'view', area: 'orders', detail: 'x'.repeat(121) }] }).success).toBe(false);
    expect(ActivityBatchSchema.safeParse({ events: Array.from({ length: 51 }, () => ({ kind: 'view', area: 'orders' })) }).success).toBe(false);
    expect(ActivityBatchSchema.safeParse({ activeSeconds: 601 }).success).toBe(false);
  });
});

describe('activityActionLabel', () => {
  it('labels known actions and passes unknown ones through', () => {
    expect(activityActionLabel('price.copy')).toBe('Copied a price');
    expect(activityActionLabel('new.thing')).toBe('new.thing');
  });
});
