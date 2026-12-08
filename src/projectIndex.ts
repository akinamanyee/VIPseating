import { isShareCode, normalizeShareCode } from "./shareCode";

const INDEX_KEY = "vip-seating-projects.v1";
const OFFER_KEY = "vip-seating-local-dismissed";
const LANG_KEY = "vip-seating-lang";
const NAME_KEY = "vip-seating-editor-name";
const OWNER_KEY = "vip-seating-owner-codes.v1";

function tokenKey(code: string): string {
  return `vip-seating-lock.${code}`;
}

export function readProjectCodes(): string[] {
  try {
    const raw = localStorage.getItem(INDEX_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === "string")
      .map(normalizeShareCode)
      .filter(isShareCode);
  } catch {
    return [];
  }
}

export function rememberProject(code: string): void {
  const next = normalizeShareCode(code);
  if (!isShareCode(next)) return;
  const codes = [next, ...readProjectCodes().filter((item) => item !== next)].slice(0, 50);
  localStorage.setItem(INDEX_KEY, JSON.stringify(codes));
}

function readOwnerMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(OWNER_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : {};
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as Record<string, string>;
  } catch {
    return {};
  }
}

export function rememberOwnerCode(code: string, ownerCode: string): void {
  const next = normalizeShareCode(code);
  if (!isShareCode(next) || !ownerCode) return;
  const map = readOwnerMap();
  map[next] = ownerCode;
  localStorage.setItem(OWNER_KEY, JSON.stringify(map));
}

export function readOwnerCode(code: string): string {
  return readOwnerMap()[normalizeShareCode(code)] ?? "";
}

export function moveOwnerCode(from: string, to: string): void {
  const map = readOwnerMap();
  const owner = map[normalizeShareCode(from)];
  delete map[normalizeShareCode(from)];
  if (owner) map[normalizeShareCode(to)] = owner;
  localStorage.setItem(OWNER_KEY, JSON.stringify(map));
}

export function forgetProject(code: string): void {
  const next = normalizeShareCode(code);
  localStorage.setItem(INDEX_KEY, JSON.stringify(readProjectCodes().filter((item) => item !== next)));
  sessionStorage.removeItem(tokenKey(next));
  const map = readOwnerMap();
  delete map[next];
  localStorage.setItem(OWNER_KEY, JSON.stringify(map));
}

export function readLockToken(code: string): string {
  try {
    return sessionStorage.getItem(tokenKey(normalizeShareCode(code))) ?? "";
  } catch {
    return "";
  }
}

export function writeLockToken(code: string, token: string): void {
  const next = normalizeShareCode(code);
  if (!token) sessionStorage.removeItem(tokenKey(next));
  else sessionStorage.setItem(tokenKey(next), token);
}

export function moveLockToken(from: string, to: string, token: string): void {
  sessionStorage.removeItem(tokenKey(normalizeShareCode(from)));
  writeLockToken(to, token);
}

export function readEditorName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

export function writeEditorName(name: string): void {
  localStorage.setItem(NAME_KEY, name.slice(0, 40));
}

export function readLang(): "zh" | "en" {
  try {
    return localStorage.getItem(LANG_KEY) === "en" ? "en" : "zh";
  } catch {
    return "zh";
  }
}

export function writeLang(lang: "zh" | "en"): void {
  localStorage.setItem(LANG_KEY, lang);
}

export function localOfferDismissed(): boolean {
  try {
    return localStorage.getItem(OFFER_KEY) === "1";
  } catch {
    return false;
  }
}

export function dismissLocalOffer(): void {
  localStorage.setItem(OFFER_KEY, "1");
}
