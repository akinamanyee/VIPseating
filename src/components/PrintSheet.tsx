import type { Copy } from "../i18n";
import type { PlannerState } from "../types";
import { SeatingGrid } from "./SeatingGrid";

interface PrintSheetProps {
  preview: boolean;
  state: PlannerState;
  copy: Copy;
}

export function PrintSheet({ preview, state, copy }: PrintSheetProps) {
  const guestsById = new Map(state.guests.map((guest) => [guest.id, guest]));

  return (
    <section
      data-print-sheet
      data-testid="print-sheet"
      aria-label={copy.diagram}
      className={`print-sheet mx-auto mt-6 max-w-[1440px] bg-white px-6 py-8 text-ink shadow-sm ${preview ? "is-preview" : ""}`}
    >
      <SeatingGrid
        mode="print"
        screenHover={preview}
        floor={state.floor}
        guestsById={guestsById}
        assignments={state.assignments}
        copy={copy}
        lang={state.lang}
        query=""
      />
    </section>
  );
}
