/**
 * Reads one purchase line, however staff typed it, into the recap's three columns: the product as weight and type
 * only ("1oz coin", "50g bar"), its refinery or mint, and the serial number of each bar. Pure.
 */
import { parseUnitWeight, unitSpec } from './documents';
import { readForeignCoin } from './product-match-coins';
import { listedRefinery, REFINERIES } from './refineries';

export type LineType = 'coin' | 'bar';

/** One bar as printed: its serial and the refinery named for it ("" when none is). */
export interface PrintedBar {
  serial: string;
  refinery: string;
}

/** How a refinery is written on the recap, where its usual name is not just its words with a capital. */
const DISPLAY: Record<string, string> = {
  'PAMP SUISSE': 'PAMP Suisse',
  'BAIRD & CO': 'Baird & Co',
  'C HAFNER': 'C. Hafner',
  'MUNZE OSTERREICH': 'Austrian Mint',
  'OPM METALS': 'OPM Metals',
  SEMPSA: 'SEMPSA',
};

/** Names seen on invoices that the product tables do not use, so the shared refinery list leaves them out. */
const EXTRA_REFINERIES: ReadonlyArray<readonly [string, string]> = [
  ['Canadian Mint', 'Royal Canadian Mint'],
  ['RCM', 'Royal Canadian Mint'],
  ['JBR', 'JBR'],
  ['UBS', 'UBS'],
  ['Agosi', 'Agosi'],
  ['Commerzbank', 'Commerzbank'],
  ['Heimerle', 'Heimerle + Meule'],
  ['Republic Metals', 'Republic Metals'],
  ['South African Mint', 'South African Mint'],
  ['StoneX', 'StoneX'],
  ['Geiger', 'Geiger Edelmetalle'],
  ['Bulmint', 'Bulgarian Mint'],
  ['Bulgarian Mint', 'Bulgarian Mint'],
  ['Scottish Bullion', 'Scottish Bullion'],
  ['JM', 'Johnson Matthey'],
  ['PMAP', 'PAMP Suisse'],
];

