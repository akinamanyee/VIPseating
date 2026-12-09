import { blankGuest, LIMITS, type Guest, type SourceHeaders } from "./types";

export type ImportError = "empty" | "no-name-column";

export interface ImportResult {
  guests: Guest[];
  skipped: number;
  truncated: boolean;
  /** Headers that were not name, title, or company. They are not stored on the guest. */
  skippedColumns: string[];
  error?: ImportError;
}

function importFailure(error: ImportError, skipped = 0): ImportResult {
  return { guests: [], skipped, truncated: false, skippedColumns: [], error };
}

const HEADER_FIELDS = {
  name: "name",
  姓名: "name",
  title: "title",
  職銜: "title",
  company: "company",
  機構: "company",
} as const;

type Field = "name" | "title" | "company";

export function normHeader(value: string): string {
  return value
    .replace(/^\uFEFF/, "")
    .replace(/[\u00a0\u3000]/g, " ")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[*＊:：]+$/g, "");
}

export function cellToString(value: unknown): string {
  if (value == null) return "";
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return "";
    return value.toISOString().slice(0, 10);
  }
  return String(value).trim();
}

export function detectDelimiter(line: string): string {
  const tabs = line.split("\t").length;
  const commas = line.split(",").length;
  const fullwidth = line.split("，").length;
  if (tabs > 1 && tabs >= commas) return "\t";
  if (commas > 1) return ",";
  if (fullwidth > 1) return "，";
  return "\t";
}

export function parseDelimitedLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (quoted) {
      if (char === '"') {
        if (line[index + 1] === '"') {
          current += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        current += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === delimiter) {
      cells.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current.trim());
  return cells;
}

/**
 * English headers still map when one or two letters are wrong.
 * Distance is Damerau–Levenshtein, and the ratio cap keeps short words
 * such as "note" or "Nate" from being swallowed by "name".
 * Chinese headers are exact only: 姓名, 職銜, 機構.
 * 公司 is an alias for 機構, and only when the sheet has no 機構 column.
 */
function fuzzyEnglishField(key: string): { field: Field; distance: number; ratio: number } | null {
  if (!/^[a-z]+$/.test(key)) return null;
  let best: { field: Field; distance: number; ratio: number } | null = null;
  let tied = false;
  for (const field of ["name", "title", "company"] as const) {
    const distance = damerauLevenshtein(key, field);
    const ratio = distance / Math.max(key.length, field.length);
    if (distance < 1 || distance > 2 || ratio > 0.4) continue;
    if (!best || distance < best.distance) {
      best = { field, distance, ratio };
      tied = false;
    } else if (distance === best.distance && field !== best.field) {
      tied = true;
    }
  }
  if (!best || tied) return null;
  return best;
}

type HeaderMatch =
  | { kind: "exact"; field: Field }
  | { kind: "fuzzy"; field: Field; distance: number; ratio: number }
  | { kind: "none" };

function matchHeader(value: string): HeaderMatch {
  const key = normHeader(value);
  if (!key) return { kind: "none" };
  const exact = HEADER_FIELDS[key as keyof typeof HEADER_FIELDS];
  if (exact) return { kind: "exact", field: exact };
  const fuzzy = fuzzyEnglishField(key);
  if (!fuzzy) return { kind: "none" };
  return { kind: "fuzzy", field: fuzzy.field, distance: fuzzy.distance, ratio: fuzzy.ratio };
}

function fieldForHeader(value: string): Field | null {
  const match = matchHeader(value);
  return match.kind === "none" ? null : match.field;
}

const COMPANY_ALIAS = "公司";

function isCompanyAlias(value: string): boolean {
  return normHeader(value) === COMPANY_ALIAS;
}

function rowIsHeader(cells: string[]): boolean {
  const classified = cells.map((cell) => {
    const key = normHeader(cell);
    const exact = Boolean(key && (HEADER_FIELDS[key as keyof typeof HEADER_FIELDS] || key === COMPANY_ALIAS));
    return { key, exact, field: fieldForHeader(cell) };
  });
  if (classified.some((item) => item.exact)) return true;
  const fuzzy = classified.filter((item) => item.field && !item.exact);
  if (fuzzy.length >= 2) return true;
  if (fuzzy.length === 1) return fuzzy[0].key.length >= 5;
  return false;
}

type ColumnRole =
  | { kind: "field"; field: Field; header: string }
  | { kind: "extra"; header: string }
  | { kind: "skip" };

/**
 * Column position does not choose the field.
 * An exact header claims name, title, or company before any misspelling.
 * 公司 fills company only when 機構 (or Company) is absent. A second copy is skipped.
 * If several misspellings want the same field, the closer one wins.
 * Every other header is skipped. It is named, and it is not stored on the guest.
 */
function columnRoles(headers: string[]): ColumnRole[] {
  const matches = headers.map((header) => ({ header: header.trim(), match: matchHeader(header) }));
  const roles: ColumnRole[] = matches.map((item) =>
    item.header && normHeader(item.header) ? { kind: "extra", header: item.header } : { kind: "skip" },
  );
  const used = new Set<Field>();

  matches.forEach((item, index) => {
    if (item.match.kind !== "exact" || used.has(item.match.field)) return;
    used.add(item.match.field);
    roles[index] = { kind: "field", field: item.match.field, header: item.header };
  });

  if (!used.has("company")) {
    const alias = matches.findIndex((item) => isCompanyAlias(item.header));
    if (alias >= 0) {
      used.add("company");
      roles[alias] = { kind: "field", field: "company", header: matches[alias].header };
    }
  }

  const fuzzyByField = new Map<Field, { index: number; distance: number; ratio: number; header: string }[]>();
  matches.forEach((item, index) => {
    if (item.match.kind !== "fuzzy" || used.has(item.match.field)) return;
    const group = fuzzyByField.get(item.match.field) ?? [];
    group.push({
      index,
      distance: item.match.distance,
      ratio: item.match.ratio,
      header: item.header,
    });
    fuzzyByField.set(item.match.field, group);
  });

  for (const field of ["name", "title", "company"] as const) {
    const group = fuzzyByField.get(field);
    if (!group || group.length === 0) continue;
    group.sort((a, b) => a.distance - b.distance || a.ratio - b.ratio || a.index - b.index);
    const best = group[0];
    used.add(field);
    roles[best.index] = { kind: "field", field, header: best.header };
  }

  return roles;
}

function damerauLevenshtein(a: string, b: string): number {
  const aLen = a.length;
  const bLen = b.length;
  const dp: number[][] = Array.from({ length: aLen + 1 }, () => Array(bLen + 1).fill(0));
  for (let i = 0; i <= aLen; i += 1) dp[i][0] = i;
  for (let j = 0; j <= bLen; j += 1) dp[0][j] = j;
  for (let i = 1; i <= aLen; i += 1) {
    for (let j = 1; j <= bLen; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
      }
    }
  }
  return dp[aLen][bLen];
}

