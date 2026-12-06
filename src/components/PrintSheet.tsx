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
              <th className="py-2 pr-3 font-semibold">{copy.colName}</th>
              <th className="py-2 pr-3 font-semibold">{copy.colTitle}</th>
              <th className="py-2 pr-3 font-semibold">{copy.colCompany}</th>
              <th className="py-2 pr-3 font-semibold">{copy.colPriority}</th>
              <th className="py-2 font-semibold">{copy.colNote}</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <LegendRow key={entry.guest.id} entry={entry} copy={copy} lang={state.lang} />
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function LegendRow({
  entry,
  copy,
  lang,
}: {
  entry: ReturnType<typeof legendEntries>[number];
  copy: Copy;
  lang: PlannerState["lang"];
}) {
  const guest: Guest = entry.guest;
  const seat = entry.row && entry.seat ? seatLabel(lang, entry.row, entry.seat) : copy.notSeated;
  return (
    <tr className="border-b border-line align-top" data-testid="legend-row">
      <td className="py-2 pr-3">{seat}</td>
      <td className="py-2 pr-3 font-medium">{guest.name}</td>
      <td className="py-2 pr-3">{guest.title || copy.none}</td>
      <td className="py-2 pr-3">{guest.company || copy.none}</td>
      <td className="py-2 pr-3">{priorityLabel(copy, guest.priority)}</td>
      <td className="py-2">{guest.note || copy.none}</td>
    </tr>
  );
}
