/**
 * Reads a note typed the way one writes on paper: note type, contact details, products, premiums, to-dos, payment
 * method and a probable name. Fixed rules plus `matchProductName`: no AI, no network. Pure.
 *
 * The typed text is never changed. A person's corrections are passed in with every parse and win over what the
 * rules read; each product, to-do and text item has a `key` built from its own words, so typing elsewhere in the
 * note (or changing a quantity or premium) keeps the correction on its item.
 */
import { matchProductName, type MatchCatalogue, type MatchConfidence, type MatchMetal } from './product-match';
import { normaliseProductText } from './product-text';

export type NoteType = 'quote' | 'buyback' | 'collect' | 'task' | 'call';
export type NotePayment = 'CASH' | 'CARD';
export type NoteMissingField = 'name' | 'email' | 'phone' | 'product';

export interface NoteDue {
  /** Local calendar day, YYYY-MM-DD. */
  date: string;
  /** Local wall-clock time, HH:mm; null when only a day was written. */
  time: string | null;
}

export interface NoteProduct {
  key: string;
  lineIndex: number;
  /** The words this was read from. */
  raw: string;
  quantity: number;
  /** False when no quantity was written and 1 is assumed. */
  quantityGiven: boolean;
  /** The pricing product; null when the words are a product the catalogue cannot place. */
  productId: number | null;
  salesProductId?: number | string;
  label: string;
  metal: MatchMetal;
  /** False when gold was assumed. */
  metalGiven: boolean;
  /** Premium on a Price, discount on a Buyback, in percent; null = the usual one. */
  percent: number | null;
  confidence: MatchConfidence;
  question?: string;
}

export interface NoteTodo {
  key: string;
  lineIndex: number;
  text: string;
  due: NoteDue | null;
}

export interface NoteText {
  key: string;
  lineIndex: number;
  text: string;
}

export interface NoteWarning {
  /** The value itself is deliberately not repeated here. */
  kind: 'IBAN' | 'CARD_NUMBER' | 'ID_NUMBER';
  lineIndex: number;
}

export interface ParsedNote {
  /** Written at the start, or set by a person. */
  type: NoteType | null;
  /** What the content looks like, when no type is set. */
  suggestedType: NoteType | null;
  name: string | null;
  email: string | null;
  phone: string | null;
  payment: NotePayment | null;
  products: NoteProduct[];
  todos: NoteTodo[];
  texts: NoteText[];
  warnings: NoteWarning[];
  /** Always empty for a task or a plain note. */
  missing: NoteMissingField[];
}

export type NoteProductCorrection = Partial<
  Pick<NoteProduct, 'productId' | 'salesProductId' | 'label' | 'quantity' | 'metal' | 'percent'>
> & { removed?: boolean };

export type NoteTodoCorrection = Partial<Pick<NoteTodo, 'text' | 'due'>> & { removed?: boolean };

/** What a person changed on the card. A field that is present wins, even when null ("there is no name"). */
export interface NoteCorrections {
  type?: NoteType | null;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  payment?: NotePayment | null;
  products?: Record<string, NoteProductCorrection>;
  todos?: Record<string, NoteTodoCorrection>;
}

export interface ParseNoteOptions {
  catalogue: MatchCatalogue;
  /** What "today" and "tomorrow" count from: pass the time the note was written, not the time it is reopened. */
  now: Date;
  corrections?: NoteCorrections;
}

// --- private data ---------------------------------------------------------------------------------

