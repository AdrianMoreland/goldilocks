import { describe, expect, it } from 'vitest';
import { BRAND, COMPANY, companyAddressLines } from './brand';

describe('document brand tokens', () => {
  it('holds every colour as a 6-digit hex', () => {
    for (const value of Object.values(BRAND.colors)) expect(value).toMatch(/^#[0-9A-F]{6}$/);
  });

  it('keeps the agreed document gold and its text variant', () => {
    expect(BRAND.colors.gold).toBe('#B89664');
    expect(BRAND.colors.goldText).toBe('#8F6A2E');
    expect(BRAND.colors.band).toBe('#323332');
  });

  it('is A4 with a 36 pt margin and one size scale', () => {
    expect(BRAND.page).toEqual({ width: 595.28, height: 841.89, margin: 36 });
    expect(BRAND.sizes).toEqual({ title: 20, section: 8, body: 9, table: 8.5, footer: 7.5 });
  });
});

describe('COMPANY record', () => {
  it('uses one phone format, the invoice one', () => {
    expect(COMPANY.phone).toBe('+353 1 254 7901');
  });

  it('lists the address lines in print order', () => {
    expect(companyAddressLines()).toEqual(['Basement Level -2', 'Connaught House', '1 Burlington Road', 'Dublin D04 C5Y6']);
  });

  it('leaves unknown registration details empty rather than invented', () => {
    expect(COMPANY.companyNumber).toBeNull();
    expect(COMPANY.vatNumber).toBeNull();
    expect(COMPANY.email).toBeNull();
  });
});
