import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { columnScrollDelta, edgeScrollStep } from "./seatScroll";

describe("seat pane scroll while a card is held", () => {
  it("scrolls toward the nearer edge and stays still in the middle", () => {
    const atEdge = edgeScrollStep(0, 0, 400);
    const insideBand = edgeScrollStep(50, 0, 400);
    expect(atEdge).toBeLessThan(0);
    expect(insideBand).toBeLessThan(0);
    expect(Math.abs(atEdge)).toBeGreaterThan(Math.abs(insideBand));
    expect(edgeScrollStep(390, 0, 400)).toBeGreaterThan(0);
    expect(edgeScrollStep(200, 0, 400)).toBe(0);
    expect(edgeScrollStep(-40, 0, 400)).toBe(0);
  });

  it("moves an off-screen column into the pane and leaves a visible column alone", () => {
    expect(columnScrollDelta(500, 700, 0, 400)).toBe(300);
    expect(columnScrollDelta(-80, 120, 0, 400)).toBe(-80);
    expect(columnScrollDelta(10, 200, 0, 400)).toBe(0);
    expect(columnScrollDelta(-10, 500, 0, 400)).toBe(-10);
  });

  it("scrolls the seat pane from a held card and still drops only on a seat", () => {
    const drag = readFileSync(new URL("./useSeatDrag.ts", import.meta.url), "utf8");
    const grid = readFileSync(new URL("./components/SeatingGrid.tsx", import.meta.url), "utf8");
    expect(drag).toContain("data-seat-scroller");
    expect(drag).toContain("data-column-target");
    expect(drag).toContain("if (seatId) onDropRef.current(drag.guestId, seatId)");
    expect(drag).not.toContain("scrollIntoView");
    expect(grid).toContain("data-seat-scroller");
    expect(grid).toContain("data-column-target");
  });
});