const IBAN_RE = /\b[A-Z]{2}\d{2}(?:[ -]?[A-Z0-9]{4}){2,7}(?:[ -]?[A-Z0-9]{1,3})?\b/gi;
const CARD_RE = /(?<![\d+])[2-6](?:[ -]?\d){12,18}(?!\d)/g;
/** Irish PPS numbers, and anything written after "PPS", "passport", "ID no" or "licence no". */
const ID_RE =
  /\b\d{7}[A-W][A-IW]?\b|\b(?:pps|passport|driving licen[cs]e|licen[cs]e (?:no|number)|id (?:no|number))\b[\s:#.]*(?:(?:no|number)\b[\s:#.]*)?(?=[a-z]*\d)[a-z0-9]{6,}/gi;

function ibanValid(value: string): boolean {
  const s = value.replace(/[ -]/g, '').toUpperCase();
  if (s.length < 15 || s.length > 34) return false;
  let rem = 0;
  for (const ch of s.slice(4) + s.slice(0, 4)) {
    const n = parseInt(ch, 36);
    rem = (n > 9 ? rem * 100 + n : rem * 10 + n) % 97;
  }
  return rem === 1;
}

function luhnValid(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) d = d * 2 > 9 ? d * 2 - 9 : d * 2;
    sum += d;
  }
  return sum % 10 === 0;
}

/** Takes private numbers out of a segment, so they are never read as a phone number, a product or a name. */
function takePrivate(segment: string, lineIndex: number, warnings: NoteWarning[]): { rest: string; found: boolean } {
  let found = false;
  const take = (rest: string, re: RegExp, kind: NoteWarning['kind'], valid: (v: string) => boolean) =>
    rest.replace(re, (v) => {
      if (!valid(v)) return v;
      found = true;
      warnings.push({ kind, lineIndex });
      return ' ';
    });
  let rest = take(segment, IBAN_RE, 'IBAN', ibanValid);
  rest = take(rest, CARD_RE, 'CARD_NUMBER', luhnValid);
  rest = take(rest, ID_RE, 'ID_NUMBER', () => true);
  return { rest, found };
}

// --- contact details ------------------------------------------------------------------------------

