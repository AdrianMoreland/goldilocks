import { describe, expect, it } from 'vitest';
import { MarketEventInputSchema } from './market-event.schema';

const event = { date: '2027-01-27', title: 'Fed rate decision' };

describe('MarketEventInputSchema', () => {
  it('trims the text and leaves the note empty when none is given', () => {
    expect(MarketEventInputSchema.parse({ ...event, title: '  Fed rate decision ' })).toEqual({ ...event, note: '' });
  });

  it.each([
    ['a blank title', { ...event, title: '   ' }],
    ['a title over 120 characters', { ...event, title: 'x'.repeat(121) }],
    ['a note over 500 characters', { ...event, note: 'x'.repeat(501) }],
    ['a date that does not exist', { ...event, date: '2027-02-30' }],
    ['a date outside 2000 to 2100', { ...event, date: '0202-01-27' }],
  ])('refuses %s', (_what, input) => {
    expect(MarketEventInputSchema.safeParse(input).success).toBe(false);
  });
});
