import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { guestsFromPaste } from "./importGuests";
import { PRECEDENCE_URL } from "./precedence";
import { getCopy, loadedNoticeText } from "./i18n";
import {
  centerSeats,
  columnCount,
  filterGuests,
  initialState,
  placeListOrder,
  unseatedGuestCount,
  guestMatches,
  legendEntries,
  nameMatches,
  placeGuest,
  restoreGuest,
  sanitizeState,
  setColumnCount,
  setRowColumnSeats,
  setRowCount,
  setRowTier,
  seatOfGuest,
  swatchForRow,
  trashGuest,
  unseatGuest,
  withPlan,
} from "./plan";
import { blankGuest, PRIORITIES } from "./types";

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

  it("reads Chinese headers in any order", () => {
    const result = guestsFromPaste("機構,姓名,職銜\n禮賓處,陳大文,主席");
    expect(result.error).toBeUndefined();
    expect(result.guests[0]).toMatchObject({
      name: "陳大文",
      title: "主席",
      company: "禮賓處",
      sourceHeaders: { name: "姓名", title: "職銜", company: "機構" },
      extras: [],
    });
    const mixed = guestsFromPaste("Title,機構,姓名\nDirector,大會,陳大文");
    expect(mixed.guests[0]).toMatchObject({ name: "陳大文", title: "Director", company: "大會" });
  });

  it("accepts a headerless list as name, title, company", () => {
    const result = guestsFromPaste("Ada,Director,Office");
    expect(result.guests[0]).toMatchObject({ name: "Ada", title: "Director", company: "Office" });
    expect(result.guests[0].sourceHeaders).toBeNull();
    expect(result.guests[0].extras).toEqual([]);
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
    expect(missing.skippedColumns).toEqual([]);

    const empty = guestsFromPaste("   ");
    expect(empty.error).toBe("empty");
    expect(empty.guests).toEqual([]);
  });

  it("accepts mixed Chinese and English headers", () => {
    const result = guestsFromPaste("姓名,Title,機構\n陳大文,Chair,大會");
    expect(result.guests[0]).toMatchObject({ name: "陳大文", title: "Chair", company: "大會" });
  });

  it("maps headers that are one or two letters off and keeps the original text", () => {
    const result = guestsFromPaste("nmae,tiltel,cpmpay\nAda,Director,Office");
    expect(result.error).toBeUndefined();
    expect(result.guests[0]).toMatchObject({
      name: "Ada",
      title: "Director",
      company: "Office",
      sourceHeaders: { name: "nmae", title: "tiltel", company: "cpmpay" },
      extras: [],
    });
  });

  it("skips a column that matches nothing and still loads the named guests", () => {
    const result = guestsFromPaste("Name,Title,Company,Table\nAda,Director,Office,A");
    expect(result.error).toBeUndefined();
    expect(result.guests.map((guest) => guest.name)).toEqual(["Ada"]);
    expect(result.guests[0]).toMatchObject({
      name: "Ada",
      title: "Director",
      company: "Office",
      extras: [],
    });
    expect(result.guests[0].sourceHeaders).toEqual({ name: "Name", title: "Title", company: "Company" });
    expect(result.skippedColumns).toEqual(["Table"]);
  });

  it("names an unmatched column wherever it sits and does not invent a guest", () => {
    const before = guestsFromPaste("Table,Company,Name,Title\nA,Office,Ada,Director");
    expect(before.guests[0]).toMatchObject({
      name: "Ada",
      title: "Director",
      company: "Office",
      sourceHeaders: { name: "Name", title: "Title", company: "Company" },
      extras: [],
    });
    expect(before.skippedColumns).toEqual(["Table"]);
    expect(before.guests.map((guest) => guest.name)).toEqual(["Ada"]);
    const between = guestsFromPaste("Name,Table,Title,Company\nAda,A,Director,Office");
    expect(between.guests[0]).toMatchObject({
      name: "Ada",
      title: "Director",
      company: "Office",
      extras: [],
    });
    expect(between.skippedColumns).toEqual(["Table"]);
  });

  it("maps misspelled headers by closeness, not by column position", () => {
    const reordered = guestsFromPaste("cpmpay,tiltel,nmae\nOffice,Director,Ada");
    expect(reordered.guests[0]).toMatchObject({
      name: "Ada",
      title: "Director",
      company: "Office",
      sourceHeaders: { name: "nmae", title: "tiltel", company: "cpmpay" },
      extras: [],
    });
    const exactWins = guestsFromPaste("cpmpay,Name,Company\nWrong,Ada,Office");
    expect(exactWins.guests[0]).toMatchObject({
      name: "Ada",
      title: "",
      company: "Office",
      sourceHeaders: { name: "Name", title: "", company: "Company" },
      extras: [],
    });
    expect(exactWins.skippedColumns).toEqual(["cpmpay"]);
    const closerWins = guestsFromPaste("Table,tiltel,nmae\nA,Director,Ada");
    expect(closerWins.guests[0]).toMatchObject({
      name: "Ada",
      title: "Director",
      company: "",
      sourceHeaders: { name: "nmae", title: "tiltel", company: "" },
      extras: [],
    });
    expect(closerWins.skippedColumns).toEqual(["Table"]);
  });

  it("keeps a near-miss Chinese header exact and does not map it", () => {
    const shifted = guestsFromPaste("姓名,職街,機構\n陳大文,主席,禮賓處");
    expect(shifted.error).toBeUndefined();
    expect(shifted.guests[0]).toMatchObject({
      name: "陳大文",
      title: "",
      company: "禮賓處",
      extras: [],
    });
    expect(shifted.skippedColumns).toEqual(["職街"]);

    const missingName = guestsFromPaste("姓明\t職銜\t機構\n陳大文\t主席\t禮賓處");
    expect(missingName.error).toBe("no-name-column");
    expect(missingName.guests).toEqual([]);
  });

  it("does not treat a short personal name as a header", () => {
    const result = guestsFromPaste("Nate,Director,Office");
    expect(result.error).toBeUndefined();
    expect(result.guests.map((guest) => guest.name)).toEqual(["Nate"]);
    expect(result.guests[0].sourceHeaders).toBeNull();
  });

  it("treats 公司 as 機構 only when the sheet has no 機構 column", () => {
    const alias = guestsFromPaste("姓名,職銜,公司\n陳大文,主席,職安局");
    expect(alias.error).toBeUndefined();
    expect(alias.guests[0]).toMatchObject({
      name: "陳大文",
      title: "主席",
      company: "職安局",
      extras: [],
      sourceHeaders: { name: "姓名", title: "職銜", company: "公司" },
    });
    expect(alias.skippedColumns).toEqual([]);

    const both = guestsFromPaste("姓名,機構,公司\n陳大文,禮賓處,職安局");
    expect(both.guests[0]).toMatchObject({ name: "陳大文", company: "禮賓處", extras: [] });
    expect(both.skippedColumns).toEqual(["公司"]);

    const onlyCompany = guestsFromPaste("公司\n職安局");
    expect(onlyCompany.error).toBe("no-name-column");
    expect(onlyCompany.guests).toEqual([]);
  });

  it("skips a second name column and names every unused column without failing", () => {
    const doubled = guestsFromPaste("姓名,姓名,職銜\n陳大文,李小明,主席");
    expect(doubled.error).toBeUndefined();
    expect(doubled.guests).toHaveLength(1);
    expect(doubled.guests[0]).toMatchObject({ name: "陳大文", title: "主席", company: "", extras: [] });
    expect(doubled.skippedColumns).toEqual(["姓名"]);

    const extra = guestsFromPaste("姓名,行業,會否出席\n陳大文,建造,是");
    expect(extra.error).toBeUndefined();
    expect(extra.guests.map((guest) => guest.name)).toEqual(["陳大文"]);
    expect(extra.guests[0]).toMatchObject({ title: "", company: "", extras: [] });
    expect(extra.skippedColumns).toEqual(["行業", "會否出席"]);
    expect(loadedNoticeText(getCopy("zh"), "zh", {
      count: extra.guests.length,
      skipped: extra.skipped,
      truncated: extra.truncated,
      skippedColumns: extra.skippedColumns,
    })).toBe("已載入 1 位嘉賓。略過了：行業、會否出席。只用姓名、職銜、機構。");
  });
});

