import {
  LIMITS,
  PRIORITIES,
  STORAGE_KEY,
  parseSeatKey,
  seatKey,
  type Assignments,
  type FloorPlan,
  type FloorRow,
  type Guest,
  type PlannerState,
  type Priority,
  type StagePosition,
  type StepId,
} from "./types";

export type GuestPatch = Partial<Pick<Guest, "name" | "title" | "company" | "priority" | "note">>;

export function patchGuest(guest: Guest, patch: GuestPatch): Guest {
  const next: Guest = { ...guest };
  if (patch.name !== undefined) {
    const name = patch.name.trim().slice(0, LIMITS.fieldLength);
    if (!name) return guest;
    next.name = name;
  }
  if (patch.title !== undefined) next.title = patch.title.trim().slice(0, LIMITS.fieldLength);
  if (patch.company !== undefined) next.company = patch.company.trim().slice(0, LIMITS.fieldLength);
  if (patch.note !== undefined) next.note = patch.note.slice(0, LIMITS.noteLength);
  if (patch.priority !== undefined) next.priority = patch.priority;
  return next;
}

export interface VipSwatch {
  id: string;
  bg: string;
  border: string;
  chip: string;
}

export const VIP_SWATCHES: VipSwatch[] = [
  { id: "cinnabar", bg: "#f8e6e1", border: "#9c3418", chip: "#9c3418" },
  { id: "teal", bg: "#e3f3f1", border: "#0f6b68", chip: "#0f6b68" },
  { id: "bronze", bg: "#f8efd4", border: "#8a5a00", chip: "#8a5a00" },
  { id: "navy", bg: "#e4ecf8", border: "#2a4a86", chip: "#2a4a86" },
  { id: "pine", bg: "#e5f2e3", border: "#2f6b32", chip: "#2f6b32" },
  { id: "plum", bg: "#f3e6f3", border: "#6d3a78", chip: "#6d3a78" },
];

const NEUTRAL_SEAT = {
  bg: "#fffdf9",
  border: "#e4dccf",
};

export function neutralSeat(): { bg: string; border: string } {
  return NEUTRAL_SEAT;
}

export function defaultFloor(): FloorPlan {
  return {
    stage: "front",
    rows: Array.from({ length: 6 }, () => ({ seats: 10, vip: false })),
  };
}

