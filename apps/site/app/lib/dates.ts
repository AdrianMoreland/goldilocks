import type { BranchHours } from "../config/company";

const TZ = "Europe/Dublin";

const partsFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export interface DublinParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  /** 0 = Sunday ... 6 = Saturday. */
  weekday: number;
}

export function dublinParts(date: Date): DublinParts {
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(partsFormat.formatToParts(date).find((p) => p.type === type)?.value);
  const year = get("year");
  const month = get("month");
  const day = get("day");
  return { year, month, day, hour: get("hour"), minute: get("minute"), weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay() };
}

/** The instant at which Irish wall-clock time reads the given date and time (handles summer time). */
export function dublinTimeToDate(year: number, month: number, day: number, hour = 0, minute = 0): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const seen = dublinParts(new Date(guess));
  const seenAsUtc = Date.UTC(seen.year, seen.month - 1, seen.day, seen.hour, seen.minute);
  let result = guess - (seenAsUtc - guess);
  // Across a clock change the first guess can be an hour out; one more pass settles it.
  const again = dublinParts(new Date(result));
  result -= Date.UTC(again.year, again.month - 1, again.day, again.hour, again.minute) - guess;
  return new Date(result);
}

const minutesOf = (hhmm: string) => {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

export function isOpen(date: Date, hours: BranchHours): boolean {
  const p = dublinParts(date);
  const now = p.hour * 60 + p.minute;
  return hours.days.includes(p.weekday) && now >= minutesOf(hours.open) && now < minutesOf(hours.close);
}

/** The next moment the office opens: now's opening if it has not happened yet today, else the next open day. */
export function nextOpening(date: Date, hours: BranchHours): Date {
  const p = dublinParts(date);
  const now = p.hour * 60 + p.minute;
  const open = minutesOf(hours.open);
  for (let offset = 0; offset <= 7; offset++) {
    const day = new Date(Date.UTC(p.year, p.month - 1, p.day + offset));
    if (!hours.days.includes(day.getUTCDay())) continue;
    if (offset === 0 && now >= open) continue;
    return dublinTimeToDate(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), Math.floor(open / 60), open % 60);
  }
  return date;
}

/** `days` business days after the Irish date of `from`, skipping Saturdays and Sundays. Returned at midday Irish time. */
export function estimateCollectionDate(from: Date, days: number): Date {
  const p = dublinParts(from);
  const cursor = new Date(Date.UTC(p.year, p.month - 1, p.day));
  let remaining = days;
  while (remaining > 0) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const dow = cursor.getUTCDay();
    if (dow !== 0 && dow !== 6) remaining--;
  }
  // A weekend request lands on the same date as one made on the Friday before.
  return dublinTimeToDate(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, cursor.getUTCDate(), 12, 0);
}

const longDate = new Intl.DateTimeFormat("en-IE", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric" });
export const formatLongDate = (date: Date) => longDate.format(date);

const shortDate = new Intl.DateTimeFormat("en-IE", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" });
/** "Mon 7 Dec", for ready dates. */
export const formatShortDate = (date: Date) => shortDate.format(date).replace(",", "");
