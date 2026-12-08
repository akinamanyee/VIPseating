import { describe, expect, it } from "vitest";
import { guestListTemplate } from "./guestTemplate";
import { getCopy } from "./i18n";
import { guestsFromMatrix } from "./importGuests";

describe("blank guest list", () => {
  it("has the three columns, one example row, and no salutation or honour column", () => {
    const book = guestListTemplate(getCopy("zh"), "zh");
    const headers = book.rows[1].map((cell) => cell?.value ?? "");
    const example = book.rows[2].map((cell) => cell?.value ?? "");
    expect(headers).toEqual(["姓名", "職銜", "機構"]);
    expect(example).toEqual(["陳大文", "禮賓處處長", "禮賓處"]);
    expect(headers.join(" ")).not.toMatch(/先生|女士|太太|JP|BBS/);
    expect(example.join(" ")).not.toMatch(/先生|女士|太太|JP|BBS/);
    expect(book.rows[0][0]?.value).toContain("不要填稱呼");
    expect(book.rows[0][0]?.value).toContain("JP");

    const imported = guestsFromMatrix(book.rows.map((row) => row.map((cell) => cell?.value ?? "")));
    expect(imported.error).toBeUndefined();
    expect(imported.guests.map((guest) => guest.name)).toEqual(["陳大文"]);
    expect(imported.guests[0]).toMatchObject({ title: "禮賓處處長", company: "禮賓處" });
  });
});
