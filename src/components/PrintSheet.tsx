import { priorityLabel, seatLabel, type Copy } from "../i18n";
import { legendEntries } from "../plan";
import type { Guest, PlannerState } from "../types";
import { SeatingGrid } from "./SeatingGrid";

interface PrintSheetProps {
  preview: boolean;
  state: PlannerState;
  copy: Copy;
}

export function PrintSheet({ preview, state, copy }: PrintSheetProps) {
  const entries = legendEntries(state.guests, state.assignments);
  const extraHeaders = extraHeaderColumns(state.guests);
  const guestsById = new Map(state.guests.map((guest) => [guest.id, guest]));
  const date = new Date().toLocaleDateString(state.lang === "zh" ? "zh-Hant-HK" : "en-GB", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <section
      data-print-sheet
      data-testid="print-sheet"
      aria-label={copy.printSubtitle}
      className={`print-sheet mx-auto mt-6 max-w-[1440px] bg-white px-6 py-8 text-ink shadow-sm ${preview ? "is-preview" : ""}`}
    >
      <p className="text-sm font-medium tracking-[0.18em] text-muted">{copy.kicker}</p>
      <p className="mt-1 text-3xl font-semibold">{copy.title}</p>
      <p className="text-lg text-muted">{copy.printSubtitle}</p>
      <p className="mb-6 text-base text-muted">{date}</p>
      <SeatingGrid
        mode="print"
        floor={state.floor}
        guestsById={guestsById}
        assignments={state.assignments}
        copy={copy}
        lang={state.lang}
        query=""
      />
      <h2 className="mb-3 mt-8 text-2xl font-semibold">{copy.legend}</h2>
      {entries.length === 0 ? (
        <p className="text-lg">{copy.emptyBody}</p>
      ) : (
        <table className="w-full border-collapse text-left text-base">
          <thead>
            <tr className="border-b-2 border-ink">
              <th className="py-2 pr-3 font-semibold">{copy.colSeat}</th>
              <th className="py-2 pr-3 font-semibold">{sharedHeader(state.guests, "name", copy.colName)}</th>
              <th className="py-2 pr-3 font-semibold">{sharedHeader(state.guests, "title", copy.colTitle)}</th>
              <th className="py-2 pr-3 font-semibold">{sharedHeader(state.guests, "company", copy.colCompany)}</th>
              <th className="py-2 pr-3 font-semibold">{copy.colPriority}</th>
              {extraHeaders.map((header) => (
                <th key={header} className="py-2 pr-3 font-semibold">
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <LegendRow key={entry.guest.id} entry={entry} copy={copy} lang={state.lang} extraHeaders={extraHeaders} />
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function sharedHeader(guests: Guest[], field: "name" | "title" | "company", fallback: string): string {
  if (guests.length === 0) return fallback;
  const headers = guests.map((guest) => guest.sourceHeaders?.[field]?.trim() ?? "");
  const first = headers[0];
  if (!first || headers.some((header) => header !== first)) return fallback;
  return first;
}

function extraHeaderColumns(guests: Guest[]): string[] {
  const headers: string[] = [];
  const seen = new Set<string>();
  for (const guest of guests) {
    for (const extra of guest.extras) {
      if (seen.has(extra.header)) continue;
      seen.add(extra.header);
      headers.push(extra.header);
    }
  }
  return headers;
}

function extraValue(guest: Guest, header: string): string {
  return guest.extras
    .filter((extra) => extra.header === header)
    .map((extra) => extra.value)
    .filter(Boolean)
    .join(" · ");
}

function LegendRow({
  entry,
  copy,
  lang,
  extraHeaders,
}: {
  entry: ReturnType<typeof legendEntries>[number];
  copy: Copy;
  lang: PlannerState["lang"];
  extraHeaders: string[];
}) {
  const guest: Guest = entry.guest;
  const seat =
    entry.row && entry.column && entry.seat
      ? seatLabel(lang, entry.row, entry.column, entry.seat)
      : copy.notSeated;
  return (
    <tr className="border-b border-line align-top" data-testid="legend-row">
      <td className="py-2 pr-3">{seat}</td>
      <td className="py-2 pr-3 font-medium">{guest.name}</td>
      <td className="py-2 pr-3">{guest.title || copy.none}</td>
      <td className="py-2 pr-3">{guest.company || copy.none}</td>
      <td className="py-2 pr-3">{priorityLabel(copy, guest.priority)}</td>
      {extraHeaders.map((header) => (
        <td key={header} className="py-2 pr-3">
          {extraValue(guest, header) || copy.none}
        </td>
      ))}
    </tr>
  );
}