const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/i;
/** Where a number can start: +, 0, 353, a freephone prefix, or anywhere after "phone", "mob" and the like. */
const PHONE_START_RE =
  /(?<![\w.,/€$£+])(?:\+(?=\d)|\(?0|353(?=[ .-]?\d)|18[0-9]0(?=[ .-]?\d))|(?<=\b(?:phone|ph|tel|mobile|mob|number)(?:\s+(?:no|number|is))?\b[\s:.\-]*)\(?\d/gi;
const PHONE_GROUP_RE = /^(?:\+?\(?\+?\d+\)?)/;
/** Words left over once a detail is taken out ("email:", "mob"). */
const LABEL_RE = /^(?:e-?mail|mail|phone|ph|tel|mobile|mob|number|no|name|his|her|their|is)$/i;

/**
 * The number starting at `from`, one digit group at a time, so that a quantity or premium written after it
 * ("087 123 4567 2 maples", "... 3.5") is not swallowed.
 */
function phoneAt(text: string, from: number): string | null {
  let end = from;
  let digits = 0;
  let previous = 0;
  for (;;) {
    const gap = end === from ? '' : /^[ .-]*/.exec(text.slice(end))![0];
    const group = PHONE_GROUP_RE.exec(text.slice(end + gap.length))?.[0];
    if (!group) break;
    const after = text.slice(end + gap.length + group.length);
    const length = group.replace(/\D/g, '').length;
    if (/^(?:[a-z%€]|\s*x(?![a-z])|\s*(?:oz|g|kg)\b)/i.test(after)) break;
    if (digits >= 7 && /\s/.test(gap) && /^\.\d{1,2}(?!\d)/.test(after)) break;
    // A complete number is not continued by a lone digit or two ("... 4567 10 sovs").
    if (digits >= 9 && (length === 1 || (length === 2 && previous >= 3))) break;
    if (digits + length > 15) break;
    digits += length;
    previous = length;
    end += gap.length + group.length;
  }
  return digits >= 7 ? text.slice(from, end).trim() : null;
}

function findPhone(text: string): string | null {
  for (const start of text.matchAll(PHONE_START_RE)) {
    const phone = phoneAt(text, start.index);
    // A bare "353..." is only a number at full length, not an amount.
    if (phone && (!phone.startsWith('353') || phone.replace(/\D/g, '').length >= 11)) return phone;
  }
  return null;
}

const dropLabels = (s: string) =>
  s
    .split(/\s+/)
    .filter((w) => w && !LABEL_RE.test(w.replace(/[:.\-–]+$/, '')) && !/^[:.\-–]+$/.test(w))
    .join(' ');

// --- days and times -------------------------------------------------------------------------------

const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const PRE = '(?:\\b(?:on|next|this)\\s+)?';
const RELATIVE_RE = new RegExp(`${PRE}\\b(today|tonight|tomorrow|tomorow|tmrw|tmw)\\b`, 'i');
const WEEKDAY_RE = new RegExp(
  `${PRE}\\b(mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)\\b`,
  'i',
);
const NAMED_DATE_RE = new RegExp(`${PRE}\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTHS.join('|')})[a-z]*\\b`, 'i');
const SLASH_DATE_RE = new RegExp(`${PRE}(?<![\\d/.])(\\d{1,2})/(\\d{1,2})(?:/(\\d{2}|\\d{4}))?(?![\\d/a-z])`, 'i');
const CLOCK_RE = /(?:\b(?:at|@|by)\s+)?(?<![\d.:])([01]?\d|2[0-3]):([0-5]\d)(?:\s*(am|pm)\b)?/i;
const AMPM_RE = /(?:\b(?:at|@|by)\s+)?(?<![\d.:])(1[0-2]|0?\d)(?:[.:]([0-5]\d))?\s*(am|pm)\b/i;
const NOON_RE = /(?:\b(?:at|by)\s+)?\bnoon\b/i;
/** "at 3": a time only where no product is, because after a product it is the premium. */
const AT_HOUR_RE = /\b(?:at|by)\s+([01]?\d|2[0-3])(?:[.:]([0-5]\d))?(?![\d.%:])/i;

const pad = (n: number) => String(n).padStart(2, '0');
const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const plusDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** A day and month with no year is the next time it comes round. */
function dayOfYear(now: Date, day: number, month: number, year?: number): Date | null {
  let d = new Date(year ?? now.getFullYear(), month, day);
  if (d.getMonth() !== month || d.getDate() !== day) return null;
  if (year === undefined && d < plusDays(now, 0)) d = new Date(now.getFullYear() + 1, month, day);
  return d;
}

/** Hours written without am or pm are shop hours: 1 to 7 are the afternoon. */
function clock(hour: number, minute: number, ampm?: string): string {
  let h = hour;
  if (ampm) h = (hour % 12) + (ampm.toLowerCase() === 'pm' ? 12 : 0);
  else if (hour >= 1 && hour <= 7) h = hour + 12;
  return `${pad(h)}:${pad(minute)}`;
}

function takeDate(text: string, now: Date): { rest: string; date: Date | null } {
  let date: Date | null = null;
  let rest = text;
  const cut = (m: RegExpExecArray, value: Date | null) => {
    if (!value || date) return;
    date = value;
    rest = rest.slice(0, m.index) + ' ' + rest.slice(m.index + m[0].length);
  };
  let m = RELATIVE_RE.exec(rest);
  if (m) cut(m, plusDays(now, /^to(day|night)$/i.test(m[1]!) ? 0 : 1));
  if (!date && (m = NAMED_DATE_RE.exec(rest))) cut(m, dayOfYear(now, Number(m[1]), MONTHS.indexOf(m[2]!.toLowerCase())));
  if (!date && (m = SLASH_DATE_RE.exec(rest))) {
    const year = m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : undefined;
    const fraction = year === undefined && m[1] === '1' && ['2', '4', '10', '20'].includes(m[2]!);
    if (!fraction) cut(m, dayOfYear(now, Number(m[1]), Number(m[2]) - 1, year));
  }
  if (!date && (m = WEEKDAY_RE.exec(rest))) {
    const target = WEEKDAYS.indexOf(m[1]!.slice(0, 3).toLowerCase());
    cut(m, plusDays(now, (target - now.getDay() + 7) % 7 || 7));
  }
  return { rest, date };
}

/** The day and time a segment names, and the segment without them. `bareAt` also reads "at 3". */
function takeWhen(segment: string, now: Date, bareAt: boolean): { rest: string; due: NoteDue | null } {
  const { rest: afterDate, date } = takeDate(segment, now);
  let rest = afterDate;
  let time: string | null = null;
  const tries: [RegExp, (m: RegExpExecArray) => string][] = [
    [CLOCK_RE, (m) => clock(Number(m[1]), Number(m[2]), m[3])],
    [AMPM_RE, (m) => clock(Number(m[1]), Number(m[2] ?? 0), m[3])],
    [NOON_RE, () => '12:00'],
    ...(bareAt || date ? [[AT_HOUR_RE, (m: RegExpExecArray) => clock(Number(m[1]), Number(m[2] ?? 0))] as [RegExp, (m: RegExpExecArray) => string]] : []),
  ];
  for (const [re, read] of tries) {
    const m = re.exec(rest);
    if (!m) continue;
    time = read(m);
    rest = rest.slice(0, m.index) + ' ' + rest.slice(m.index + m[0].length);
    break;
  }
  const due = date || time ? { date: isoDay(date ?? now), time } : null;
  return { rest: rest.replace(/\s+/g, ' ').trim(), due };
}

// --- products -------------------------------------------------------------------------------------

const VARIANT_SKU_RE = /-(PAMP-DIWALI|PAMP|COMBIBAR)-BAR$/;
const UNIT = '(?:oz|ounces?|g|grams?|kg|kilos?|tolas?)\\b';
const NUMBER_WORDS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const LEADING_QTY_RE = /^(\d{1,4})\s*[x×](?![a-z])\s*/i;
const PLAIN_QTY_RE = new RegExp(`^(\\d{1,4}|${NUMBER_WORDS.join('|')})\\s+(?!${UNIT})`, 'i');
const TRAILING_QTY_RE = /(?<=\s)[x×]\s?(\d{1,4})(?=\s|$)/i;
const PREMIUM_RE = /(?:\s+(?:at|@|premium|prem|disc(?:ount)?)\s*|\s+)[+-]?(\d{1,2}(?:\.\d{1,2})?)\s*%?(?:\s*(?:premium|prem|disc(?:ount)?))?$/i;
const PREMIUM_ONLY_RE = /^(?:(?:at|@|premium|prem|disc(?:ount)?)\s*)?[+-]?(\d{1,2}(?:\.\d{1,2})?)\s*%?(?:\s*(?:premium|prem|disc(?:ount)?))?$/i;
const LEAD_IN_RE =
  /^(?:(?:i|we|he|she|they|also|maybe|possibly|probably|just|about|another|wants?(?:\s+to\s+(?:buy|sell|collect))?|wanting|looking\s+(?:for|to\s+(?:buy|sell|collect))|interested\s+in|selling|buying|sold|bought|sell|buy|ha(?:ve|s)|got|needs?|ordered)\s+)+/i;
const FORM_WORD_RE = /\b(bars?|coins?|combibar|sov(?:ereign)?s?)\b/i;
const WEIGHT_RE = new RegExp(`\\d\\s*-?\\s*${UNIT}`, 'i');
/** Words that are a product without a weight ("2 maples"). */
const DESIGN_RE = /\b(sovs?|sovereigns?|brits?|britannias?|krugs?|krugers?|krugerrands?|maples?|phils?|philharmonics?|kangaroos?|nuggets?|eagles?)\b/i;

const stripped = new WeakMap<MatchCatalogue, MatchCatalogue>();

/** The catalogue without the PAMP and CombiBar variants, so plain words never settle on one. */
function withoutVariants(cat: MatchCatalogue): MatchCatalogue {
  let hit = stripped.get(cat);
  if (!hit) {
    hit = { ...cat, pricing: cat.pricing.filter((p) => !VARIANT_SKU_RE.test(p.sku.toUpperCase())) };
    stripped.set(cat, hit);
  }
  return hit;
}

/** The PAMP or CombiBar version of a matched bar, when the words name it. */
function variantOf(productId: number, words: string, cat: MatchCatalogue) {
  const variant = /\bcombi ?bars?\b/i.test(words)
    ? 'COMBIBAR'
    : /\bpamp\b/i.test(words)
      ? /\bdiwali\b/i.test(words)
        ? 'PAMP-DIWALI'
        : 'PAMP'
      : null;
  if (!variant) return null;
  const base = cat.pricing.find((p) => p.id === productId)?.sku.toUpperCase();
  if (!base?.endsWith('-BAR')) return null;
  const sku = base.replace(/-BAR$/, `-${variant}-BAR`);
  return cat.pricing.find((p) => p.sku.toUpperCase() === sku) ?? null;
}

type ProductRead = Omit<NoteProduct, 'key' | 'lineIndex' | 'raw'> & { words: string; extra: string };

/** One product with its quantity and premium, or null when the words are not about a product. */
function readProduct(segment: string, catalogue: MatchCatalogue): ProductRead | null {
  const condition = /\s+(?:if|when)\s+.*$/i.exec(segment);
  let words = (condition ? segment.slice(0, condition.index) : segment).replace(LEAD_IN_RE, '').trim();
  let quantity: number | null = null;
  let timesSign = false;
  const leading = LEADING_QTY_RE.exec(words) ?? PLAIN_QTY_RE.exec(words);
  if (leading) {
    const n = leading[1]!.toLowerCase();
    quantity = NUMBER_WORDS.indexOf(n) + 1 || Number(n);
    timesSign = LEADING_QTY_RE.test(words);
    words = words.slice(leading[0].length);
  } else {
    const trailing = TRAILING_QTY_RE.exec(words);
    if (trailing) {
      quantity = Number(trailing[1]);
      timesSign = true;
      words = (words.slice(0, trailing.index) + words.slice(trailing.index + trailing[0].length)).replace(/\s+/g, ' ').trim();
    }
  }
  if (quantity === null) {
    // "two kilo bars" is two bars of a kilo, not one of two kilos.
    const kilos = new RegExp(`^(\\d{1,4}|${NUMBER_WORDS.join('|')})\\s+(?=kilo\\s*bars?\\b)`, 'i').exec(words);
    if (kilos) {
      quantity = NUMBER_WORDS.indexOf(kilos[1]!.toLowerCase()) + 1 || Number(kilos[1]);
      words = words.slice(kilos[0].length);
    }
  }
  words = words
    .replace(/\bhalf\s+(?:a\s+)?kilo\b/gi, '500g')
    .replace(/(?<!\d\s*)\b(?:a\s+)?kilo(?:gram)?(?=\s|$)/gi, '1kg');
  let percent: number | null = null;
  const premium = PREMIUM_RE.exec(words);
  if (premium) {
    percent = Number(premium[1]);
    words = words.slice(0, premium.index).trim();
  }
  if (!words || quantity === 0) return null;
  const hasWeight = WEIGHT_RE.test(words);
  const hasDesign = DESIGN_RE.test(words);
  const hasForm = FORM_WORD_RE.test(words);
  if (!hasWeight && !hasDesign && !hasForm && !timesSign) return null;

  const textMetal = /\bsilver\b/i.test(words)
    ? 'SILVER'
    : /\bplatinum\b/i.test(words)
      ? 'PLATINUM'
      : /\bpalladium\b/i.test(words)
        ? 'PALLADIUM'
        : /\bgold\b/i.test(words)
          ? 'GOLD'
          : null;
  const match = matchProductName({ text: words, metal: textMetal ?? 'GOLD' }, withoutVariants(catalogue));
  const matched = (match.outcome === 'PRICING' || match.outcome === 'SPECIFIC') && match.productId !== undefined;
  // A sentence that happens to hold a product word ("check the gold bar certificate") stays text.
  const extraWords = words
    .split(/\s+/)
    .filter((w) => !WEIGHT_RE.test(w) && !DESIGN_RE.test(w) && !FORM_WORD_RE.test(w)).length;
  if (quantity === null && extraWords > (hasWeight ? 3 : 1)) return null;
  if (!matched && quantity === null && !hasWeight) return null;

  const variant = matched ? variantOf(match.productId!, words, catalogue) : null;
  const productId = variant?.id ?? (matched ? match.productId! : null);
  const specific =
    !variant && matched && match.salesProductId !== undefined
      ? catalogue.specific?.find((s) => s.id === match.salesProductId)
      : undefined;
  return {
    words,
    extra: condition ? condition[0].trim() : '',
    quantity: quantity ?? 1,
    quantityGiven: quantity !== null,
    productId,
    ...(specific ? { salesProductId: specific.id } : {}),
    label: specific?.name ?? catalogue.pricing.find((p) => p.id === productId)?.name ?? words,
    metal: match.metal ?? textMetal ?? 'GOLD',
    metalGiven: textMetal !== null,
    percent,
    confidence: matched ? match.confidence : 'UNCLEAR',
    ...(matched && match.question && !variant ? { question: match.question } : {}),
  };
}

/** "2 maples and 1 brit": several products in one segment, only when every part is one. */
function readProducts(segment: string, catalogue: MatchCatalogue): ProductRead[] {
  const parts = segment.split(/\s+(?:and|\+|&|plus)\s+/i);
  if (parts.length > 1) {
    const each = parts.map((p) => readProduct(p, catalogue));
    if (each.every((p) => p !== null)) return each as ProductRead[];
  }
  const one = readProduct(segment, catalogue);
  return one ? [one] : [];
}

// --- the note -------------------------------------------------------------------------------------

const TYPE_RE = /^\s*(quote|buy\s?back|collect(?:ion)?|tasks?|call(?!\s*back))\b\s*[:\-–]?\s*/i;
const TODO_RE =
  /^(?:to\s?do\b|remember|remind|ring|call|phone|check|send|e-?mail|book|order|confirm|follow[\s-]?up|chase|ask|meet|post|prepare|print|pay)\b|\b(?:call\s?back|ring\s?back|callback|appointment|appt|holdings recap)\b/i;
const PAYMENT_RE = /(?:\b(?:paying|pays|pay|will pay|by|in|with)\s+)*\b(cash|(?:debit |credit )?card)\b(?:\s+payment)?/i;
const NAME_RE = /^\p{L}[\p{L}'’.\-]*(?: \p{L}[\p{L}'’.\-]*){0,3}$/u;
const NOT_NAME_RE =
  /\b(?:new|existing|regular|customer|client|gold|silver|platinum|palladium|urgent|asap|yes|no|ok|vat|delivery|collection|interested|price|premium|safe|in|for|the|a|to|of|and|is|not|with|on|at|from|wants?|looking|call|back|quote|buyback|today|tomorrow|sold|bought|sell|selling|buy|buying|maybe|possibly|probably|also|have|got|need|needs|ordered|another|i|we|kilos?|bars?|coins?|asked|asks|about|said|says|very|will|would|he|she|they|her|his|has|had|was|been|came|some|more|just|note)\b/i;
/** A name is looked for only this far down. */
const NAME_SEGMENTS = 4;
const NAME_THEN_PRODUCT_RE = /^(\D+?)\s+(\d{1,4}(?:\s*[x×](?![a-z])|\s).*)$/i;

/** The words as a person's name, or null. */
function asName(words: string): string | null {
  const name = words.replace(/^(?:(?:for|name\s+is|name\s*:?)\s+|(?:mr|mrs|ms)\.?\s+)/i, '').trim();
  if (!NAME_RE.test(name) || NOT_NAME_RE.test(name)) return null;
  // Capitalised words, or two or three words typed in a hurry; a longer run in small letters is a sentence.
  const parts = name.split(' ').length;
  return /^\p{Lu}/u.test(name) || (parts >= 2 && parts <= 3) ? name : null;
}

const typeOfWord = (word: string): NoteType => {
  const w = word.toLowerCase();
  if (w.startsWith('buy')) return 'buyback';
  if (w.startsWith('collect')) return 'collect';
  if (w.startsWith('task')) return 'task';
  return w as NoteType;
};

/** Lines, then commas; a comma inside "10,000" does not separate. */
const splitSegments = (line: string) => line.split(/(?<!\d),|,(?!\d{3}(?!\d))/);

const keyFactory = () => {
  const seen = new Map<string, number>();
  return (prefix: string, words: string) => {
    const base = `${prefix}:${words.toLowerCase().replace(/\s+/g, ' ').trim()}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return `${base}#${n}`;
  };
};

function readTaskLines(lines: string[], now: Date, note: ParsedNote): void {
  const key = keyFactory();
  let first = true;
  lines.forEach((line, lineIndex) => {
    let segment = line.trim();
    if (first && segment) {
      first = false;
      segment = segment.replace(/^tasks?\b\s*[:\-–]?\s*/i, '');
    }
    const { found } = takePrivate(segment, lineIndex, note.warnings);
    segment = segment.replace(/^(?:[-*•]|\[\s?\]|\d+[.)])\s+/, '').trim();
    if (!segment) return;
    if (found) {
      note.todos.push({ key: key('t', segment), lineIndex, text: segment, due: null });
      return;
    }
    const { rest, due } = takeWhen(segment, now, true);
    const text = rest || segment;
    note.todos.push({ key: key('t', text), lineIndex, text, due });
  });
}

