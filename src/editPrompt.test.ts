import { describe, expect, it } from "vitest";
import { placeEditorNameBox, shouldAskToEdit } from "./editPrompt";

describe("ask for a name when a change is tried", () => {
  it("asks on a drag or a seat change only when nobody is editing", () => {
    expect(shouldAskToEdit(false, false, "drag")).toBe(true);
    expect(shouldAskToEdit(false, false, "change-seat")).toBe(true);
    expect(shouldAskToEdit(true, false, "drag")).toBe(false);
    expect(shouldAskToEdit(true, false, "change-seat")).toBe(false);
  });

  it("does not ask when someone else holds the lock", () => {
    expect(shouldAskToEdit(false, true, "drag")).toBe(false);
    expect(shouldAskToEdit(false, true, "change-seat")).toBe(false);
  });

  it("leaves a look at the title card alone", () => {
    expect(shouldAskToEdit(false, false, "look")).toBe(false);
    expect(shouldAskToEdit(true, false, "look")).toBe(false);
    expect(shouldAskToEdit(false, true, "look")).toBe(false);
  });

  it("places the name box beside the pointer and inside the window", () => {
    expect(placeEditorNameBox(40, 50, 320, 160, 1000, 800)).toEqual({ left: 52, top: 62 });
    expect(placeEditorNameBox(900, 50, 320, 160, 1000, 800).left).toBeLessThan(900);
    expect(placeEditorNameBox(40, 700, 320, 160, 1000, 800).top).toBeLessThan(700);
    const clamped = placeEditorNameBox(2, 2, 320, 160, 1000, 800);
    expect(clamped.left).toBeGreaterThanOrEqual(8);
    expect(clamped.top).toBeGreaterThanOrEqual(8);
  });
});
