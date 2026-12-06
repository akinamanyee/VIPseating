import { blankGuest, LIMITS, type Guest } from "./types";

export type ImportError = "empty" | "no-name-column";

export interface ImportResult {
  guests: Guest[];
  skipped: number;
  truncated: boolean;
  error?: ImportError;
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

function fieldForHeader(value: string): Field | null {
  const key = normHeader(value) as keyof typeof HEADER_FIELDS;
  return HEADER_FIELDS[key] ?? null;
}

export function guestsFromMatrix(matrix: unknown[][]): ImportResult {
  const rows = matrix
    .map((row) => (Array.isArray(row) ? row.map(cellToString) : []))
    .filter((row) => row.some((cell) => cell !== ""));

  if (rows.length === 0) return { guests: [], skipped: 0, truncated: false, error: "empty" };

  const headerFields = rows[0].map(fieldForHeader);
  const hasHeader = headerFields.some((field) => field !== null);
  let nameIndex = 0;
  let titleIndex = 1;
  let companyIndex = 2;
  let dataRows = rows;

  if (hasHeader) {
    nameIndex = headerFields.findIndex((field) => field === "name");
    titleIndex = headerFields.findIndex((field) => field === "title");
    companyIndex = headerFields.findIndex((field) => field === "company");
    if (nameIndex === -1) {
      return { guests: [], skipped: 0, truncated: false, error: "no-name-column" };
    }
    dataRows = rows.slice(1);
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
      }),
    );
  }

  if (guests.length === 0) {
    return { guests: [], skipped, truncated, error: "empty" };
  }
  return { guests, skipped, truncated };
}

export function guestsFromPaste(text: string): ImportResult {
  const trimmed = text.replace(/^\uFEFF/, "").trim();
  if (!trimmed) return { guests: [], skipped: 0, truncated: false, error: "empty" };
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
