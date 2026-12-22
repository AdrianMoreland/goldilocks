import { describe, expect, it } from 'vitest';
import { parseNote, type NoteCorrections } from './notebook-parse';
import { matchProductName, type MatchCatalogue } from './product-match';

const P = (id: number, sku: string, name: string, metal = 'GOLD') => ({ id, sku, name, metal, category: null });

// The PAMP and CombiBar rows come first on purpose: catalogue order must not matter.
const catalogue: MatchCatalogue = {
  pricing: [
    P(20, 'GOLD-1OZ-PAMP-BAR', '1 oz Gold PAMP Bar'),
    P(21, 'GOLD-50G-COMBIBAR-BAR', '50 g Gold CombiBar'),
    P(1, 'GOLD-1OZ-BAR', '1 oz Gold Bar'),
    P(2, 'GOLD-100G-BAR', '100 g Gold Bar'),
    P(3, 'GOLD-50G-BAR', '50 g Gold Bar'),
    P(4, 'GOLD-1OZ-MAPLELEAF-COIN', '1oz Maple Leaf'),
    P(5, 'GOLD-1OZ-BRITANNIA-COIN', '1oz Britannia'),
    P(6, 'GOLD-1OZ-KRUGERRAND-COIN', '1oz Krugerrand'),
    P(7, 'GOLD-FULL-SOVEREIGN-COIN', 'Full Sovereign'),
    P(8, 'SILVER-1OZ-BRITANNIA-COIN', '1oz Britannia', 'SILVER'),
    P(9, 'SILVER-1KG-BAR', '1 kg Silver Bar', 'SILVER'),
    P(10, 'GOLD-1KG-BAR', '1 kg Gold Bar'),
  ],
};

// A Tuesday.
const now = new Date(2026, 11, 22, 10, 0);
const parse = (text: string, corrections?: NoteCorrections) => parseNote(text, { catalogue, now, corrections });
const one = (text: string) => parse(text).products[0]!;

describe('the call in the plan', () => {
  const r = parse(
    ['quote', 'John Testman', 'john.testman@example.com', '087 123 4567', '3x 1oz bar 3.5', '2 maples', 'check safe, ring back at 3'].join('\n'),
  );

  it('reads type and contact details', () => {
    expect(r).toMatchObject({ type: 'quote', name: 'John Testman', email: 'john.testman@example.com', phone: '087 123 4567', missing: [] });
  });

  it('reads products, quantities and the premium', () => {
    expect(r.products).toMatchObject([
      { quantity: 3, productId: 1, percent: 3.5, metal: 'GOLD', metalGiven: false },
      { quantity: 2, productId: 4, percent: null },
    ]);
  });

  it('reads two to-dos, one with a time', () => {
    expect(r.todos).toMatchObject([
      { text: 'check safe', due: null },
      { text: 'ring back', due: { date: '2026-12-22', time: '15:00' } },
    ]);
    expect(r.texts).toEqual([]);
  });

  it('gives the same result with commas instead of new lines', () => {
    const c = parse('quote John Testman, john.testman@example.com, 087 123 4567, 3x 1oz bar 3.5, 2 maples');
    expect(c).toMatchObject({ type: 'quote', name: 'John Testman', phone: '087 123 4567', missing: [] });
    expect(c.products.map((p) => [p.quantity, p.productId])).toEqual([[3, 1], [2, 4]]);
  });
});

