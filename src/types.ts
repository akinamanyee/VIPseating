export type Lang = "zh" | "en";

export type Priority =
  | ""
  | "officiating"
  | "cnl"
  | "legco"
  | "government"
  | "coorganiser"
  | "lab"
  | "strategic"
  | "speaker"
  | "coreunion"
  | "coreassociation"
  | "other";

export interface ExtraField {
  header: string;
  value: string;
}

/** Original header cells from an imported sheet. Empty string means that column was absent. */
export interface SourceHeaders {
  name: string;
  title: string;
  company: string;
}

export interface Guest {
  id: string;
  name: string;
  title: string;
  company: string;
  priority: Priority;
  sourceHeaders: SourceHeaders | null;
  extras: ExtraField[];
}

export type StagePosition = "front" | "back";

export type RowTier = "ordinary" | "vip" | "vvip";

export interface FloorRow {
  /** Seat count for each aisle-separated column, left to right. */
  seats: number[];
  tier: RowTier;
}

export interface FloorPlan {
  rows: FloorRow[];
  stage: StagePosition;
}

/** Seat id to guest id. One guest per seat. */
export type Assignments = Record<string, string>;

export type StepId = "import" | "priority" | "floor" | "place" | "export";

export interface PlannerState {
  lang: Lang;
  guests: Guest[];
  /** Guests removed from the seating list. They are unseated and left off the printed plan. */
  trash: Guest[];
  floor: FloorPlan;
  assignments: Assignments;
  step: StepId;
}

export const PRIORITIES = [
  "officiating",
  "cnl",
  "legco",
  "government",
  "coorganiser",
  "lab",
  "strategic",
  "speaker",
  "coreunion",
  "coreassociation",
  "other",
] as const satisfies readonly Exclude<Priority, "">[];

export const STEPS: StepId[] = ["import", "priority", "floor", "place", "export"];

export const LIMITS = {
  maxRows: 40,
  maxColumns: 8,
  maxSeats: 40,
  fieldLength: 300,
  maxExtras: 24,
  maxImport: 1000,
};

export const STORAGE_KEY = "vip-seating-planner.v1";

export function seatKey(row: number, column: number, seat: number): string {
  return `r${row}c${column}s${seat}`;
}

export function parseSeatKey(id: string): { row: number; column: number; seat: number } | null {
  const match = /^r(\d+)c(\d+)s(\d+)$/.exec(id);
  if (!match) return null;
  return { row: Number(match[1]), column: Number(match[2]), seat: Number(match[3]) };
}

export function createId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function blankGuest(fields: {
  name: string;
  title?: string;
  company?: string;
  sourceHeaders?: SourceHeaders | null;
  extras?: ExtraField[];
}): Guest {
  return {
    id: createId(),
    name: fields.name.trim().slice(0, LIMITS.fieldLength),
    title: (fields.title ?? "").trim().slice(0, LIMITS.fieldLength),
    company: (fields.company ?? "").trim().slice(0, LIMITS.fieldLength),
    priority: "",
    sourceHeaders: fields.sourceHeaders
      ? {
          name: fields.sourceHeaders.name.trim().slice(0, LIMITS.fieldLength),
          title: fields.sourceHeaders.title.trim().slice(0, LIMITS.fieldLength),
          company: fields.sourceHeaders.company.trim().slice(0, LIMITS.fieldLength),
        }
      : null,
    extras: (fields.extras ?? []).slice(0, LIMITS.maxExtras).map((extra) => ({
      header: extra.header.trim().slice(0, LIMITS.fieldLength),
      value: extra.value.trim().slice(0, LIMITS.fieldLength),
    })),
  };
}
