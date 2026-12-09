/**
 * Normalizes an item name or search query consistently for exact matching.
 * Handles Unicode diacritics, casing, and whitespace while keeping distinct
 * spellings (e.g. "GTA V" vs "GTA 5") separate.
 */
export function normalizeName(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’`]/g, "'")
    .replace(/[-–—]+/g, " ")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 180);
}

export function escapeLikePattern(input: string): string {
  return input.replace(/[\\%_]/g, "\\$&");
}