describe('products', () => {
  it.each([
    ['3x 1oz bar', 3, 1],
    ['3 1-ounce bars', 3, 1],
    ['1x 1-ounce bar', 1, 1],
    ['3 x 1 oz bars', 3, 1],
    ['10 sovs', 10, 7],
    ['two krugs', 2, 6],
    ['silver brit x20', 20, 8],
    ['1kg silver', 1, 9],
    ['100g', 1, 2],
    ['100 g bar', 1, 2],
    ['2 brits', 2, 5],
    ['wants 5 Krugerrands', 5, 6],
  ])('%s', (text, quantity, productId) => {
    expect(one(text)).toMatchObject({ quantity, productId });
  });

  it('assumes gold and says so', () => {
    expect(one('2 brits')).toMatchObject({ metal: 'GOLD', metalGiven: false });
    expect(one('silver brit x20')).toMatchObject({ metal: 'SILVER', metalGiven: true });
  });

  it('offers the PAMP and CombiBar versions only when named', () => {
    expect(one('1oz pamp')).toMatchObject({ productId: 20, label: '1 oz Gold PAMP Bar' });
    expect(one('2x 1oz pamp bar')).toMatchObject({ productId: 20, quantity: 2 });
    expect(one('50g combibar')).toMatchObject({ productId: 21 });
    expect(one('1oz bar')).toMatchObject({ productId: 1 });
    expect(one('50g bar')).toMatchObject({ productId: 3 });
  });

  it.each([
    ['3x 1oz bar at 3.5', 3.5],
    ['3x 1oz bar 3.5%', 3.5],
    ['3x 1oz bar @ 4', 4],
    ['1oz bar, 3.5', 3.5],
    ['10 sovs premium 5%', 5],
  ])('premium: %s', (text, percent) => {
    expect(one(text).percent).toBe(percent);
    expect(parse(text).todos).toEqual([]);
  });

  it('reads two products in one segment', () => {
    expect(parse('2 maples and 1 brit').products.map((p) => p.productId)).toEqual([4, 5]);
  });

  it('keeps a counted thing it cannot place, without a product', () => {
    expect(one('2x wafer thing')).toMatchObject({ productId: null, quantity: 2, confidence: 'UNCLEAR', label: 'wafer thing' });
  });

  it('leaves the condition as text', () => {
    const r = parse('wants 5 krugs if gold drops below 3,400');
    expect(r.products).toMatchObject([{ quantity: 5, productId: 6 }]);
    expect(r.texts.map((t) => t.text)).toEqual(['if gold drops below 3,400']);
  });

  it('gives the hyphen form to the matcher too', () => {
    expect(matchProductName({ text: '1-ounce gold bar' }, catalogue)).toMatchObject({ outcome: 'PRICING' });
  });
});

describe('contacts, name and payment', () => {
  it('reads details written on one line with labels', () => {
    expect(parse('Mary Sample mob 085-555 0000 email: mary@example.com')).toMatchObject({
      name: 'Mary Sample',
      phone: '085-555 0000',
      email: 'mary@example.com',
      texts: [],
    });
  });

  it.each(['+353 87 123 4567', '00353871234567', '(01) 555 0000'])('phone %s', (phone) => {
    expect(parse(phone).phone).toBe(phone);
  });

  it('reads a name written in the same breath as something else', () => {
    expect(parse('quote for Ann Placeholder')).toMatchObject({ type: 'quote', name: 'Ann Placeholder' });
    const r = parse('Ann Placeholder 3x 1oz bar');
    expect(r.name).toBe('Ann Placeholder');
    expect(r.products).toMatchObject([{ quantity: 3, productId: 1 }]);
    const call = parse('call Ann at 3');
    expect(call).toMatchObject({ type: 'call', name: 'Ann' });
    expect(call.todos).toMatchObject([{ text: 'call Ann', due: { time: '15:00' } }]);
  });

  it('reads the payment method', () => {
    expect(parse('paying cash').payment).toBe('CASH');
    expect(parse('by card').payment).toBe('CARD');
    const r = parse('3x 1oz bar cash');
    expect(r.payment).toBe('CASH');
    expect(r.products).toMatchObject([{ quantity: 3, productId: 1 }]);
  });

  it('keeps everything else as text and only takes a name near the top', () => {
    const r = parse('asked about storage fees\n3x 1oz bar\nvery friendly\ncame in before\nSome Words');
    expect(r.name).toBeNull();
    expect(r.texts.map((t) => t.text)).toEqual(['asked about storage fees', 'very friendly', 'came in before', 'Some Words']);
  });
});

