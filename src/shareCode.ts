const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function normalizeShareCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z2-9]/g, "");
}

export function isShareCode(raw: string): boolean {
  const code = normalizeShareCode(raw);
  return code.length === 6 && [...code].every((char) => ALPHABET.includes(char));
}

export function makeShareCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return [...bytes].map((byte) => ALPHABET[byte % ALPHABET.length]).join("");
}
