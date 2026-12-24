import { describe, expect, it } from 'vitest';
import { CreateOrderRequestSchema } from './order-request.schema';

const body = {
  reference: 'MG-261224-ABCD',
  name: ' Test Person ',
  email: 'test@example.com',
  phone: '+353 1 234 5678',
  branch: 'DU',
  paymentAck: true,
  terms: true,
  lines: [{ productId: 1, quantity: 2 }],
};
const accepts = (change: object) => CreateOrderRequestSchema.safeParse({ ...body, ...change }).success;

describe('CreateOrderRequestSchema', () => {
  it('trims, and defaults the notes and payment method', () => {
    expect(CreateOrderRequestSchema.parse(body)).toMatchObject({ name: 'Test Person', notes: '', paymentMethod: 'bank' });
  });

  it('drops any price the caller sends', () => {
    const parsed = CreateOrderRequestSchema.parse({ ...body, lines: [{ productId: 1, quantity: 2, unitPrice: 1 }] });
    expect(parsed.lines).toEqual([{ productId: 1, quantity: 2 }]);
  });

  it.each([
    ['an unticked terms box', { terms: false }],
    ['a branch the shop does not offer', { branch: 'BC' }],
    ['a bad reference', { reference: 'X' }],
    ['notes over 1000 characters', { notes: 'a'.repeat(1001) }],
    ['a name over 200 characters', { name: 'a'.repeat(201) }],
    ['no lines', { lines: [] }],
    ['a product twice', { lines: [{ productId: 1, quantity: 1 }, { productId: 1, quantity: 1 }] }],
    ['a quantity over 99', { lines: [{ productId: 1, quantity: 100 }] }],
  ])('rejects %s', (_label, change) => {
    expect(accepts(change)).toBe(false);
  });
});