describe('lines written in one go', () => {
  it.each([
    ['087 123 4567 2 maples', '087 123 4567', 2, 4, null],
    ['0871234567 2 maples', '0871234567', 2, 4, null],
    ['087 123 4567 10 sovs', '087 123 4567', 10, 7, null],
    ['01 555 0000 2 maples', '01 555 0000', 2, 4, null],
    ['+353 87 123 4567 3x 1oz bar 3.5', '+353 87 123 4567', 3, 1, 3.5],
  ])('%s', (text, phone, quantity, productId, percent) => {
    const r = parse(text);
    expect(r.phone).toBe(phone);
    expect(r.products).toMatchObject([{ quantity, productId, percent }]);
  });

  it('does not swallow a premium after the number', () => {
    const r = parse('2 maples\n087 123 4567 3.5');
    expect(r.phone).toBe('087 123 4567');
    expect(r.products).toMatchObject([{ quantity: 2, percent: 3.5 }]);
  });

  it.each([
    ['phone 87 123 4567', '87 123 4567'],
    ['353871234567', '353871234567'],
    ['1800 123 456', '1800 123 456'],
    ['085.555.0000', '085.555.0000'],
    ['+33 1 23 45 67 89', '+33 1 23 45 67 89'],
  ])('phone: %s', (text, phone) => {
    expect(parse(text)).toMatchObject({ phone, products: [], texts: [] });
  });

  it.each([
    ['Sold 2 maples', 2, 4],
    ['Maybe 5 sovs', 5, 7],
    ['I have 2 brits', 2, 5],
  ])('%s is not a name', (text, quantity, productId) => {
    expect(parse(text)).toMatchObject({ name: null, products: [{ quantity, productId }] });
    expect(parse(`${text}\nAnn Placeholder`).name).toBe('Ann Placeholder');
  });

  it('takes a bare number as a premium only on the same or the next line', () => {
    expect(one('2 maples\n12').percent).toBe(12);
    const r = parse('2 maples\nAnn Placeholder\n12');
    expect(r.products[0]!.percent).toBeNull();
    expect(r.texts.map((t) => t.text)).toEqual(['12']);
  });

  it.each([
    ['kilo bar', 1, 10],
    ['a kilo bar', 1, 10],
    ['two kilo bars', 2, 10],
    ['2x kilo bar', 2, 10],
    ['silver kilo bar', 1, 9],
  ])('%s is a product', (text, quantity, productId) => {
    expect(parse(text)).toMatchObject({ name: null, products: [{ quantity, productId }] });
  });
});

describe('types and what is missing', () => {
  it.each([
    ['quote', 'quote'],
    ['Buy back', 'buyback'],
    ['collect', 'collect'],
    ['call Ann Placeholder', 'call'],
    ['task', 'task'],
  ])('%s', (text, type) => {
    expect(parse(text).type).toBe(type);
  });

  it('does not take "call back" as a type', () => {
    const r = parse('call back at 4');
    expect(r.type).toBeNull();
    expect(r.todos).toMatchObject([{ text: 'call back', due: { time: '16:00' } }]);
  });

  it('says what is still missing', () => {
    expect(parse('quote').missing).toEqual(['name', 'email', 'phone', 'product']);
    expect(parse('quote, Ann Placeholder, 2 maples').missing).toEqual(['email', 'phone']);
    expect(parse('collect, Ann Placeholder').missing).toEqual(['phone']);
  });

  it('suggests a type without setting it', () => {
    expect(parse('2 maples')).toMatchObject({ type: null, suggestedType: 'quote', missing: [] });
    expect(parse('check the alarm')).toMatchObject({ type: null, suggestedType: 'task' });
    expect(parse('something odd happened today at the counter').suggestedType).toBe('task');
    expect(parse('just a note').suggestedType).toBeNull();
  });
});

describe('task notes', () => {
  const r = parse('task\norder boxes, tape and labels\nring the courier tomorrow 3pm\n- holdings recap Fri 14:30\nbank at 10\n2 maples to the safe');

  it('gives one to-do per line and never needs a customer', () => {
    expect(r.todos.map((t) => [t.text, t.due])).toEqual([
      ['order boxes, tape and labels', null],
      ['ring the courier', { date: '2026-12-23', time: '15:00' }],
      ['holdings recap', { date: '2026-12-25', time: '14:30' }],
      ['bank', { date: '2026-12-22', time: '10:00' }],
      ['2 maples to the safe', null],
    ]);
    expect(r).toMatchObject({ type: 'task', name: null, products: [], missing: [] });
  });

  it('reads "task: ..." on the first line', () => {
    expect(parse('task: water the plants').todos).toMatchObject([{ text: 'water the plants' }]);
  });
});

