import type { VisiblePerson } from "@/domain/privacy";

/** "Alm." / "Almh." is the customary prefix for the deceased in Indonesia. */
export function honorificForDeceased(p: VisiblePerson): string {
  if (!p.isDeceased) return "";
  return p.sex === "P" ? "Almh. " : "Alm. ";
}

export function fullName(p: VisiblePerson): string {
  return [p.title, p.givenName, p.surname].filter(Boolean).join(" ");
}

export function displayName(p: VisiblePerson): string {
  return honorificForDeceased(p) + [p.givenName, p.surname].filter(Boolean).join(" ");
}

export function firstName(p: VisiblePerson): string {
  return p.givenName.split(" ")[0] ?? p.givenName;
}

export function initials(p: VisiblePerson): string {
  return [p.givenName, p.surname]
    .filter(Boolean)
    .join(" ")
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

const QUAL: Record<string, string> = { about: "sekitar ", before: "sebelum ", after: "setelah " };

export function birthLabel(p: VisiblePerson): string {
  if (p.birthYear == null) return "Tahun lahir belum diisi";
  return `${QUAL[p.birthQualifier ?? ""] ?? ""}${p.birthYear}`;
}

export function lifeSpan(p: VisiblePerson): string {
  if (p.isDeceased) return `${p.birthYear ?? "?"} – ${p.deathYear ?? "?"}`;
  if (p.birthYear != null) return `Lahir ${birthLabel(p)}`;
  // Another family's living relative: the year is hidden, not missing.
  return p.redacted ? "Masih hidup" : "Tahun lahir belum diisi";
}

export function capitalize(s: string): string {
  return s ? s[0]?.toUpperCase() + s.slice(1) : s;
}
