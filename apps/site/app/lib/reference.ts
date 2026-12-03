import { dublinParts } from "./dates";

// No 0, O, 1, I or L: a reference is read aloud and typed into a bank transfer.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** `MG-YYMMDD-XXXX`, dated in Irish time. `random` returns a float in [0, 1) and is injectable for tests. */
export function generateReference(now: Date = new Date(), random: () => number = Math.random): string {
  const p = dublinParts(now);
  const yymmdd = `${String(p.year).slice(-2)}${String(p.month).padStart(2, "0")}${String(p.day).padStart(2, "0")}`;
  let suffix = "";
  for (let i = 0; i < 4; i++) suffix += ALPHABET[Math.floor(random() * ALPHABET.length)];
  return `MG-${yymmdd}-${suffix}`;
}

export const REFERENCE_PATTERN = /^MG-\d{6}-[A-Z2-9]{4}$/;
