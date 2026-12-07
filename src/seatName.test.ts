import { describe, expect, it } from "vitest";
import { englishSeatLines, seatNameParts } from "./seatName";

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
});
