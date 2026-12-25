import { describe, expect, it } from 'vitest';
import { collectionStage, SetCollectionCheckRequestSchema } from './collections';
import { ORDER_LIFECYCLE } from './orders';

describe('collectionStage', () => {
  it('sorts every lifecycle into ready, coming or not a collection', () => {
    const stages = Object.fromEntries(ORDER_LIFECYCLE.map((lifecycle) => [lifecycle, collectionStage({ lifecycle, queues: [] })]));
    expect(stages).toEqual({ QUOTE: null, PAID: 'COMING', ORDERED: 'COMING', ARRIVED: 'COMING', ALLOCATED: 'READY', MATCHED: 'READY', COLLECTED: null, POSTED: null });
  });

  it('leaves out a deferred placeholder', () => {
    expect(collectionStage({ lifecycle: 'PAID', queues: ['defer'] })).toBeNull();
  });
});

describe('SetCollectionCheckRequestSchema', () => {
  it('accepts a known check and refuses anything else', () => {
    expect(SetCollectionCheckRequestSchema.safeParse({ item: 'BAGGED', done: true }).success).toBe(true);
    expect(SetCollectionCheckRequestSchema.safeParse({ item: 'ID', done: true }).success).toBe(false);
  });
});
