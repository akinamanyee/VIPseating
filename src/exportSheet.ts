import { format, seatNumberLabel, type Copy } from "./i18n";
import { columnCount, displayRowIndexes, isCenterSeat, swatchForRow } from "./plan";
import { seatKey, type Assignments, type FloorPlan, type Guest, type Lang, type RowTier } from "./types";

export interface SeatingSheetCell {
  value: string;
  backgroundColor?: string;
  columnSpan?: number;
  align?: "center";
  fontWeight?: "bold";
  wrap?: boolean;
}

export type SeatingSheetRow = Array<SeatingSheetCell | null>;

export interface SeatingWorkbook {
  sheetName: string;
  fileName: string;
  rows: SeatingSheetRow[];
  columns: { width: number }[];
}

const ROW_LABEL_WIDTH = 16;
const SEAT_WIDTH = 14;
const AISLE_WIDTH = 3;

export function seatingWorkbook(
  floor: FloorPlan,
  guests: Guest[],
  assignments: Assignments,
  copy: Copy,
  lang: Lang,
): SeatingWorkbook {
  const guestsById = new Map(guests.map((guest) => [guest.id, guest]));
  const counts = columnSeatCounts(floor);
  const width = 1 + counts.reduce((sum, count) => sum + count, 0) + Math.max(0, counts.length - 1);
  const columns = columnWidths(counts);
  const stage = spanned(width, { value: copy.stage, align: "center", fontWeight: "bold" });
  const labels = columnLabelRow(counts, copy);
  const seats = seatLabelRow(floor, counts, copy, lang);
  const body = displayRowIndexes(floor).map((rowIndex) => dataRow(floor, rowIndex, counts, guestsById, assignments, copy));
  const rows = floor.stage === "front" ? [stage, labels, seats, ...body] : [labels, seats, ...body, stage];
  return {
    sheetName: lang === "zh" ? "座席" : "Seating",
    fileName: lang === "zh" ? "貴賓座席.xlsx" : "vip-seating.xlsx",
    rows,
    columns,
  };
}

export async function downloadSeatingWorkbook(
  floor: FloorPlan,
  guests: Guest[],
  assignments: Assignments,
  copy: Copy,
  lang: Lang,
): Promise<void> {
  const book = seatingWorkbook(floor, guests, assignments, copy, lang);
  const { default: writeExcelFile } = await import("write-excel-file/browser");
  await writeExcelFile(book.rows, {
    sheet: book.sheetName,
    orientation: "landscape",
    columns: book.columns,
  }).toFile(book.fileName);
}

function columnSeatCounts(floor: FloorPlan): number[] {
  const count = Math.max(columnCount(floor), ...floor.rows.map((row) => row.seats.length));
  return Array.from({ length: count }, (_, columnIndex) =>
    Math.max(1, ...floor.rows.map((row) => row.seats[columnIndex] ?? 1)),
  );
}

function columnWidths(counts: number[]): { width: number }[] {
  const columns = [{ width: ROW_LABEL_WIDTH }];
  counts.forEach((count, columnIndex) => {
    for (let seat = 0; seat < count; seat += 1) columns.push({ width: SEAT_WIDTH });
    if (columnIndex < counts.length - 1) columns.push({ width: AISLE_WIDTH });
  });
  return columns;
}

function columnLabelRow(counts: number[], copy: Copy): SeatingSheetRow {
  const row: SeatingSheetRow = [null];
  counts.forEach((count, columnIndex) => {
    row.push(
      ...spanned(count, {
        value: format(copy.columnLabel, { column: columnIndex + 1 }),
        align: "center",
        fontWeight: "bold",
      }),
    );
    if (columnIndex < counts.length - 1) row.push(null);
  });
  return row;
}

function seatLabelRow(floor: FloorPlan, counts: number[], copy: Copy, lang: Lang): SeatingSheetRow {
  const row: SeatingSheetRow = [null];
  counts.forEach((count, columnIndex) => {
    const centerCount = floor.rows[0]?.seats[columnIndex] ?? count;
    for (let seatNumber = 1; seatNumber <= count; seatNumber += 1) {
      const label = seatNumberLabel(lang, seatNumber);
      const center = isCenterSeat(0, centerCount, seatNumber);
      row.push({
        value: center ? `${label} · ${copy.centerSeat}` : label,
        align: "center",
        fontWeight: "bold",
      });
    }
    if (columnIndex < counts.length - 1) row.push(null);
  });
  return row;
}

function dataRow(
  floor: FloorPlan,
  rowIndex: number,
  counts: number[],
  guestsById: Map<string, Guest>,
  assignments: Assignments,
  copy: Copy,
): SeatingSheetRow {
  const row = floor.rows[rowIndex];
  const rowNumber = rowIndex + 1;
  const backgroundColor = swatchForRow(floor.rows, rowIndex)?.bg;
  const cells: SeatingSheetRow = [painted({ value: rowText(copy, rowNumber, row?.tier ?? "ordinary") }, backgroundColor)];
  counts.forEach((count, columnIndex) => {
    const seatsHere = row?.seats[columnIndex] ?? 0;
    for (let seatNumber = 1; seatNumber <= count; seatNumber += 1) {
      if (seatNumber > seatsHere) {
        cells.push({ value: "" });
        continue;
      }
      const guest = guestsById.get(assignments[seatKey(rowNumber, columnIndex + 1, seatNumber)] ?? "");
      cells.push(painted({ value: guest?.name ?? "", align: "center", wrap: true }, backgroundColor));
    }
    if (columnIndex < counts.length - 1) cells.push(null);
  });
  return cells;
}

function painted(cell: SeatingSheetCell, backgroundColor?: string): SeatingSheetCell {
  return backgroundColor ? { ...cell, backgroundColor } : cell;
}

function rowText(copy: Copy, rowNumber: number, tier: RowTier): string {
  const label = format(copy.rowLabel, { row: rowNumber });
  if (tier === "vvip") return `${label} · ${copy.tierVvip}`;
  if (tier === "vip") return `${label} · ${copy.tierVip}`;
  return label;
}

function spanned(span: number, cell: SeatingSheetCell): SeatingSheetRow {
  const first = span > 1 ? { ...cell, columnSpan: span } : cell;
  return [first, ...Array.from({ length: Math.max(0, span - 1) }, () => null)];
}
