export type Lang = "zh" | "en";

export type Priority =
  | ""
  | "officiating"
  | "legco"
  | "government"
  | "coorganiser"
  | "other";

export interface Guest {
  id: string;
  name: string;
  title: string;
  company: string;
  priority: Priority;
  note: string;
}

export type StagePosition = "front" | "back";

export interface FloorRow {
  seats: number;
  vip: boolean;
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
  floor: FloorPlan;
  assignments: Assignments;
  step: StepId;
}

export const PRIORITIES = [
  "officiating",
  "legco",
  "government",
  "coorganiser",
  "other",
] as const satisfies readonly Exclude<Priority, "">[];

export const STEPS: StepId[] = ["import", "priority", "floor", "place", "export"];

export const LIMITS = {
  maxRows: 40,
  maxSeats: 40,
  noteLength: 80,
  fieldLength: 300,
  maxImport: 1000,
};

export const STORAGE_KEY = "vip-seating-planner.v1";

export function seatKey(row: number, seat: number): string {
  return `r${row}s${seat}`;
}

export function parseSeatKey(id: string): { row: number; seat: number } | null {
  const match = /^r(\d+)s(\d+)$/.exec(id);
  if (!match) return null;
  return { row: Number(match[1]), seat: Number(match[2]) };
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
}): Guest {
  return {
    id: createId(),
    name: fields.name.trim().slice(0, LIMITS.fieldLength),
    title: (fields.title ?? "").trim().slice(0, LIMITS.fieldLength),
    company: (fields.company ?? "").trim().slice(0, LIMITS.fieldLength),
    priority: "",
    note: "",
  };
}
