// Catches the common slip of mistyping a well-known mail provider ("gmial.com"), so a sign-up can offer the fix
// instead of sending a request nobody can answer. Only exact matches on a short list of known slips are offered.
const DOMAIN_FIXES: Readonly<Record<string, string>> = {
  "gmial.com": "gmail.com",
  "gmai.com": "gmail.com",
  "gamil.com": "gmail.com",
  "gmail.co": "gmail.com",
  "gmail.con": "gmail.com",
  "gmal.com": "gmail.com",
  "hotmial.com": "hotmail.com",
  "hotmail.con": "hotmail.com",
  "hotmai.com": "hotmail.com",
  "outlok.com": "outlook.com",
  "outlook.con": "outlook.com",
  "yaho.com": "yahoo.com",
  "yahoo.con": "yahoo.com",
  "yahooo.com": "yahoo.com",
  "iclod.com": "icloud.com",
  "icloud.con": "icloud.com",
};

/** The address with its domain corrected, or null when nothing looks mistyped. */
export function suggestEmailFix(email: string): string | null {
  const trimmed = email.trim();
  const at = trimmed.lastIndexOf("@");
  if (at < 1) return null;
  const fixed = DOMAIN_FIXES[trimmed.slice(at + 1).toLowerCase()];
  return fixed ? `${trimmed.slice(0, at)}@${fixed}` : null;
}
