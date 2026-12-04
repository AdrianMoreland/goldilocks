/** A one-day calendar entry (.ics) for collecting an order. All-day, so no time zone is needed. */
export function collectionIcs({ reference, date, title, location, now = new Date() }: { reference: string; date: Date; title: string; location: string; now?: Date }): string {
  const day = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
  const next = new Date(date.getTime() + 86_400_000);
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  // Commas, semicolons and backslashes are escaped as RFC 5545 asks.
  const text = (s: string) => s.replace(/([\\,;])/g, "\\$1").replace(/\n/g, "\\n");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Merrion Gold//Order request//EN",
    "BEGIN:VEVENT",
    `UID:${reference}@merriongold.ie`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${day(date)}`,
    `DTEND;VALUE=DATE:${day(next)}`,
    `SUMMARY:${text(title)}`,
    `LOCATION:${text(location)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

/** Bank details as plain text, for the Copy button: each account, then the payment reference once. */
export const bankText = (accounts: readonly { bank: string; accountName: string; iban: string; bic: string }[], reference: string) =>
  [
    ...accounts.map((a) => [`Bank: ${a.bank}`, `Account name: ${a.accountName}`, `IBAN: ${a.iban}`, `BIC: ${a.bic}`].join("\n")),
    `Reference: ${reference}`,
  ].join("\n\n");