describe('days and times', () => {
  it.each([
    ['ring back tomorrow', '2026-12-23', null],
    ['appointment Tue 11am', '2026-12-29', '11:00'],
    ['appointment next Monday at 2', '2026-12-28', '14:00'],
    ['collect on 5 Jan at noon', '2027-01-05', '12:00'],
    ['send invoice 23/12', '2026-12-23', null],
    ['ring back 9:15', '2026-12-22', '09:15'],
    ['ring back 4.30pm', '2026-12-22', '16:30'],
  ])('%s', (text, date, time) => {
    expect(parse(text).todos[0]!.due).toEqual({ date, time });
  });

  it('gives a time on its own to the to-do before it', () => {
    expect(parse('ring back, tomorrow at 10').todos).toMatchObject([{ text: 'ring back', due: { date: '2026-12-23', time: '10:00' } }]);
  });
});

describe('private numbers', () => {
  // Published test numbers, not real accounts.
  it.each([
    ['IE29 AIBK 9311 5212 3456 78', 'IBAN'],
    ['4111 1111 1111 1111', 'CARD_NUMBER'],
    ['pps 1234567FA', 'ID_NUMBER'],
    ['passport no: PA1234567', 'ID_NUMBER'],
  ])('warns about %s', (text, kind) => {
    const r = parse(`quote\n${text}`);
    expect(r.warnings).toEqual([{ kind, lineIndex: 1 }]);
    expect(r).toMatchObject({ phone: null, name: null, products: [] });
  });

  it('does not warn about phone numbers or weights', () => {
    expect(parse('087 123 4567\n00353871234567\n3x 100g').warnings).toEqual([]);
  });
});

describe('corrections', () => {
  const text = 'quote\nAnn Placeholder\n3x 1oz bar\nring back at 3';
  const first = parse(text);
  const product = first.products[0]!.key;
  const todo = first.todos[0]!.key;
  const corrections: NoteCorrections = {
    name: 'Anne Placeholder',
    email: 'anne@example.com',
    products: { [product]: { productId: 20, label: '1 oz Gold PAMP Bar', percent: 4 } },
    todos: { [todo]: { due: { date: '2026-12-24', time: '09:00' } } },
  };

  it('survive later typing, including a new quantity and premium on the same line', () => {
    const later = parse('quote\nAnn Placeholder\n2 maples\n5x 1oz bar 3\nring back at 3\nmore text', corrections);
    expect(later.name).toBe('Anne Placeholder');
    expect(later.email).toBe('anne@example.com');
    expect(later.products).toMatchObject([
      { productId: 4, quantity: 2 },
      { productId: 20, quantity: 5, percent: 4, confidence: 'CERTAIN' },
    ]);
    expect(later.todos[0]!.due).toEqual({ date: '2026-12-24', time: '09:00' });
    expect(later.missing).toEqual(['phone']);
  });

  it('can remove an item and clear a field', () => {
    const r = parse(text, { name: null, products: { [product]: { removed: true } }, todos: { [todo]: { removed: true } } });
    expect(r).toMatchObject({ name: null, products: [], todos: [], missing: ['name', 'email', 'phone', 'product'] });
  });

  it('can change the type, which changes how lines are read', () => {
    const r = parse(text, { type: 'task' });
    expect(r.todos.map((t) => t.text)).toEqual(['quote', 'Ann Placeholder', '3x 1oz bar', 'ring back']);
    expect(r.missing).toEqual([]);
  });

  it('keeps two identical lines apart', () => {
    const keys = parse('1oz bar\n1oz bar').products.map((p) => p.key);
    expect(new Set(keys).size).toBe(2);
  });
});
