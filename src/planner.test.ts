import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { guestsFromPaste } from "./importGuests";
import { PRECEDENCE_URL } from "./precedence";
import {
  initialState,
  nameMatches,
  placeGuest,
  setRowCount,
  swatchForRow,
  unseatGuest,
  withPlan,
} from "./plan";
import { blankGuest } from "./types";

function appSource(): string {
  const srcDir = path.dirname(fileURLToPath(import.meta.url));
  const parts: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.tsx?$/.test(entry.name) && !entry.name.endsWith(".test.ts")) parts.push(readFileSync(full, "utf8"));
    }
  };
  walk(srcDir);
  return parts.join("\n");
}

describe("guest import", () => {
  it("reads Traditional Chinese headers and does not treat them as guests", () => {
    const result = guestsFromPaste("姓名\t職銜\t機構\n陳大文\t主席\t禮賓處\nMary Lee\tDirector\tProtocol Office\n");
    expect(result.error).toBeUndefined();
    expect(result.guests.map((guest) => guest.name)).toEqual(["陳大文", "Mary Lee"]);
    expect(result.guests[0]).toMatchObject({ title: "主席", company: "禮賓處", priority: "" });
    expect(result.guests[1]).toMatchObject({ title: "Director", company: "Protocol Office" });
    expect(result.guests.some((guest) => guest.name === "姓名")).toBe(false);
  });

  it("reads English headers in any order", () => {
    const result = guestsFromPaste("Company,Name,Title\nOffice,Ada,Director\n");
    expect(result.guests[0]).toMatchObject({ name: "Ada", title: "Director", company: "Office" });
    const upper = guestsFromPaste("NAME,TITLE,COMPANY\nAnn,Head,Bureau");
    expect(upper.guests[0]).toMatchObject({ name: "Ann", title: "Head", company: "Bureau" });
  });

  it("accepts a headerless list as name, title, company", () => {
    const result = guestsFromPaste("Ada,Director,Office");
    expect(result.guests[0]).toMatchObject({ name: "Ada", title: "Director", company: "Office" });
  });

  it("keeps commas that are inside quotes", () => {
    const result = guestsFromPaste('Name,Title,Company\n"Lee, Mary",Director,"Office, Protocol"');
    expect(result.guests[0]).toMatchObject({ name: "Lee, Mary", title: "Director", company: "Office, Protocol" });
  });

  it("skips rows with no name and rejects a sheet that has no name column", () => {
    const skipped = guestsFromPaste("Name,Title,Company\n,Director,Office\nBo,Clerk,Desk");
    expect(skipped.guests.map((guest) => guest.name)).toEqual(["Bo"]);
    expect(skipped.skipped).toBe(1);

    const missing = guestsFromPaste("Title,Company\nDirector,Office");
    expect(missing.error).toBe("no-name-column");
    expect(missing.guests).toEqual([]);
  });

  it("accepts mixed Chinese and English headers", () => {
    const result = guestsFromPaste("姓名,Title,機構\n陳大文,Chair,大會");
    expect(result.guests[0]).toMatchObject({ name: "陳大文", title: "Chair", company: "大會" });
  });
});

describe("seating rules", () => {
  it("starts with no guests and no assignments", () => {
    const state = initialState();
    expect(state.guests).toEqual([]);
    expect(state.assignments).toEqual({});
    expect(state.lang).toBe("zh");
  });

  it("places one guest on an empty seat and moves them without leaving a copy", () => {
    const guest = blankGuest({ name: "陳大文", title: "主席", company: "禮賓處" });
    let state = { ...initialState(), guests: [guest] };
    const first = placeGuest(state, guest.id, "r1s5");
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    state = { ...state, assignments: first.assignments };
    expect(state.assignments).toEqual({ r1s5: guest.id });

    const moved = placeGuest(state, guest.id, "r2s1");
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    expect(moved.assignments).toEqual({ r2s1: guest.id });
  });

  it("refuses a second guest on an occupied seat", () => {
    const first = blankGuest({ name: "陳大文" });
    const second = blankGuest({ name: "Mary Lee" });
    const state = {
      ...initialState(),
      guests: [first, second],
      assignments: { r1s1: first.id },
    };
    const result = placeGuest(state, second.id, "r1s1");
    expect(result).toEqual({ ok: false, reason: "occupied" });
    expect(state.assignments).toEqual({ r1s1: first.id });
  });

  it("returns a removed guest to the list by clearing the seat", () => {
    const guest = blankGuest({ name: "陳大文" });
    const cleared = unseatGuest({ r1s5: guest.id }, guest.id);
    expect(cleared).toEqual({});
  });

  it("drops assignments that no longer fit the floor", () => {
    const guest = blankGuest({ name: "陳大文" });
    const state = { ...initialState(), guests: [guest], assignments: { r4s1: guest.id } };
    const next = withPlan(state, { floor: setRowCount(state.floor, 2) });
    expect(next.assignments).toEqual({});
    expect(next.guests).toEqual([guest]);
  });

  it("gives each VIP row a different colour and leaves other rows neutral", () => {
    const rows = [
      { seats: 10, vip: true },
      { seats: 10, vip: false },
      { seats: 10, vip: true },
    ];
    const first = swatchForRow(rows, 0);
    const second = swatchForRow(rows, 2);
    expect(first?.id).toBe("cinnabar");
    expect(swatchForRow(rows, 1)).toBeNull();
    expect(second?.id).toBe("teal");
    expect(second?.bg).not.toBe(first?.bg);
  });

  it("matches Chinese and English parts of a name", () => {
    expect(nameMatches("陳大文 Chan Tai Man", "chan")).toBe(true);
    expect(nameMatches("陳大文 Chan Tai Man", "陳大文")).toBe(true);
    expect(nameMatches("陳大文", "   ")).toBe(false);
  });
});

describe("protocol reference", () => {
  it("points at the official page and never fetches it", () => {
    expect(PRECEDENCE_URL).toBe("https://www.protocol.gov.hk/en/precedence.html");
    const source = appSource();
    expect(source.match(/protocol\.gov\.hk/g)).toEqual(["protocol.gov.hk"]);
    expect(source).not.toMatch(/\bfetch\s*\(/);
    expect(source).not.toMatch(/XMLHttpRequest/);
    expect(source).not.toMatch(/<iframe/i);
  });
});
