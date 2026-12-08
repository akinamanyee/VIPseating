const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const SHARE_CODE_LENGTH = 26;

export function normalizeShareCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z2-9]/g, "");
}

export function isShareCode(raw: string): boolean {
  const code = normalizeShareCode(raw);
  return code.length === SHARE_CODE_LENGTH && [...code].every((char) => ALPHABET.includes(char));
}

export function makeShareCode(): string {
  const bytes = new Uint8Array(SHARE_CODE_LENGTH);
  crypto.getRandomValues(bytes);
  return [...bytes].map((byte) => ALPHABET[byte % ALPHABET.length]).join("");
}
