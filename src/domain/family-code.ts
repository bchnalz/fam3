/**
 * Family Codes: short, shareable codes like `FAM-7K2Q-9XD`, read aloud over the
 * phone or typed from a WhatsApp message.
 *
 * - Crockford base32 alphabet: no I, L, O or U, so 0/O and 1/I/L never get mixed up.
 * - 6 random characters (about 1 billion combinations) + 1 check character that
 *   catches nearly every single typo or swap of two neighbours before a database lookup.
 * - Input is forgiving: lower case, spaces, missing dashes and O/I/L are accepted.
 */

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const PREFIX = "FAM";

function checkChar(body: string): string {
  // Weighted sum mod 31 (prime), so adjacent swaps change the result.
  let sum = 0;
  for (let i = 0; i < body.length; i++) sum += (i + 1) * ALPHABET.indexOf(body[i] as string);
  return ALPHABET[sum % 31] as string;
}

/** Create a new code. Pass a random source in tests for determinism. */
export function generateFamilyCode(random: (n: number) => Uint8Array = defaultRandom): string {
  const bytes = random(6);
  let body = "";
  for (const b of bytes) body += ALPHABET[b % 32];
  return format(body + checkChar(body));
}

function defaultRandom(n: number): Uint8Array {
  const out = new Uint8Array(n);
  crypto.getRandomValues(out);
  return out;
}

function format(raw7: string): string {
  return `${PREFIX}-${raw7.slice(0, 4)}-${raw7.slice(4)}`;
}

/**
 * Normalise user input into canonical form, or return null if it cannot be a
 * valid code (wrong length or failed check character).
 */
export function normalizeFamilyCode(input: string): string | null {
  let s = input.toUpperCase().replace(/[\s-]/g, "");
  if (s.startsWith(PREFIX)) s = s.slice(PREFIX.length);
  s = s.replace(/O/g, "0").replace(/[IL]/g, "1");
  if (s.length !== 7) return null;
  for (const ch of s) if (!ALPHABET.includes(ch)) return null;
  const body = s.slice(0, 6);
  if (checkChar(body) !== s[6]) return null;
  return format(s);
}