export function initialState(): PlannerState {
  return {
    lang: "zh",
    guests: [],
    floor: defaultFloor(),
    assignments: {},
    step: "import",
  };
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function allSeatKeys(floor: FloorPlan): string[] {
  const keys: string[] = [];
  floor.rows.forEach((row, index) => {
    for (let seat = 1; seat <= row.seats; seat += 1) {
      keys.push(seatKey(index + 1, seat));
    }
  });
  return keys;
}

export function swatchForRow(rows: FloorRow[], rowIndex: number): VipSwatch | null {
  if (!rows[rowIndex]?.vip) return null;
  let ordinal = 0;
  for (let index = 0; index <= rowIndex; index += 1) {
    if (rows[index]?.vip) ordinal += 1;
  }
  return VIP_SWATCHES[(ordinal - 1) % VIP_SWATCHES.length] ?? null;
}

export function displayRowIndexes(floor: FloorPlan): number[] {
  const indexes = floor.rows.map((_, index) => index);
  if (floor.stage === "back") return [...indexes].reverse();
  return indexes;
}

export function pruneAssignments(
  floor: FloorPlan,
  guests: Guest[],
  assignments: Assignments,
): Assignments {
  const validSeats = new Set(allSeatKeys(floor));
  const guestIds = new Set(guests.map((guest) => guest.id));
  const next: Assignments = {};
  const used = new Set<string>();
  for (const [seat, guestId] of Object.entries(assignments)) {
    if (!validSeats.has(seat) || !guestIds.has(guestId) || used.has(guestId)) continue;
    used.add(guestId);
    next[seat] = guestId;
  }
  return next;
}

export function withPlan(state: PlannerState, patch: Partial<PlannerState>): PlannerState {
  const next: PlannerState = {
    lang: patch.lang ?? state.lang,
    guests: patch.guests ?? state.guests,
    floor: patch.floor ?? state.floor,
    assignments: patch.assignments ?? state.assignments,
    step: patch.step ?? state.step,
  };
  next.assignments = pruneAssignments(next.floor, next.guests, next.assignments);
  return next;
}

export type PlaceResult =
  | { ok: true; assignments: Assignments }
  | { ok: false; reason: "occupied" | "missing" };

export function placeGuest(
  state: PlannerState,
  guestId: string,
  targetSeat: string,
): PlaceResult {
  if (!state.guests.some((guest) => guest.id === guestId)) {
    return { ok: false, reason: "missing" };
  }
  if (!allSeatKeys(state.floor).includes(targetSeat)) {
    return { ok: false, reason: "missing" };
  }
  const occupant = state.assignments[targetSeat];
  if (occupant && occupant !== guestId) return { ok: false, reason: "occupied" };

  const assignments: Assignments = { ...state.assignments };
  for (const [seat, id] of Object.entries(assignments)) {
    if (id === guestId) delete assignments[seat];
  }
  assignments[targetSeat] = guestId;
  return { ok: true, assignments };
}

export function unseatGuest(assignments: Assignments, guestId: string): Assignments {
  const next: Assignments = { ...assignments };
  for (const [seat, id] of Object.entries(next)) {
    if (id === guestId) delete next[seat];
  }
  return next;
}

export function seatOfGuest(assignments: Assignments, guestId: string): string | null {
  for (const [seat, id] of Object.entries(assignments)) {
    if (id === guestId) return seat;
  }
  return null;
}

export function setRowCount(floor: FloorPlan, count: number): FloorPlan {
  const nextCount = clamp(count, 1, LIMITS.maxRows);
  const rows = floor.rows.slice(0, nextCount).map((row) => ({ ...row }));
  const seed = rows[rows.length - 1]?.seats ?? 10;
  while (rows.length < nextCount) rows.push({ seats: seed, vip: false });
  return { ...floor, rows };
}

export function setRowSeats(floor: FloorPlan, rowIndex: number, seats: number): FloorPlan {
  if (!floor.rows[rowIndex]) return floor;
  const rows = floor.rows.map((row, index) =>
    index === rowIndex ? { ...row, seats: clamp(seats, 1, LIMITS.maxSeats) } : row,
  );
  return { ...floor, rows };
}

export function setAllSeats(floor: FloorPlan, seats: number): FloorPlan {
  const count = clamp(seats, 1, LIMITS.maxSeats);
  return { ...floor, rows: floor.rows.map((row) => ({ ...row, seats: count })) };
}

export function setRowVip(floor: FloorPlan, rowIndex: number, vip: boolean): FloorPlan {
  if (!floor.rows[rowIndex]) return floor;
  const rows = floor.rows.map((row, index) => (index === rowIndex ? { ...row, vip } : row));
  return { ...floor, rows };
}

export function setStage(floor: FloorPlan, stage: StagePosition): FloorPlan {
  return { ...floor, stage };
}

export type PriorityFilter = "all" | "unset" | Exclude<Priority, "">;

export function filterGuests(
  guests: Guest[],
  filter: PriorityFilter,
  sortByPriority: boolean,
): Guest[] {
  const filtered =
    filter === "all"
      ? guests
      : guests.filter((guest) =>
          filter === "unset" ? guest.priority === "" : guest.priority === filter,
        );
  if (!sortByPriority) return filtered;
  const rank = (priority: Priority) => {
    if (!priority) return PRIORITIES.length;
    const index = PRIORITIES.indexOf(priority);
    return index === -1 ? PRIORITIES.length : index;
  };
  return filtered
    .map((guest, index) => ({ guest, index }))
    .sort((a, b) => rank(a.guest.priority) - rank(b.guest.priority) || a.index - b.index)
    .map((item) => item.guest);
}

export function nameMatches(name: string, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return false;
  return name.toLowerCase().includes(needle);
}

export interface LegendEntry {
  guest: Guest;
  seatId: string | null;
  row: number | null;
  seat: number | null;
}

export function legendEntries(guests: Guest[], assignments: Assignments): LegendEntry[] {
  const seated: LegendEntry[] = [];
  const waiting: LegendEntry[] = [];
  for (const guest of guests) {
    const seatId = seatOfGuest(assignments, guest.id);
    const parsed = seatId ? parseSeatKey(seatId) : null;
    const entry: LegendEntry = {
      guest,
      seatId,
      row: parsed?.row ?? null,
      seat: parsed?.seat ?? null,
    };
    if (parsed) seated.push(entry);
    else waiting.push(entry);
  }
  seated.sort((a, b) => a.row! - b.row! || a.seat! - b.seat!);
  return [...seated, ...waiting];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const PRIORITY_SET = new Set<string>(["", ...PRIORITIES]);
const STEP_SET = new Set<string>(["import", "priority", "floor", "place", "export"]);

function sanitizeGuest(value: unknown, seen: Set<string>): Guest | null {
  if (!isRecord(value)) return null;
  const name = typeof value.name === "string" ? value.name.trim().slice(0, LIMITS.fieldLength) : "";
  if (!name) return null;
  const id = typeof value.id === "string" && value.id.trim() ? value.id : "";
  if (!id || seen.has(id)) return null;
  seen.add(id);
  const priority = typeof value.priority === "string" && PRIORITY_SET.has(value.priority)
    ? (value.priority as Priority)
    : "";
  return {
    id,
    name,
    title: typeof value.title === "string" ? value.title.trim().slice(0, LIMITS.fieldLength) : "",
    company: typeof value.company === "string" ? value.company.trim().slice(0, LIMITS.fieldLength) : "",
    priority,
    note: typeof value.note === "string" ? value.note.trim().slice(0, LIMITS.noteLength) : "",
  };
}

function sanitizeFloor(value: unknown): FloorPlan {
  const fallback = defaultFloor();
  if (!isRecord(value)) return fallback;
  const stage: StagePosition = value.stage === "back" ? "back" : "front";
  if (!Array.isArray(value.rows) || value.rows.length === 0) return { ...fallback, stage };
  const rows: FloorRow[] = [];
  for (const row of value.rows.slice(0, LIMITS.maxRows)) {
    if (!isRecord(row)) continue;
    const seats = clamp(typeof row.seats === "number" ? row.seats : Number(row.seats), 1, LIMITS.maxSeats);
    rows.push({ seats, vip: row.vip === true });
  }
  if (rows.length === 0) return { ...fallback, stage };
  return { stage, rows };
}

export function sanitizeState(value: unknown): PlannerState {
  const base = initialState();
  if (!isRecord(value)) return base;
  const lang = value.lang === "en" ? "en" : "zh";
  const step: StepId = typeof value.step === "string" && STEP_SET.has(value.step)
    ? (value.step as StepId)
    : "import";
  const seen = new Set<string>();
  const guests = Array.isArray(value.guests)
    ? value.guests.map((item) => sanitizeGuest(item, seen)).filter((guest): guest is Guest => guest !== null)
    : [];
  const floor = sanitizeFloor(value.floor);
  const assignments: Assignments = {};
  if (isRecord(value.assignments)) {
    for (const [seat, guestId] of Object.entries(value.assignments)) {
      if (typeof guestId === "string") assignments[seat] = guestId;
    }
  }
  return withPlan({ lang, step, guests, floor, assignments }, {});
}

export function loadState(): PlannerState {
  try {
    if (typeof localStorage === "undefined") return initialState();
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return initialState();
    return sanitizeState(JSON.parse(raw) as unknown);
  } catch {
    return initialState();
  }
}

export function saveState(state: PlannerState): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // A full browser store should not block seating. The plan stays on screen for this visit.
  }
}