function readLines(lines: string[], options: ParseNoteOptions, note: ParsedNote): void {
  const key = keyFactory();
  const { now, catalogue } = options;
  let position = 0;
  let lastProduct: NoteProduct | null = null;
  let openTodo: NoteTodo | null = null;

  lines.forEach((line, lineIndex) => {
    for (const piece of splitSegments(line)) {
      let segment = piece.trim();
      if (position === 0) {
        const after = segment.replace(TYPE_RE, '');
        // "call Ann at 3" is also the to-do: keep the word, and take the name from it.
        if (/^call\b/i.test(segment) && takeWhen(after, now, true).due) {
          note.name = asName(takeWhen(after, now, true).rest);
        } else segment = after;
      }
      if (!segment) {
        if (piece.trim()) position++;
        continue;
      }
      position++;
      const addText = (text: string) => note.texts.push({ key: key('x', text), lineIndex, text });
      const addTodo = (text: string, due: NoteDue | null) => {
        const todo = { key: key('t', text), lineIndex, text, due };
        note.todos.push(todo);
        openTodo = due ? null : todo;
      };

      const priv = takePrivate(segment, lineIndex, note.warnings);
      if (priv.found) {
        addText(segment);
        continue;
      }

      let rest = segment;
      let detail = false;
      const email = EMAIL_RE.exec(rest);
      if (email && !note.email) {
        note.email = email[0].replace(/\.$/, '');
        rest = rest.replace(email[0], ' ');
        detail = true;
      }
      const phone = note.phone ? null : findPhone(rest);
      if (phone) {
        note.phone = phone;
        rest = rest.replace(phone, ' ');
        detail = true;
      }
      if (detail) rest = dropLabels(rest);
      rest = rest.replace(/\s+/g, ' ').trim();
      if (!rest) continue;

      const premiumOnly = PREMIUM_ONLY_RE.exec(rest);
      if (premiumOnly && lastProduct && lastProduct.percent === null && lineIndex - lastProduct.lineIndex <= 1) {
        lastProduct.percent = Number(premiumOnly[1]);
        continue;
      }

      const pay = PAYMENT_RE.exec(rest);
      if (pay) {
        note.payment = pay[1]!.toLowerCase() === 'cash' ? 'CASH' : 'CARD';
        const without = (rest.slice(0, pay.index) + rest.slice(pay.index + pay[0].length)).replace(/\s+/g, ' ').trim();
        if (!without) continue;
        rest = without;
      }

      const joined = position <= NAME_SEGMENTS && !note.name ? NAME_THEN_PRODUCT_RE.exec(rest) : null;
      // With no comma, only a full capitalised name is split off: a single word is more often "Sold" than a person.
      const leadingName = joined && /^\p{Lu}\S*(?:\s+\p{Lu}\S*)+$/u.test(joined[1]!) ? asName(joined[1]!) : null;
      if (leadingName && !TODO_RE.test(rest) && readProducts(joined![2]!, catalogue).length > 0) {
        note.name = leadingName;
        rest = joined![2]!;
      }

      const when = takeWhen(rest, now, false);
      const isTodo = TODO_RE.test(rest);
      const products = isTodo ? [] : readProducts(when.rest, catalogue);
      if (products.length > 0) {
        for (const { words, extra, ...p } of products) {
          lastProduct = { key: key('p', normaliseProductText(words)), lineIndex, raw: segment, ...p };
          note.products.push(lastProduct);
          if (extra) addText(extra);
        }
        if (when.due) addTodo(segment, when.due);
        continue;
      }

      const timed = takeWhen(rest, now, true);
      if (timed.due) {
        // "ring back, tomorrow at 10": a time on its own belongs to the to-do just before it.
        const pending = openTodo as NoteTodo | null;
        if (!timed.rest && pending) {
          pending.due = timed.due;
          openTodo = null;
        } else addTodo(timed.rest || segment, timed.due);
        continue;
      }
      if (isTodo) {
        addTodo(rest.replace(/^to\s?do\b\s*[:\-–]?\s*/i, ''), null);
        continue;
      }

      const name = position <= NAME_SEGMENTS && !note.name ? asName(rest) : null;
      if (name) {
        note.name = name;
        continue;
      }
      addText(rest);
    }
  });
}

