import { describe, expect, it } from 'vitest';
import { DbUpdateRequestSchema } from './admin.schema';
import { CreateProductDtoSchema, UpdateProductFullDtoSchema } from './product.schema';
import { RoadmapEditRequestSchema } from './roadmap.schema';
import { CreateUserRequestSchema, LoginRequestSchema } from './session.schema';

const text = (n: number) => 'a'.repeat(n);
const email = (n: number) => `${text(n - '@x.com'.length)}@x.com`;

describe('input string bounds', () => {
  describe('login', () => {
    const login = (password: string, e = 'a@b.com') => LoginRequestSchema.safeParse({ email: e, password });

    it('accepts a 128 character password and rejects 129', () => {
      expect(login(text(128)).success).toBe(true);
      expect(login(text(129)).success).toBe(false);
    });
    it('still requires a password', () => {
      expect(login('').success).toBe(false);
    });
    it('caps the email at 254', () => {
      expect(login('x', email(254)).success).toBe(true);
      expect(login('x', email(255)).success).toBe(false);
    });
  });

  describe('create user', () => {
    const create = (password: string) =>
      CreateUserRequestSchema.safeParse({ email: 'a@b.com', password, firstName: 'A', lastName: 'B', role: 'SALES' });

    it('keeps the 10 character minimum and adds a 128 maximum', () => {
      expect(create(text(9)).success).toBe(false);
      expect(create(text(10)).success).toBe(true);
      expect(create(text(128)).success).toBe(true);
      expect(create(text(129)).success).toBe(false);
    });
    it('caps names at 200', () => {
      const body = (firstName: string) =>
        CreateUserRequestSchema.safeParse({ email: 'a@b.com', password: text(12), firstName, lastName: 'B', role: 'SALES' });
      expect(body(text(200)).success).toBe(true);
      expect(body(text(201)).success).toBe(false);
    });
  });

  it('caps a product name at 200 and description at 2000', () => {
    const product = (name: string, description: string) =>
      CreateProductDtoSchema.safeParse({
        sku: 'S1',
        name,
        metalType: 'GOLD',
        weight: 1,
        spreadBuy: 0,
        spreadSell: 0,
        vatRate: 0,
        stock: 0,
        description,
      });
    expect(product(text(200), text(2000)).success).toBe(true);
    expect(product(text(201), 'd').success).toBe(false);
    expect(product('n', text(2001)).success).toBe(false);
  });

  it('caps what a product edit can save, above the create limits', () => {
    const edit = (body: Record<string, string>) => UpdateProductFullDtoSchema.safeParse(body).success;
    expect(edit({ sku: text(200), name: text(500), description: text(20_000) })).toBe(true);
    expect(edit({ sku: text(201) })).toBe(false);
    expect(edit({ name: text(501) })).toBe(false);
    expect(edit({ description: text(20_001) })).toBe(false);
  });

  it('caps a roadmap edit text at 2000', () => {
    const edit = (t: string) =>
      RoadmapEditRequestSchema.safeParse({ version: 1, edit: { type: 'toggle', line: 3, text: t, checked: true } });
    expect(edit(text(2000)).success).toBe(true);
    expect(edit(text(2001)).success).toBe(false);
  });

  it('caps admin DB column names and values', () => {
    const update = (column: string, value: string) =>
      DbUpdateRequestSchema.safeParse({ key: { id: 1 }, values: { [column]: value } });
    expect(update('title', text(200_000)).success).toBe(true);
    expect(update('title', text(200_001)).success).toBe(false);
    expect(update(text(129), 'v').success).toBe(false);
  });
});
