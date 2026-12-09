import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { englishSeatLines, printEnglishIsLong, printEnglishLines, seatNameParts } from "./seatName";

describe("seat name direction", () => {
  it("runs a Chinese name top to bottom as one character each", () => {
    expect(seatNameParts("陳大文")).toEqual([{ script: "zh", text: "陳大文" }]);
  });

  it("keeps a short English name on one horizontal line", () => {
    expect(seatNameParts("Alice")).toEqual([{ script: "en", text: "Alice" }]);
    expect(englishSeatLines("Alice")).toEqual(["Alice"]);
    expect(englishSeatLines("Fionle")).toEqual(["Fionle"]);
  });

  it("keeps a mixed name in stored order, Chinese down and English across", () => {
    expect(seatNameParts("陳大文 Alice")).toEqual([
      { script: "zh", text: "陳大文" },
      { script: "en", text: "Alice" },
    ]);
    expect(seatNameParts("Alice 陳")).toEqual([
      { script: "en", text: "Alice" },
      { script: "zh", text: "陳" },
    ]);
  });

  it("gives a long English name a second line instead of a letter stack", () => {
    expect(englishSeatLines("Christopher")).toEqual(["Christ", "opher"]);
    expect(englishSeatLines("Mary Elizabeth Anne")).toEqual(["Mary", "Elizabeth Anne"]);
  });

  it("wraps print English at the space and keeps a long word whole", () => {
    expect(englishSeatLines("Kats YOS")).toEqual(["Kats YOS"]);
    expect(englishSeatLines("Ser Che")).toEqual(["Ser Che"]);
    expect(printEnglishLines("Kats YOS")).toEqual(["Kats", "YOS"]);
    expect(printEnglishLines("Ser Che")).toEqual(["Ser", "Che"]);
    expect(printEnglishLines("Christopher")).toEqual(["Christopher"]);
    expect(printEnglishIsLong("Christopher")).toBe(true);
    expect(printEnglishIsLong("Kats YOS")).toBe(false);
    const grid = readFileSync(new URL("./components/SeatingGrid.tsx", import.meta.url), "utf8");
    expect(grid).toContain('layout={mode === "print" ? "print" : "place"}');
    expect(grid).toContain("minmax(0, 1fr)");
    expect(grid).toContain('minmax(${mode === "view" ? "10rem" : "5.5rem"}, 1fr)');
    expect(grid).toContain("min-w-0 overflow-hidden");
  });
});
