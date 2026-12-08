import { describe, expect, it } from "vitest";
import { isShareCode, makeShareCode, normalizeShareCode } from "./shareCode";

describe("share codes", () => {
  it("normalises a typed code and rejects a short one", () => {
    expect(normalizeShareCode(" ab-cd23 ")).toBe("ABCD23");
    expect(isShareCode("ABCD23")).toBe(false);
    expect(isShareCode("ABC")).toBe(false);
    expect(isShareCode("ABCD2O")).toBe(false);
    const code = makeShareCode();
    expect(isShareCode(code)).toBe(true);
  });
});
