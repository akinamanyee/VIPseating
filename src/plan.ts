import {
  LIMITS,
  PRIORITIES,
  STORAGE_KEY,
  parseSeatKey,
  seatKey,
  type Assignments,
  type ExtraField,
  type FloorPlan,
  type FloorRow,
  type Guest,
  type PlannerState,
  type Priority,
  type RowTier,
  type StagePosition,
  type StepId,
} from "./types";

export type GuestPatch = Partial<Pick<Guest, "name" | "title" | "company" | "priority" | "extras">>;

export function patchGuest(guest: Guest, patch: GuestPatch): Guest {
  const next: Guest = { ...guest };
  if (patch.name !== undefined) {
    const name = patch.name.trim().slice(0, LIMITS.fieldLength);
    if (!name) return guest;
    next.name = name;
  }
  if (patch.title !== undefined) next.title = patch.title.trim().slice(0, LIMITS.fieldLength);
  if (patch.company !== undefined) next.company = patch.company.trim().slice(0, LIMITS.fieldLength);
  if (patch.extras !== undefined) {
    next.extras = patch.extras.slice(0, LIMITS.maxExtras).flatMap((extra) => {
      const header = extra.header.trim().slice(0, LIMITS.fieldLength);
      if (!header) return [];
      return [{ header, value: extra.value.trim().slice(0, LIMITS.fieldLength) }];
    });
  }
  if (patch.priority !== undefined) next.priority = patch.priority;
  return next;
}