describe("seating rules", () => {
  it("starts with no guests and no assignments", () => {
    const state = initialState();
    expect(state.guests).toEqual([]);
    expect(state.trash).toEqual([]);
    expect(state.assignments).toEqual({});
    expect(state.lang).toBe("zh");
  });

  it("places one guest on an empty seat and moves them without leaving a copy", () => {
    const guest = blankGuest({ name: "陳大文", title: "主席", company: "禮賓處" });
    let state = { ...initialState(), guests: [guest] };
    const first = placeGuest(state, guest.id, "r1c2s2");
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    state = { ...state, assignments: first.assignments };
    expect(state.assignments).toEqual({ r1c2s2: guest.id });

    const moved = placeGuest(state, guest.id, "r2c1s1");
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    expect(moved.assignments).toEqual({ r2c1s1: guest.id });
  });

  it("refuses a second guest on an occupied seat", () => {
    const first = blankGuest({ name: "陳大文" });
    const second = blankGuest({ name: "Mary Lee" });
    const state = {
      ...initialState(),
      guests: [first, second],
      assignments: { r1c1s1: first.id },
    };
    const result = placeGuest(state, second.id, "r1c1s1");
    expect(result).toEqual({ ok: false, reason: "occupied" });
    expect(state.assignments).toEqual({ r1c1s1: first.id });
  });

  it("returns a removed guest to the list by clearing the seat", () => {
    const guest = blankGuest({ name: "陳大文" });
    const cleared = unseatGuest({ r1c2s2: guest.id }, guest.id);
    expect(cleared).toEqual({});
  });

  it("drops assignments that no longer fit the floor", () => {
    const guest = blankGuest({ name: "陳大文" });
    const state = { ...initialState(), guests: [guest], assignments: { r4c1s1: guest.id } };
    const next = withPlan(state, { floor: setRowCount(state.floor, 2) });
    expect(next.assignments).toEqual({});
    expect(next.guests).toEqual([guest]);
  });

  it("starts with three columns and marks the center seats of the first row", () => {
    const floor = initialState().floor;
    expect(columnCount(floor)).toBe(3);
    expect(floor.rows).toHaveLength(6);
    expect(floor.rows.every((row) => row.tier === "ordinary" && row.seats.length === 3)).toBe(true);
    expect(centerSeats(4)).toEqual([2, 3]);
    expect(centerSeats(5)).toEqual([3]);
    expect(centerSeats(1)).toEqual([1]);
  });

  it("changes the column count and the seats in one column of one row", () => {
    let floor = setColumnCount(initialState().floor, 4);
    expect(floor.rows.every((row) => row.seats.length === 4)).toBe(true);
    floor = setRowColumnSeats(floor, 0, 3, 6);
    expect(floor.rows[0].seats).toEqual([4, 4, 4, 6]);
    expect(floor.rows[1].seats).toEqual([4, 4, 4, 4]);
    floor = setColumnCount(floor, 2);
    expect(floor.rows[0].seats).toEqual([4, 4]);
  });

  it("uses one colour for every VVIP row and a different colour for VIP", () => {
    const rows = [
      { seats: [4, 4, 4], tier: "vvip" as const },
      { seats: [4, 4, 4], tier: "ordinary" as const },
      { seats: [4, 4, 4], tier: "vip" as const },
      { seats: [4, 4, 4], tier: "vvip" as const },
    ];
    const vvip = swatchForRow(rows, 0);
    const vip = swatchForRow(rows, 2);
    expect(vvip?.id).toBe("cinnabar");
    expect(swatchForRow(rows, 1)).toBeNull();
    expect(vip?.id).toBe("navy");
    expect(swatchForRow(rows, 3)?.id).toBe(vvip?.id);
    expect(vip?.bg).not.toBe(vvip?.bg);
    expect(setRowTier({ stage: "front", rows }, 1, "vip").rows[1].tier).toBe("vip");
  });

  it("reads an older single-block floor and drops a stored guest note", () => {
    const state = sanitizeState({
      guests: [{ id: "g1", name: "Ada", title: "Director", company: "Office", note: "Strategic partner" }],
      floor: { stage: "front", rows: [{ seats: 8, vip: true }, { seats: 8, vip: false }] },
      assignments: { r1s3: "g1" },
    });
    expect(state.guests[0]).not.toHaveProperty("note");
    expect(state.guests[0]).toMatchObject({ name: "Ada", title: "Director", company: "Office", extras: [] });
    expect(state.floor.rows[0]).toEqual({ tier: "vip", seats: [8] });
    expect(state.floor.rows[1].tier).toBe("ordinary");
    expect(state.assignments).toEqual({ r1c1s3: "g1" });
  });

  it("keeps extra fields already stored on a guest", () => {
    const state = sanitizeState({
      guests: [{ id: "g1", name: "Ada", title: "Director", company: "Office", extras: [{ header: "行業", value: "建造" }] }],
    });
    expect(state.guests[0].extras).toEqual([{ header: "行業", value: "建造" }]);
  });

  it("stores a guest added by hand the same way as an imported guest", () => {
    const imported = blankGuest({ name: "Ada", title: "Director", company: "Office" });
    const added = blankGuest({ name: "  Bo  ", title: "  ", company: "" });
    expect(added.name).toBe("Bo");
    expect(added.title).toBe("");
    expect(added.company).toBe("");
    expect(added.id).not.toBe(imported.id);
    expect(added.priority).toBe("");
    expect(added.sourceHeaders).toBeNull();
    expect(added.extras).toEqual([]);

    const seated = placeGuest({ ...initialState(), guests: [imported] }, imported.id, "r1c1s1");
    expect(seated.ok).toBe(true);
    if (!seated.ok) return;
    const state = withPlan(
      { ...initialState(), guests: [imported], assignments: seated.assignments, step: "place" },
      { guests: [imported, added, blankGuest({ name: "   " })].filter((guest) => guest.name.trim()) },
    );
    expect(seatOfGuest(state.assignments, added.id)).toBeNull();
    expect(state.assignments).toEqual({ r1c1s1: imported.id });
    expect(state.guests.map((guest) => guest.name)).toEqual(["Ada", "Bo"]);

    const reloaded = sanitizeState(JSON.parse(JSON.stringify(state)) as unknown);
    expect(reloaded.step).toBe("place");
    expect(reloaded.guests.map((guest) => guest.name)).toEqual(["Ada", "Bo"]);
    expect(reloaded.guests[1]).toMatchObject({
      id: added.id,
      title: "",
      company: "",
      priority: "",
      sourceHeaders: null,
      extras: [],
    });
    expect(reloaded.assignments).toEqual({ r1c1s1: imported.id });
    expect(nameMatches(reloaded.guests[1].name, "bo")).toBe(true);
  });

  it("moves a seated guest into trash and restores them unseated", () => {
    const guest = blankGuest({ name: "陳大文", title: "主席", company: "禮賓處" });
    const other = blankGuest({ name: "Mary Lee", title: "Director", company: "Office" });
    let state = withPlan(initialState(), { guests: [guest, other] });
    const placed = placeGuest(state, guest.id, "r1c1s1");
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;
    state = { ...state, assignments: placed.assignments };

    state = trashGuest(state, guest.id);
    expect(state.guests).toEqual([other]);
    expect(state.trash).toEqual([guest]);
    expect(state.assignments).toEqual({});
    expect(legendEntries(state.guests, state.assignments).map((entry) => entry.guest.id)).toEqual([other.id]);

    state = withPlan(state, { floor: setRowCount(state.floor, 2) });
    expect(state.trash).toEqual([guest]);

    const restored = restoreGuest(state, guest.id);
    expect(restored.trash).toEqual([]);
    expect(restored.guests.map((item) => item.id)).toEqual([other.id, guest.id]);
    expect(restored.assignments).toEqual({});
  });

  it("keeps trash after a refresh and drops that guest from the seats", () => {
    const state = sanitizeState({
      guests: [{ id: "g1", name: "Ada", title: "Director", company: "Office" }],
      trash: [{ id: "g2", name: "Bo", title: "Clerk", company: "Desk" }],
      assignments: { r1c1s1: "g2", r1c1s2: "g1" },
    });
    expect(state.guests.map((guest) => guest.name)).toEqual(["Ada"]);
    expect(state.trash[0]).toMatchObject({ id: "g2", name: "Bo", title: "Clerk", company: "Desk" });
    expect(state.assignments).toEqual({ r1c1s2: "g1" });

    const again = sanitizeState(JSON.parse(JSON.stringify(state)));
    expect(again.trash.map((guest) => guest.id)).toEqual(["g2"]);
    expect(again.guests.map((guest) => guest.id)).toEqual(["g1"]);
  });

  it("does not keep the same person in the list and in trash", () => {
    const state = sanitizeState({
      guests: [{ id: "g1", name: "Ada", title: "Director", company: "Office" }],
      trash: [{ id: "g1", name: "Ada", title: "Director", company: "Office" }],
      assignments: { r1c1s1: "g1" },
    });
    expect(state.guests).toHaveLength(1);
    expect(state.trash).toEqual([]);
    expect(state.assignments).toEqual({ r1c1s1: "g1" });
  });

  it("matches Chinese and English parts of a name", () => {
    expect(nameMatches("陳大文 Chan Tai Man", "chan")).toBe(true);
    expect(nameMatches("陳大文 Chan Tai Man", "陳大文")).toBe(true);
    expect(nameMatches("陳大文", "   ")).toBe(false);
  });

  it("matches a guest on name or company, once", () => {
    const siu = blankGuest({ name: "蕭志偉", title: "主席", company: "大會" });
    const mok = blankGuest({ name: "莫志偉", title: "董事", company: "大會" });
    const law = blankGuest({ name: "羅志昌", title: "顧問", company: "大會" });
    const chan = blankGuest({ name: "陳大文", title: "Director", company: "禮賓處" });
    const both = blankGuest({ name: "志偉", title: "主任", company: "志成公司" });
    const blankCompany = blankGuest({ name: "Ada", title: "Director", company: "" });
    const office = blankGuest({ name: "Mary Lee", title: "Director", company: "Protocol Office" });
    const guests = [siu, mok, law, chan, both, blankCompany, office];

    expect(guests.filter((guest) => guestMatches(guest, "志")).map((guest) => guest.name)).toEqual([
      "蕭志偉",
      "莫志偉",
      "羅志昌",
      "志偉",
    ]);
    expect(guests.filter((guest) => guestMatches(guest, "禮賓")).map((guest) => guest.id)).toEqual([chan.id]);
    expect(guestMatches(office, "OFFICE")).toBe(true);
    expect(guestMatches(office, "director")).toBe(false);
    expect(guestMatches(blankCompany, "office")).toBe(false);
    expect(guestMatches(office, "   ")).toBe(false);
    expect(guestMatches(chan, "zzz")).toBe(false);
    expect(guests.filter((guest) => guestMatches(guest, "志成"))).toEqual([both]);
  });
});