function missingFields(note: ParsedNote): NoteMissingField[] {
  if (note.type === null || note.type === 'task') return [];
  const need: NoteMissingField[] =
    note.type === 'quote' || note.type === 'buyback' ? ['name', 'email', 'phone', 'product'] : ['name', 'phone'];
  return need.filter((f) => (f === 'product' ? note.products.length === 0 : !note[f]));
}

export function parseNote(text: string, options: ParseNoteOptions): ParsedNote {
  const corrections = options.corrections ?? {};
  const lines = String(text ?? '').split(/\r?\n/);
  const firstLine = lines.find((l) => l.trim()) ?? '';
  const written = TYPE_RE.exec(firstLine);
  const type = corrections.type !== undefined ? corrections.type : written ? typeOfWord(written[1]!) : null;

  const note: ParsedNote = {
    type,
    suggestedType: null,
    name: null,
    email: null,
    phone: null,
    payment: null,
    products: [],
    todos: [],
    texts: [],
    warnings: [],
    missing: [],
  };
  if (type === 'task') readTaskLines(lines, options.now, note);
  else readLines(lines, options, note);

  if (type === null) {
    note.suggestedType = note.products.length > 0 ? 'quote' : note.todos.length > 0 && !note.phone && !note.email ? 'task' : null;
  }

  if (corrections.name !== undefined) note.name = corrections.name;
  if (corrections.email !== undefined) note.email = corrections.email;
  if (corrections.phone !== undefined) note.phone = corrections.phone;
  if (corrections.payment !== undefined) note.payment = corrections.payment;
  note.products = note.products.flatMap((p) => {
    const c = corrections.products?.[p.key];
    if (!c) return [p];
    const { removed, ...changes } = c;
    if (removed) return [];
    const fixed: NoteProduct = { ...p, ...changes };
    // A person who picked the product has answered the question, and an earlier specific product no longer holds.
    if (changes.productId !== undefined) {
      fixed.confidence = 'CERTAIN';
      delete fixed.question;
      if (changes.salesProductId === undefined) delete fixed.salesProductId;
    }
    if (changes.quantity !== undefined) fixed.quantityGiven = true;
    if (changes.metal !== undefined) fixed.metalGiven = true;
    return [fixed];
  });
  note.todos = note.todos.flatMap((t) => {
    const c = corrections.todos?.[t.key];
    if (!c) return [t];
    const { removed, ...changes } = c;
    return removed ? [] : [{ ...t, ...changes }];
  });

  note.missing = missingFields(note);
  return note;
}