export function guestFieldLabel(guest: Guest, field: "name" | "title" | "company", fallback: string): string {
  const header = guest.sourceHeaders?.[field]?.trim();
  return header ? header : fallback;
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

/** One colour for every VVIP row, a second colour for every VIP row. */
export const VVIP_SWATCH = VIP_SWATCHES[0];
export const VIP_SWATCH = VIP_SWATCHES[3];

export const DEFAULT_COLUMNS = 3;
export const DEFAULT_ROWS = 6;
export const DEFAULT_SEATS = 4;

export function neutralSeat(): { bg: string; border: string } {
  return NEUTRAL_SEAT;
}

export function defaultFloor(): FloorPlan {
  return {
    stage: "front",
    rows: Array.from({ length: DEFAULT_ROWS }, () => ({
      tier: "ordinary" as const,
      seats: Array.from({ length: DEFAULT_COLUMNS }, () => DEFAULT_SEATS),
    })),
  };
}

export function columnCount(floor: FloorPlan): number {
  return Math.max(1, ...floor.rows.map((row) => row.seats.length));
}

/** Middle seat, or both middle seats when the count is even. */
export function centerSeats(count: number): number[] {
  if (!Number.isInteger(count) || count < 1) return [];
  if (count % 2 === 1) return [(count + 1) / 2];
  return [count / 2, count / 2 + 1];
}

export function isCenterSeat(rowIndex: number, seatCount: number, seatNumber: number): boolean {
  return rowIndex === 0 && centerSeats(seatCount).includes(seatNumber);
}

export function initialState(): PlannerState {
  return {
    lang: "zh",
    guests: [],
    trash: [],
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
  floor.rows.forEach((row, rowIndex) => {
    row.seats.forEach((count, columnIndex) => {
      for (let seat = 1; seat <= count; seat += 1) {
        keys.push(seatKey(rowIndex + 1, columnIndex + 1, seat));
      }
    });
  });
  return keys;
}

export function swatchForRow(rows: FloorRow[], rowIndex: number): VipSwatch | null {
  const tier = rows[rowIndex]?.tier;
  if (tier === "vvip") return VVIP_SWATCH;
  if (tier === "vip") return VIP_SWATCH;
  return null;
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
    trash: patch.trash ?? state.trash,
    floor: patch.floor ?? state.floor,
    assignments: patch.assignments ?? state.assignments,
    step: patch.step ?? state.step,
  };
  next.assignments = pruneAssignments(next.floor, next.guests, next.assignments);
  return next;
}

/** Take a guest off the seating list and off any seat. */
export function trashGuest(state: PlannerState, guestId: string): PlannerState {
  const guest = state.guests.find((item) => item.id === guestId);
  if (!guest) return state;
  return withPlan(state, {
    guests: state.guests.filter((item) => item.id !== guestId),
    trash: [...state.trash.filter((item) => item.id !== guestId), guest],
  });
}

/** Put a trashed guest back on the list, with no seat. */
export function restoreGuest(state: PlannerState, guestId: string): PlannerState {
  const guest = state.trash.find((item) => item.id === guestId);
  if (!guest) return state;
  return withPlan(state, {
    guests: [...state.guests.filter((item) => item.id !== guestId), guest],
    trash: state.trash.filter((item) => item.id !== guestId),
    assignments: unseatGuest(state.assignments, guestId),
  });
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

export function setColumnCount(floor: FloorPlan, count: number): FloorPlan {
  const nextCount = clamp(count, 1, LIMITS.maxColumns);
  return {
    ...floor,
    rows: floor.rows.map((row) => {
      const seats = row.seats.slice(0, nextCount);
      const seed = seats[seats.length - 1] ?? DEFAULT_SEATS;
      while (seats.length < nextCount) seats.push(seed);
      return { ...row, seats };
    }),
  };
}

export function setRowCount(floor: FloorPlan, count: number): FloorPlan {
  const nextCount = clamp(count, 1, LIMITS.maxRows);
  const rows = floor.rows.slice(0, nextCount).map((row) => ({ ...row, seats: [...row.seats] }));
  const seed = rows[rows.length - 1]?.seats ?? Array.from({ length: DEFAULT_COLUMNS }, () => DEFAULT_SEATS);
  while (rows.length < nextCount) rows.push({ tier: "ordinary", seats: [...seed] });
  return { ...floor, rows };
}

export function setRowColumnSeats(
  floor: FloorPlan,
  rowIndex: number,
  columnIndex: number,
  seats: number,
): FloorPlan {
  const row = floor.rows[rowIndex];
  if (!row || columnIndex < 0 || columnIndex >= row.seats.length) return floor;
  const count = clamp(seats, 1, LIMITS.maxSeats);
  const rows = floor.rows.map((item, index) => {
    if (index !== rowIndex) return item;
    return { ...item, seats: item.seats.map((value, seatIndex) => (seatIndex === columnIndex ? count : value)) };
  });
  return { ...floor, rows };
}

export function setAllSeats(floor: FloorPlan, seats: number): FloorPlan {
  const count = clamp(seats, 1, LIMITS.maxSeats);
  return { ...floor, rows: floor.rows.map((row) => ({ ...row, seats: row.seats.map(() => count) })) };
}

export function setRowTier(floor: FloorPlan, rowIndex: number, tier: RowTier): FloorPlan {
  if (!floor.rows[rowIndex]) return floor;
  if (tier !== "ordinary" && tier !== "vip" && tier !== "vvip") return floor;
  const rows = floor.rows.map((row, index) => (index === rowIndex ? { ...row, tier } : row));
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

/** Place list only: unseated guests keep their order, then seated guests keep theirs. */
export function placeListOrder(guests: Guest[], assignments: Assignments): Guest[] {
  const unseated: Guest[] = [];
  const seated: Guest[] = [];
  for (const guest of guests) {
    if (seatOfGuest(assignments, guest.id)) seated.push(guest);
    else unseated.push(guest);
  }
  return unseated.concat(seated);
}

/** Guests on the list with no seat. Ignores priority filters and the trash. */
export function unseatedGuestCount(guests: Guest[], assignments: Assignments): number {
  let count = 0;
  for (const guest of guests) {
    if (!seatOfGuest(assignments, guest.id)) count += 1;
  }
  return count;
}

export function nameMatches(name: string, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return false;
  return name.toLowerCase().includes(needle);
}

/** Name or company contains the text. One guest matches at most once. Title and extras do not count. */
export function guestMatches(guest: Pick<Guest, "name" | "company">, query: string): boolean {
  return nameMatches(guest.name, query) || nameMatches(guest.company, query);
}

export interface LegendEntry {
  guest: Guest;
  seatId: string | null;
  row: number | null;
  column: number | null;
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
      column: parsed?.column ?? null,
      seat: parsed?.seat ?? null,
    };
    if (parsed) seated.push(entry);
    else waiting.push(entry);
  }
  seated.sort((a, b) => a.row! - b.row! || a.column! - b.column! || a.seat! - b.seat!);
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
    sourceHeaders: sanitizeSourceHeaders(value.sourceHeaders),
    extras: sanitizeExtras(value.extras),
  };
}