describe("guest priority", () => {
  it("lists the tags in precedence order and keeps stored LegCo and officiating values", () => {
    expect([...PRIORITIES]).toEqual([
      "officiating",
      "cnl",
      "legco",
      "government",
      "coorganiser",
      "lab",
      "strategic",
      "speaker",
      "coreunion",
      "coreassociation",
      "other",
    ]);

    const english = getCopy("en").priorities;
    expect(english.officiating).toBe("Officiating guest");
    expect(english.legco).toBe("LegCo member");
    expect(english.cnl).toBe("CNL member");
    expect(english.lab).toBe("LAB member");
    expect(english.strategic).toBe("Strategic partner");
    expect(english.speaker).toBe("Speaker");
    expect(english.coreunion).toBe("Core union member");
    expect(english.coreassociation).toBe("Core Association member");

    const chinese = getCopy("zh").priorities;
    expect(chinese.officiating).toBe("主禮嘉賓");
    expect(chinese.legco).toBe("立法會議員");
    expect(chinese.cnl).toBe("CNL成員");
    expect(chinese.lab).toBe("LAB成員");
    expect(chinese.strategic).toBe("策略夥伴");
    expect(chinese.speaker).toBe("講者");
    expect(chinese.coreunion).toBe("核心工會成員");
    expect(chinese.coreassociation).toBe("核心協會成員");

    const state = sanitizeState({
      lang: "en",
      step: "priority",
      guests: [
        { id: "unset", name: "Unset", priority: "" },
        { id: "other", name: "Other", priority: "other" },
        { id: "speaker", name: "Speaker", priority: "speaker" },
        { id: "legco", name: "LegCo", priority: "legco" },
        { id: "officiating", name: "Officiating", priority: "officiating" },
        { id: "cnl", name: "CNL", priority: "cnl" },
      ],
    });
    expect(state.guests.find((guest) => guest.id === "legco")?.priority).toBe("legco");
    expect(state.guests.find((guest) => guest.id === "officiating")?.priority).toBe("officiating");
    expect(filterGuests(state.guests, "all", true).map((guest) => guest.id)).toEqual([
      "officiating",
      "cnl",
      "legco",
      "speaker",
      "other",
      "unset",
    ]);
  });
});

