import { describe, expect, it } from "vitest";
import { seatingWorkbook, type SeatingSheetCell } from "./exportSheet";
import { getCopy } from "./i18n";
import { defaultFloor, setRowTier, setStage } from "./plan";
import { blankGuest, type FloorPlan, type Guest } from "./types";

const zh = getCopy("zh");
const en = getCopy("en");

function guest(name: string, title = "", company = ""): Guest {
  return blankGuest({ name, title, company });
}

function text(cell: SeatingSheetCell | null): string {
  return cell?.value ?? "";
}

describe("seating workbook", () => {
  it("puts only the name on the matching seat and leaves empty seats blank", () => {
    const floor = setRowTier(setRowTier(defaultFloor(), 0, "vvip"), 1, "vip");
    const seated = guest("陳大文", "主席", "禮賓處");
    const waiting = guest("李小明", "司儀", "大會");
    const book = seatingWorkbook(floor, [seated, waiting], { r1c2s2: seated.id }, zh, "zh");

    expect(book.sheetName).toBe("座席");
    expect(book.fileName).toBe("貴賓座席.xlsx");
    expect(text(book.rows[0][0])).toBe("舞台");
    expect(book.rows[0][0]?.columnSpan).toBe(15);
    expect(text(book.rows[1][1])).toBe("第 1 欄");
    expect(book.rows[1][1]?.columnSpan).toBe(4);
    expect(text(book.rows[1][6])).toBe("第 2 欄");
    expect(book.rows[1][5]).toBeNull();
    expect(text(book.rows[2][2])).toBe("第 2 座 · 中座");
    expect(text(book.rows[2][3])).toBe("第 3 座 · 中座");
    expect(text(book.rows[3][0])).toBe("第 1 排 · VVIP");
    expect(book.rows[3][1]?.backgroundColor).toBe("#f8e6e1");
    expect(text(book.rows[3][1])).toBe("");
    expect(text(book.rows[3][7])).toBe("陳大文");
    expect(book.rows[3][7]?.backgroundColor).toBe("#f8e6e1");
    expect(text(book.rows[4][0])).toBe("第 2 排 · VIP");
    expect(book.rows[4][1]?.backgroundColor).toBe("#e4ecf8");
    expect(book.rows[5][1]?.backgroundColor).toBeUndefined();
    expect(text(book.rows[8][0])).toBe("第 6 排");

    const written = book.rows.flatMap((row) => row.map(text)).join("\n");
    expect(written).not.toContain("主席");
    expect(written).not.toContain("禮賓處");
    expect(written).not.toContain("李小明");
    expect(written).not.toContain("司儀");
    expect(written).not.toContain("空位");
    expect(written).not.toContain("優先");
  });

  it("keeps a mixed name in one horizontal cell", () => {
    const seated = guest("陳大文 Alice");
    const book = seatingWorkbook(defaultFloor(), [seated], { r1c1s1: seated.id }, zh, "zh");
    expect(text(book.rows[3][1])).toBe("陳大文 Alice");
  });

  it("reverses the rows when the stage is at the back and switches to English", () => {
    const floor: FloorPlan = setStage(
      {
        stage: "front",
        rows: [
          { tier: "ordinary", seats: [2, 2] },
          { tier: "vip", seats: [2, 2] },
        ],
      },
      "back",
    );
    const seated = guest("Ada", "Director", "Office");
    const book = seatingWorkbook(floor, [seated], { r1c1s1: seated.id }, en, "en");

    expect(book.sheetName).toBe("Seating");
    expect(book.fileName).toBe("vip-seating.xlsx");
    expect(text(book.rows[0][1])).toBe("Column 1");
    expect(text(book.rows[1][1])).toBe("Seat 1 · Center");
    expect(text(book.rows[1][2])).toBe("Seat 2 · Center");
    expect(text(book.rows[2][0])).toBe("Row 2 · VIP");
    expect(text(book.rows[3][0])).toBe("Row 1");
    expect(text(book.rows[3][1])).toBe("Ada");
    expect(text(book.rows[4][0])).toBe("Stage");
    expect(book.rows.flatMap((row) => row.map(text)).join("\n")).not.toContain("Director");
  });
});