function sanitizeSourceHeaders(value: unknown): Guest["sourceHeaders"] {
  if (!isRecord(value)) return null;
  const read = (key: string) =>
    typeof value[key] === "string" ? value[key].trim().slice(0, LIMITS.fieldLength) : "";
  const headers = { name: read("name"), title: read("title"), company: read("company") };
  if (!headers.name && !headers.title && !headers.company) return null;
  return headers;
}

function sanitizeExtras(value: unknown): ExtraField[] {
  if (!Array.isArray(value)) return [];
  const extras: ExtraField[] = [];
  for (const item of value.slice(0, LIMITS.maxExtras)) {
    if (!isRecord(item)) continue;
    const header = typeof item.header === "string" ? item.header.trim().slice(0, LIMITS.fieldLength) : "";
    if (!header) continue;
    const cell = typeof item.value === "string" ? item.value.trim().slice(0, LIMITS.fieldLength) : "";
    extras.push({ header, value: cell });
  }
  return extras;
}

function tierFromRow(row: Record<string, unknown>): RowTier {
  if (row.tier === "vvip" || row.tier === "vip" || row.tier === "ordinary") return row.tier;
  if (row.vip === true) return "vip";
  return "ordinary";
}

function seatsFromRow(row: Record<string, unknown>): number[] | null {
  if (Array.isArray(row.seats)) {
    const seats: number[] = [];
    for (const value of row.seats.slice(0, LIMITS.maxColumns)) {
      const numeric = typeof value === "number" ? value : Number(value);
      if (!Number.isFinite(numeric)) continue;
      seats.push(clamp(numeric, 1, LIMITS.maxSeats));
    }
    return seats.length > 0 ? seats : null;
  }
  if (typeof row.seats === "number" || typeof row.seats === "string") {
    const numeric = Number(row.seats);
    if (!Number.isFinite(numeric)) return null;
    return [clamp(numeric, 1, LIMITS.maxSeats)];
  }
  return null;
}

function sanitizeFloor(value: unknown): FloorPlan {
  const fallback = defaultFloor();
  if (!isRecord(value)) return fallback;
  const stage: StagePosition = value.stage === "back" ? "back" : "front";
  if (!Array.isArray(value.rows) || value.rows.length === 0) return { ...fallback, stage };
  const parsed: FloorRow[] = [];
  for (const row of value.rows.slice(0, LIMITS.maxRows)) {
    if (!isRecord(row)) continue;
    const seats = seatsFromRow(row);
    if (!seats) continue;
    parsed.push({ seats, tier: tierFromRow(row) });
  }
  if (parsed.length === 0) return { ...fallback, stage };
  const width = Math.min(LIMITS.maxColumns, Math.max(...parsed.map((row) => row.seats.length)));
  const rows = parsed.map((row) => {
    const seats = row.seats.slice(0, width);
    const seed = seats[seats.length - 1] ?? DEFAULT_SEATS;
    while (seats.length < width) seats.push(seed);
    return { tier: row.tier, seats };
  });
  return { stage, rows };
}

function canonicalSeatId(id: string): string | null {
  if (/^r\d+c\d+s\d+$/.test(id)) return id;
  const legacy = /^r(\d+)s(\d+)$/.exec(id);
  if (legacy) return `r${legacy[1]}c1s${legacy[2]}`;
  return null;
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
  const trash = Array.isArray(value.trash)
    ? value.trash.map((item) => sanitizeGuest(item, seen)).filter((guest): guest is Guest => guest !== null)
    : [];
  const floor = sanitizeFloor(value.floor);
  const assignments: Assignments = {};
  if (isRecord(value.assignments)) {
    for (const [seat, guestId] of Object.entries(value.assignments)) {
      const id = canonicalSeatId(seat);
      if (id && typeof guestId === "string") assignments[id] = guestId;
    }
  }
  return withPlan({ lang, step, guests, trash, floor, assignments }, {});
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