describe("column labels and search copy", () => {
  it("names each column and answers a missing name in both languages", () => {
    const zh = getCopy("zh");
    const en = getCopy("en");
    expect(zh.columnLabel).toBe("第 {column} 欄");
    expect(en.columnLabel).toBe("Column {column}");
    expect(zh.search).toBe("搜尋姓名或機構");
    expect(en.search).toBe("Search by name or company");
    expect(zh.searchPlaceholder).toBe("輸入姓名或機構");
    expect(en.searchPlaceholder).toBe("Name or company");
    expect(zh.searchMiss).toBe("沒有。名單中沒有這個姓名或機構。");
    expect(en.searchMiss).toBe("No. That name or company is not on the list.");
    expect(zh.searchUnseated).toBe("尚未入座");
    expect(en.searchUnseated).toBe("Not seated");
    expect(appSource()).not.toMatch(/scrollIntoView/);
    expect(appSource()).not.toMatch(/劇場禮賓/);
    expect(appSource()).not.toMatch(/Theatre protocol/);
    expect(appSource()).not.toMatch(/對不上的欄位也會留下/);
    expect(appSource()).not.toMatch(/guest-extra/);
    expect(zh.title).toBe("貴賓座席編排 (研討會)");
    expect(en.title).toBe("VIP seating planner (seminar)");
    expect(zh.columnRule).toBe("只需三欄：姓名、職銜、機構。不要填稱呼，不要填勳銜（JP、MH）。");
    expect(zh.columnRule).not.toContain("BBS");
    expect(en.columnRule).toContain("JP, MH");
    expect(zh.templateButton).toBe("下載空白表格");
    expect(en.templateButton).toBe("Download blank form");
    expect(zh.finishHint).toBe("交棒給下一個人。計劃會留下。");
    expect(en.finishHint).toBe("Hand it to the next person. The plan stays.");
    expect(zh.imported).toBe("已載入 {count} 位嘉賓。");
    expect(loadedNoticeText(zh, "zh", { count: 12, skipped: 0, truncated: false, skippedColumns: [] })).toBe("已載入 12 位嘉賓。");
    expect(loadedNoticeText(en, "en", {
      count: 12,
      skipped: 0,
      truncated: false,
      skippedColumns: ["Industry", "Attending"],
    })).toBe("Loaded 12 guests. Skipped: Industry, Attending. Only name, title, and company are used.");
  });
});