const titleCase = (s: string): string => s.toLowerCase().replace(/(^|[\s-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());

/** A refinery in the one form the recap prints ("VALCAMBI" and "Valcambi Suisse" are "Valcambi Suisse"); "" for mixed. */
export function refineryLabel(text: string | null | undefined): string {
  const raw = (text ?? '').trim();
  if (!raw) return '';
  const extra = EXTRA_REFINERIES.find(([spelling]) => spelling.toLowerCase() === raw.toLowerCase());
  if (extra) return extra[1];
  const listed = listedRefinery(raw);
  if (listed === null) return '';
  return listed ? (DISPLAY[listed] ?? titleCase(listed)) : raw;
}

const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const spellingRe = (s: string): string =>
  fold(s)
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .join('[^A-Za-z0-9]{0,3}');

const REFINERY_NAMES = [
  ...REFINERIES.flatMap((r) => [r.refinery, ...r.spellings].map((s) => [s, DISPLAY[r.refinery] ?? titleCase(r.refinery)] as const)),
  ...EXTRA_REFINERIES,
].sort((a, b) => b[0].length - a[0].length);
const LABEL_OF = new Map(REFINERY_NAMES.map(([s, label]) => [fold(s).toLowerCase().replace(/[^a-z0-9]/g, ''), label]));
const REFINERY_RE = new RegExp(`(?<![A-Za-z0-9])(?:${REFINERY_NAMES.map(([s]) => spellingRe(s)).join('|')})(?![A-Za-z0-9])`, 'gi');

/** Names typed often enough to be misspelled often. */
const OFTEN_MISTYPED = ['Valcambi', 'Metalor', 'Umicore', 'Heraeus', 'Argor'];

/** Whether a is b with its letters in another order, or with one letter added, dropped or changed. */
function oneSlip(a: string, b: string): boolean {
  if ([...a].sort().join('') === [...b].sort().join('')) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y || x === y.slice(1) || x.slice(1) === y.slice(1);
}

/** Refinery names with a slip put right ("Vakcambi", "Metloar"), and a serial stuck to a name set apart. */
function tidyNames(text: string): string {
  return text
    .replace(/([a-z]{2})(?=[A-Z]{0,3}\d{4,})/g, '$1 ')
    .replace(/[A-Za-z]{4,9}/g, (w) => OFTEN_MISTYPED.find((n) => oneSlip(w.toLowerCase(), n.toLowerCase())) ?? w);
}

/** Every refinery named in the text, in order, with where its name starts and ends. */
function refineriesIn(text: string): { label: string; at: number; end: number }[] {
  return [...text.matchAll(REFINERY_RE)].map((m) => ({
    label: LABEL_OF.get(m[0].toLowerCase().replace(/[^a-z0-9]/g, '')) ?? '',
    at: m.index,
    end: m.index + m[0].length,
  }));
}

/** Coins by name, first match wins. The label is what the recap prints as the mint. */
const COIN_NAMES: ReadonlyArray<readonly [RegExp, string]> = [
  [/krugg?er+ands?\b|\bkrugers?\b/i, 'Krugerrand'],
  [/kangaroo/i, 'Kangaroo'],
  [/\bnuggets?\b/i, 'Nugget'],
  [/britt?ann?ia/i, 'Britannia'],
  [/\bmaple/i, 'Maple Leaf'],
  [/phil+h?armoni/i, 'Philharmonic'],
  [/buffalo/i, 'Buffalo'],
  [/\bpandas?\b/i, 'Panda'],
  [/trees? of life/i, 'Tree of Life'],
  [/queen'?s'? beast/i, "Queen's Beasts"],
  [/tudor beast/i, 'Tudor Beasts'],
  [/koala/i, 'Koala'],
  [/kookaburra/i, 'Kookaburra'],
  [/athenian owl/i, 'Athenian Owl'],
  [/\blibertad/i, 'Libertad'],
  [/\bangels?\b/i, 'Angel'],
  [/\blunar\b|year of the/i, 'Lunar'],
  [/half[\s-]*sovereign/i, 'Half Sovereign'],
  [/quarter[\s-]*sovereign/i, 'Quarter Sovereign'],
  [/double[\s-]*sovereign/i, 'Double Sovereign'],
  [/(?:quintuple|five|5)[\s-]*sovereign/i, 'Quintuple Sovereign'],
  [/sovereign/i, 'Full Sovereign'],
];
const EAGLE = /(?:american|gold|silver|platinum)\s+(?:gold\s+|silver\s+)?eagle|\beagles?\b/i;

/** The coin a text names, as the recap prints it, or "". */
function coinName(text: string): string {
  const known = COIN_NAMES.find(([re]) => re.test(text));
  if (known) return known[1];
  const foreign = readForeignCoin(text);
  if (foreign?.sure) return foreign.coin.name;
  return EAGLE.test(text) ? 'American Eagle' : '';
}

const BAR = /\bbars?\b|combi\s?bar|kinebar|\bingots?\b/i;
/** Sold by weight for its metal: not a coin or bar to name. */
const LOOSE = /\bmelt\b|\bscrap\b/i;
const COIN = /\bcoins?\b|maplegram|\bproofs?\b/i;

/** Whether the names say coin or bar. The first name that says either decides; "Britannia bar" is a bar. */
export function lineType(...names: (string | null | undefined)[]): LineType | null {
  for (const name of names) {
    if (!name) continue;
    if (LOOSE.test(name)) return null;
    if (BAR.test(name)) return 'bar';
    if (COIN.test(name) || coinName(name)) return 'coin';
  }
  // "1oz Pamp Suisse": a refinery with no other word is its bar
  return names.some((n) => n && refineriesIn(fold(n)).some((r) => !/mint/i.test(r.label))) ? 'bar' : null;
}

const FRACTION: Record<string, string> = { half: '1/2', quarter: '1/4', tenth: '1/10', twentieth: '1/20' };
const num = (n: number): string => String(Math.round(n * 100) / 100);

/** The weight as the trade writes it: "1oz", "1/10oz", "50g", "1kg"; null when the text names none. */
function weightLabel(text: string): string | null {
  const word = /\b(half|quarter|tenth|twentieth)[\s-]*(?:an?\s+)?(?:troy\s*)?(?:oz|ounce)/i.exec(text)?.[1];
  if (word) return `${FRACTION[word.toLowerCase()]}oz`;
  const fraction = /(\d+)\s*\/\s*(\d+)\s*(?:troy\s*)?(?:oz|ounces?)\b/i.exec(text);
  if (fraction) return `${fraction[1]}/${fraction[2]}oz`;
  const tola = /(\d+)\s*tolas?\b/i.exec(text);
  if (tola) return `${tola[1]} tola`;
  const w = parseUnitWeight(text);
  if (!w) return null;
  if (w.unit === 'oz') return `${num(w.value)}oz`;
  return w.value >= 1000 ? `${num(w.value / 1000)}kg` : `${num(w.value)}g`;
}

export interface LineText {
  /** The product as named: the product table's name, or the printed one. */
  itemName: string;
  /** The name printed on the document, when `itemName` is not it. */
  printedName?: string | null;
  /** Everything printed under the name. */
  description?: string | null;
  metal: 'GOLD' | 'SILVER';
  weightLabel?: string | null;
  purityPermille?: number | null;
  /** The product table's refinery. */
  refinery?: string | null;
}

/**
 * The recap's product and refinery or mint columns. The product is weight and type only, never a year. A line that
 * names no weight or type keeps its own name without the year, so nothing is invented.
 */
export function recapProduct(line: LineText): { product: string; type: LineType | null; mint: string } {
  const names = [line.printedName, line.itemName].filter((n): n is string => !!n);
  const type = lineType(...names, names.some((n) => LOOSE.test(n)) ? null : line.description);
  const all = [...names, line.description ?? ''];
  // the weight comes from a name first; a coin with none has its usual one
  let weight = names.map(weightLabel).find(Boolean) ?? null;
  if (!weight && type === 'coin') {
    const usual = unitSpec(line).weight;
    if (usual) weight = usual.unit === 'oz' ? '1oz' : `${num(usual.value)}g`;
  }
  weight ??= weightLabel(line.description ?? '');
  const product =
    weight && type
      ? `${weight} ${type}`
      : line.itemName
          .replace(/\s*\((?:(?:19|20)\d{2}|mixed years?)\)/gi, '')
          .replace(/\s*-?\s*mixed years?\b/gi, '')
          .replace(/\s{2,}/g, ' ')
          .trim();
  const coin = type === 'bar' ? '' : all.map(coinName).find(Boolean);
  const printed = all.flatMap((t) => refineriesIn(tidyNames(fold(t))).map((r) => r.label));
  // our own name in a note ("sold back to Merrion Gold") is not the refinery when another is known
  const refinery = printed.find((l) => l !== 'Merrion Gold');
  return { product, type, mint: coin || refinery || refineryLabel(line.refinery) || printed[0] || '' };
}

/** Numbers on an invoice line that are never serials. Each is cut out before serials are looked for. */
const NOT_SERIALS: readonly RegExp[] = [
  /(?<!\d)\d{1,2}([./-])\d{1,2}\1\d{2,5}(?!\d)/g, // 24.09.25, 14/08/2026, and a slip like 02/05/20204
  /\b\d{3}\/1000\b/g, // fineness
  /\((?:grams?|oz|ounces?)\)\s*:?\s*[\d.,]+/gi,
  /(?<!\d)71(?:06|08|18)\d{4,6}(?!\d)/g, // customs codes
  /\bEORI\b\W*\w+/gi,
  /(?<!\d)20\d{2}([./-])\d{1,2}\1\d{1,2}(?!\d)/g,
  /\b(?:collect\w*|deliver\w*|sold|bought|posted)\b[\s:-]*\d{1,2}[./-]\d{1,2}(?!\d)/gi,
  /\b(?:commodity|tariff|hs|hts)\s*(?:code)?\s*(?:no\.?)?\s*[-:]?\s*\d{4,10}/gi,
  /\b(?:ticket|order|invoice|from|a-?mark|po|ref(?:erence)?)\s*(?:no\.?|number)?\s*[:#]+\s*[A-Z-]*\d+/gi,
  /\b(?:INV|PSIN|PPIN|PPI|SOR|POR|SQT|SO|PO)-?\d{4,}/g,
  /\b(?:DU-)?G?P-?20\d{6}\b/g,
  /(?:tel|phone|mobile)\b[^A-Za-z]{6,20}|\+\d[\d\s()-]{7,}\d/gi,
  /[€$£]\s*\d[\d.,]*/g,
  /\d[\d.,]*\s*(?:€|eur|euro|gbp|usd)\b/gi,
  /(?<![A-Za-z\d])\d[\d.,]*\s*(?:troy\s*)?(?:oz|ounces?|g|gr|grams?|gram|kg|kilos?|%|ct|carats?|k|mm|x|years?|weeks?|days?|pcs|pieces?|bars?|coins?)\b/gi,
  /\d[\d.,]*\s*%/g,
  /(?<![A-Za-z\d.])\d{1,3}(?:,\d{3})+(?:\.\d+)?(?!\d)/g, // 70,000.62
  /(?<![A-Za-z\d])\d{0,4}\.\d{1,4}(?!\d)/g, // 999.9, .9167
];

/** "AA900220", "AA 900220", "AB-000101", "2020-000001", "0100/0200", "L90000001N", "9000826". */
const SERIAL =
  /(?<![A-Za-z0-9])(?:[A-Z]{1,5}-\d{3,10}|(?!(?:MG|NO|OZ|KG|EU|UK|US|CH|TO|OF|IN|ON|AT)\s)[A-Z]{1,2}\s\d{4,8}|\d{4}-\d{5,8}|\d{4}\/\d{4}|(?=(?:[A-Z]*\d){4})[A-Z0-9]{4,14}|[A-Z]{1,3}\d{3})(?![A-Za-z0-9])/g;
const YEAR = /^(?:19|20)\d{2}$/;
const LABELS = /^(?:serials?|numbers?|nos?|sn|collect\w*|deliver\w*|bars?|purity|origin|weight|code|manufacturer|contact|date|delivery|gold|silver|bullion|investment|grade|storage|fine|cast|from|x)$/i;

/** A refinery not on any list, written right in front of the first serial: "XY A1001" or "New Refinery: 12345". */
function unlistedRefinery(before: string): string {
  const named = /(?:^|[\n¦]|\s-\s)\s*([A-Z][A-Za-z&.+' -]{2,30}?)\s*:\s*$/.exec(before)?.[1];
  if (named && !named.split(/\s+/).some((w) => LABELS.test(w))) return named.trim();
  // "Geiger Edelmetalle A9000638": capitalised words that start their part of the line
  const words = /(?:^|[\n¦]|-)\s*((?:[A-Z][A-Za-z&.']*\s+){2,4})$/.exec(before)?.[1]?.trim();
  if (words && !words.split(/\s+/).some((w) => LABELS.test(w))) return words;
  const short = /(?<![A-Za-z])([A-Z]{2,5})\s*[-:]?\s*$/.exec(before)?.[1];
  return short && !LABELS.test(short) ? short : '';
}

/** "AA1001 - AA1005" for five bars: the bars between, when first and last are exactly that far apart. */
function rangeOf(text: string, bars: PrintedBar[], quantity: number): PrintedBar[] | null {
  const [a, b] = bars;
  if (bars.length !== 2 || !a || !b || quantity < 3) return null;
  const from = /^(\D*)(\d+)$/.exec(a.serial);
  const to = /^(\D*)(\d+)$/.exec(b.serial);
  if (!from || !to || from[1] !== to[1] || from[2]!.length !== to[2]!.length) return null;
  if (Number(to[2]) - Number(from[2]) + 1 !== quantity || !/\d\s*(?:-|–|to)\s*[A-Z]*\s?\d/i.test(text)) return null;
  return Array.from({ length: quantity }, (_, i) => ({
    refinery: a.refinery,
    serial: `${from[1]}${String(Number(from[2]) + i).padStart(from[2]!.length, '0')}`,
  }));
}

/**
 * The bars printed on a line: each serial with the refinery named before it. Line breaks, spaces, colons, dashes and
 * separators do not matter, and dates, codes, prices and weights are not taken for serials. When more numbers look
 * like serials than there are bars, the surer ones are kept; the caller compares the count with the quantity.
 */
export function readBars(description: string, quantity: number): PrintedBar[] {
  let text = tidyNames(fold(description.replace(/\u00a0/g, ' '))).replace(/\b[A-Za-z]{1,2}(?=\d{5,8}\b)/g, (letters) => letters.toUpperCase());
  for (const re of NOT_SERIALS) text = text.replace(re, ' ¦ ');
  const named = refineriesIn(text);
  // the names go, so a letter of theirs is never read as part of a serial
  for (const r of named) text = text.slice(0, r.at) + ' '.repeat(r.end - r.at) + text.slice(r.end);

  const found: (PrintedBar & { sure: boolean })[] = [];
  let unlisted: string | null = null;
  let last = -1;
  for (const m of text.matchAll(SERIAL)) {
    const serial = m[0].replace(/\s+/g, '');
    if (YEAR.test(serial)) continue;
    const before = named.filter((r) => r.end <= m.index).at(-1);
    // four digits alone are a serial only right after a refinery or another serial
    const start = Math.max(last, before?.end ?? -1);
    if (/^\d{4}$/.test(serial) && (start < 0 || /[^\s,;:|/-]/.test(text.slice(start, m.index)))) continue;
    last = m.index + m[0].length;
    unlisted ??= before ? '' : unlistedRefinery(text.slice(0, m.index)) || (serial.startsWith('MGA') ? 'Merrion Gold' : '');
    found.push({ serial, refinery: before?.label ?? (unlisted || named[0]?.label || ''), sure: serial.length > 4 });
  }
  const unique = found.filter((f, i) => found.findIndex((o) => o.serial === f.serial) === i);
  // a serial typed twice is kept as printed only when that is what the quantity says
  let kept = found.length === quantity ? found : unique;
  if (kept.length > quantity && kept.some((f) => f.sure)) kept = kept.filter((f) => f.sure);
  const bars = kept.map(({ serial, refinery }) => ({ serial, refinery }));
  return rangeOf(text, bars, quantity) ?? bars;
}

/** The refinery of the bars that print no serial: the one named that no serial has, or the only one named. */
export function refineryOfRest(description: string, bars: PrintedBar[]): string {
  const named = [...new Set(refineriesIn(tidyNames(fold(description))).map((r) => r.label))];
  const unused = named.filter((n) => !bars.some((b) => b.refinery === n));
  if (unused.length === 1) return unused[0]!;
  return unused.length === 0 && named.length === 1 ? named[0]! : '';
}
