import { describe, expect, it } from 'vitest';
import { DbDeleteQuerySchema } from './admin.schema';
import { HistoricCloseQuerySchema, RecalculateOverridesSchema } from './market-data.schema';
import { MapAliasRequestSchema } from './review.schema';
import { UpdateStockRequestSchema } from './product.schema';
import { CreateUserRequestSchema } from './session.schema';
import { TRADE_CART_MAX_ITEMS, TradeCartRequestSchema } from './trade.schema';

describe('RecalculateOverridesSchema', () => {
  it('accepts a partial map of positive numbers', () => {
    expect(RecalculateOverridesSchema.parse({ GOLD: 3000.5 })).toEqual({ GOLD: 3000.5 });
    expect(RecalculateOverridesSchema.parse({})).toEqual({});
  });

  it.each([
    ['a string', { GOLD: '3000' }],
    ['zero', { SILVER: 0 }],
    ['a negative', { PLATINUM: -1 }],
    ['NaN', { PALLADIUM: NaN }],
    ['Infinity', { GOLD: Infinity }],
  ])('rejects %s', (_label, body) => {
    expect(RecalculateOverridesSchema.safeParse(body).success).toBe(false);
  });

  it('drops unknown metals instead of passing them on', () => {
    expect(RecalculateOverridesSchema.parse({ GOLD: 1, COPPER: 2 })).toEqual({ GOLD: 1 });
  });
});

describe('HistoricCloseQuerySchema', () => {
  it('accepts a real date and an omitted date', () => {
    expect(HistoricCloseQuerySchema.parse({ date: '2026-09-29' })).toEqual({ date: '2026-09-29' });
    expect(HistoricCloseQuerySchema.parse({})).toEqual({});
  });

  it('accepts a leap day only in a leap year', () => {
    expect(HistoricCloseQuerySchema.safeParse({ date: '2028-02-29' }).success).toBe(true);
    expect(HistoricCloseQuerySchema.safeParse({ date: '2026-02-29' }).success).toBe(false);
  });

  it.each(['garbage', '2026-9-1', '2026-02-30', '2026-13-01', '2026-09-29T00:00:00Z', ''])(
    'rejects %j',
    (date) => {
      expect(HistoricCloseQuerySchema.safeParse({ date }).success).toBe(false);
    },
  );
});

describe('UpdateStockRequestSchema', () => {
  it('accepts a non-negative integer', () => {
    expect(UpdateStockRequestSchema.parse({ stock_quantity: 0 })).toEqual({ stock_quantity: 0 });
    expect(UpdateStockRequestSchema.parse({ stock_quantity: 12 })).toEqual({ stock_quantity: 12 });
  });

  it.each([{ stock_quantity: -1 }, { stock_quantity: 1.5 }, { stock_quantity: '5' }, {}])('rejects %j', (body) => {
    expect(UpdateStockRequestSchema.safeParse(body).success).toBe(false);
  });
});

describe('CreateUserRequestSchema password', () => {
  const body = (password: string) => ({
    email: 'a@merrion.ie',
    password,
    firstName: 'A',
    lastName: 'B',
    role: 'SALES',
  });

  it('rejects a password shorter than 10 characters', () => {
    expect(CreateUserRequestSchema.safeParse(body('123456789')).success).toBe(false);
  });

  it('accepts a password of 10 characters', () => {
    expect(CreateUserRequestSchema.safeParse(body('1234567890')).success).toBe(true);
  });
});

describe('MapAliasRequestSchema', () => {
  it('accepts exactly one choice', () => {
    expect(MapAliasRequestSchema.safeParse({ salesProductId: 3 }).success).toBe(true);
    expect(MapAliasRequestSchema.safeParse({ productId: 4 }).success).toBe(true);
    expect(MapAliasRequestSchema.safeParse({ noProduct: true }).success).toBe(true);
  });
  it('rejects none, several or a false noProduct', () => {
    expect(MapAliasRequestSchema.safeParse({}).success).toBe(false);
    expect(MapAliasRequestSchema.safeParse({ salesProductId: 3, productId: 4 }).success).toBe(false);
    expect(MapAliasRequestSchema.safeParse({ productId: 4, noProduct: true }).success).toBe(false);
    expect(MapAliasRequestSchema.safeParse({ noProduct: false }).success).toBe(false);
  });
});

describe('TradeCartRequestSchema', () => {
  const cart = (count: number) => ({
    metalType: 'GOLD',
    transactionType: 'buying',
    items: Array.from({ length: count }, () => ({ productId: 1, percent: 0, quantity: 1 })),
  });
  it('accepts a cart at the line cap and rejects one over it', () => {
    expect(TradeCartRequestSchema.safeParse(cart(TRADE_CART_MAX_ITEMS)).success).toBe(true);
    expect(TradeCartRequestSchema.safeParse(cart(TRADE_CART_MAX_ITEMS + 1)).success).toBe(false);
  });
  it('still rejects an empty cart', () => {
    expect(TradeCartRequestSchema.safeParse(cart(0)).success).toBe(false);
  });
});

describe('DbDeleteQuerySchema', () => {
  it('reads the row key from a JSON query value', () => {
    expect(DbDeleteQuerySchema.parse({ key: '{"id":7}' })).toEqual({ key: { id: 7 } });
    expect(DbDeleteQuerySchema.parse({ key: '{"a":"x","b":2}' }).key).toEqual({ a: 'x', b: 2 });
  });

  it('rejects a key that is missing, not JSON, or not a flat key object', () => {
    expect(DbDeleteQuerySchema.safeParse({}).success).toBe(false);
    expect(DbDeleteQuerySchema.safeParse({ key: 'id=7' }).success).toBe(false);
    expect(DbDeleteQuerySchema.safeParse({ key: '[1]' }).success).toBe(false);
    expect(DbDeleteQuerySchema.safeParse({ key: '{"id":{"x":1}}' }).success).toBe(false);
  });
});