describe("place list order", () => {
  it("keeps unseated guests in front and seated guests after them", () => {
    const ada = blankGuest({ name: "Ada" });
    const ben = blankGuest({ name: "Ben" });
    const cho = blankGuest({ name: "Cho" });
    const dee = blankGuest({ name: "Dee" });
    const guests = [ada, ben, cho, dee];
    const assignments = { r1c1s1: ben.id, r1c2s1: dee.id };
    expect(placeListOrder(guests, assignments).map((guest) => guest.name)).toEqual(["Ada", "Cho", "Ben", "Dee"]);
    expect(guests.map((guest) => guest.name)).toEqual(["Ada", "Ben", "Cho", "Dee"]);
    expect(unseatedGuestCount(guests, assignments)).toBe(2);
    expect(getCopy("zh").unseatedCount).toBe("未入座 {count}");
    expect(getCopy("en").unseatedCount).toBe("{count} not seated");
  });

  it("runs after the priority filter and sort, and the count ignores that filter", () => {
    const ada = { ...blankGuest({ name: "Ada" }), priority: "other" as const };
    const ben = { ...blankGuest({ name: "Ben" }), priority: "officiating" as const };
    const cho = { ...blankGuest({ name: "Cho" }), priority: "officiating" as const };
    const guests = [ada, ben, cho];
    const assignments = { r1c1s1: ben.id };
    const sorted = filterGuests(guests, "all", true);
    expect(placeListOrder(sorted, assignments).map((guest) => guest.name)).toEqual(["Cho", "Ada", "Ben"]);
    expect(placeListOrder(filterGuests(guests, "other", false), assignments).map((guest) => guest.name)).toEqual(["Ada"]);
    expect(unseatedGuestCount(guests, assignments)).toBe(2);
  });
});

describe("protocol reference", () => {
  it("points at the official page and never fetches it", () => {
    expect(PRECEDENCE_URL).toBe("https://www.protocol.gov.hk/en/precedence.html");
    const source = appSource();
    expect(source.match(/protocol\.gov\.hk/g)).toEqual(["protocol.gov.hk"]);
    expect(source.split("\n").some((line) => /fetch\s*\(/.test(line) && /protocol\.gov\.hk|PRECEDENCE_URL/.test(line))).toBe(false);
    expect(source).not.toMatch(/XMLHttpRequest/);
    expect(source).not.toMatch(/<iframe/i);
    expect(source).not.toMatch(/notePlaceholder/);
    expect(source).not.toMatch(/短註/);
  });
});