export function guestsFromMatrix(matrix: unknown[][]): ImportResult {
  const rows = matrix
    .map((row) => (Array.isArray(row) ? row.map(cellToString) : []))
    .filter((row) => row.some((cell) => cell !== ""));

  if (rows.length === 0) return importFailure("empty");

  let headerIndex = -1;
  for (let index = 0; index < Math.min(rows.length, 8); index += 1) {
    if (rowIsHeader(rows[index])) {
      headerIndex = index;
      break;
    }
  }
  const hasHeader = headerIndex >= 0;
  let nameIndex = 0;
  let titleIndex = 1;
  let companyIndex = 2;
  let sourceHeaders: SourceHeaders | null = null;
  let skippedColumns: string[] = [];
  let dataRows = rows;

  if (hasHeader) {
    const headerRow = rows[headerIndex];
    const roles = columnRoles(headerRow);
    nameIndex = roles.findIndex((role) => role.kind === "field" && role.field === "name");
    titleIndex = roles.findIndex((role) => role.kind === "field" && role.field === "title");
    companyIndex = roles.findIndex((role) => role.kind === "field" && role.field === "company");
    skippedColumns = roles.flatMap((role) => (role.kind === "extra" ? [role.header] : []));
    if (nameIndex === -1) return importFailure("no-name-column");
    const headerOf = (index: number) => (index >= 0 && roles[index]?.kind === "field" ? roles[index].header : "");
    sourceHeaders = {
      name: headerOf(nameIndex),
      title: headerOf(titleIndex),
      company: headerOf(companyIndex),
    };
    dataRows = rows.slice(headerIndex + 1);
  }

  const guests: Guest[] = [];
  let skipped = 0;
  let truncated = false;

  for (const row of dataRows) {
    const name = row[nameIndex] ?? "";
    if (!name) {
      skipped += 1;
      continue;
    }
    if (guests.length >= LIMITS.maxImport) {
      truncated = true;
      break;
    }
    guests.push(
      blankGuest({
        name,
        title: titleIndex >= 0 ? row[titleIndex] ?? "" : "",
        company: companyIndex >= 0 ? row[companyIndex] ?? "" : "",
        sourceHeaders,
      }),
    );
  }

  if (guests.length === 0) return importFailure("empty", skipped);
  return { guests, skipped, truncated, skippedColumns };
}

export function guestsFromPaste(text: string): ImportResult {
  const trimmed = text.replace(/^\uFEFF/, "").trim();
  if (!trimmed) return importFailure("empty");
  const lines = trimmed.split(/\r?\n/).filter((line) => line.trim() !== "");
  const delimiter = detectDelimiter(lines[0] ?? "");
  const matrix = lines.map((line) => parseDelimitedLine(line, delimiter));
  return guestsFromMatrix(matrix);
}

export async function guestsFromXlsx(file: File): Promise<ImportResult> {
  const { default: readXlsxFile } = await import("read-excel-file");
  const matrix = await readXlsxFile(file);
  return guestsFromMatrix(matrix);
}
