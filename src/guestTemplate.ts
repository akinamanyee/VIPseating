import type { Copy } from "./i18n";
import type { Lang } from "./types";

export interface TemplateCell {
  value: string;
  columnSpan?: number;
  wrap?: boolean;
  fontWeight?: "bold";
}

export interface GuestListTemplate {
  fileName: string;
  sheetName: string;
  rows: Array<Array<TemplateCell | null>>;
  example: { name: string; title: string; company: string };
}

const HEADERS = ["姓名", "職銜", "機構"] as const;

export function guestListTemplate(copy: Copy, lang: Lang): GuestListTemplate {
  return {
    fileName: lang === "zh" ? "空白名單.xlsx" : "guest-list.xlsx",
    sheetName: lang === "zh" ? "名單" : "Guest list",
    example: {
      name: copy.templateExampleName,
      title: copy.templateExampleTitle,
      company: copy.templateExampleCompany,
    },
    rows: [
      [{ value: copy.templateSheetNote, columnSpan: 3, wrap: true }, null, null],
      HEADERS.map((header) => ({ value: header, fontWeight: "bold" as const })),
      [
        { value: copy.templateExampleName },
        { value: copy.templateExampleTitle },
        { value: copy.templateExampleCompany },
      ],
    ],
  };
}

export async function downloadGuestTemplate(copy: Copy, lang: Lang): Promise<void> {
  const book = guestListTemplate(copy, lang);
  const { default: writeExcelFile } = await import("write-excel-file/browser");
  await writeExcelFile(book.rows, {
    sheet: book.sheetName,
    columns: [{ width: 36 }, { width: 22 }, { width: 22 }],
  }).toFile(book.fileName);
}
