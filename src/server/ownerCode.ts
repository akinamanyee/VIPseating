import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { normalizeShareCode } from "../shareCode";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const OWNER_CODE_LENGTH = 12;

export function makeOwnerCode(): string {
  const bytes = randomBytes(OWNER_CODE_LENGTH);
  return [...bytes].map((byte) => ALPHABET[byte % ALPHABET.length]).join("");
}

export function normalizeOwnerCode(raw: string): string {
  return normalizeShareCode(raw);
}

export function hashOwnerCode(code: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(normalizeOwnerCode(code), salt, 32);
  return `${salt.toString("base64")}.${hash.toString("base64")}`;
}

export function ownerCodeMatches(raw: unknown, stored: string | null): boolean {
  if (typeof raw !== "string" || !stored) return false;
  const code = normalizeOwnerCode(raw);
  if (code.length !== OWNER_CODE_LENGTH) return false;
  const [saltB64, hashB64] = stored.split(".");
  if (!saltB64 || !hashB64) return false;
  let salt: Buffer;
  let expected: Buffer;
  try {
    salt = Buffer.from(saltB64, "base64");
    expected = Buffer.from(hashB64, "base64");
  } catch {
    return false;
  }
  const actual = scryptSync(code, salt, 32);
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}
