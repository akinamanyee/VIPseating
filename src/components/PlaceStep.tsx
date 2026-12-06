import { useEffect, useMemo, useState } from "react";
import { fieldClass, primaryButton } from "../cx";
import { format, type Copy } from "../i18n";
import { nameMatches, seatOfGuest, type GuestPatch } from "../plan";
import type { Assignments, FloorPlan, Guest, Lang } from "../types";
import { useSeatDrag } from "../useSeatDrag";
import { EmptyState, GuestList } from "./GuestList";
import { SeatingGrid } from "./SeatingGrid";

interface PlaceStepProps {
  guests: Guest[];
  floor: FloorPlan;
  assignments: Assignments;
  copy: Copy;
  lang: Lang;
  onPlace: (guestId: string, seatId: string) => "ok" | "occupied" | "missing";
  onUnseat: (guestId: string) => void;
  onUpdate: (id: string, patch: GuestPatch) => void;
}

export function PlaceStep({
  guests,
  floor,
  assignments,
  copy,
  lang,
  onPlace,
  onUnseat,
  onUpdate,
}: PlaceStepProps) {
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const drag = useSeatDrag(true, (guestId, seatId) => {
    const result = onPlace(guestId, seatId);
    setNotice(result === "occupied" ? copy.seatTaken : null);
  });
  const guestsById = useMemo(() => new Map(guests.map((guest) => [guest.id, guest])), [guests]);
  const dragging = drag.sessionGuestId ? guestsById.get(drag.sessionGuestId) : undefined;

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  return (
    <div className="space-y-4">
      <p className="text-lg">{copy.placeLead}</p>
      <SearchField copy={copy} query={query} onQuery={setQuery} guests={guests} assignments={assignments} />
      {notice && (
        <p role="status" data-testid="place-notice" className="text-base text-warn">
          {notice}
        </p>
      )}
      <div className="grid items-start gap-6 min-[900px]:grid-cols-[20rem_minmax(0,1fr)]">
        <GuestList
          guests={guests}
          assignments={assignments}
          copy={copy}
          lang={lang}
          mode="place"
          query={query}
          draggingGuestId={drag.sessionGuestId}
          onUpdate={onUpdate}
          onUnseat={onUnseat}
          onDragStart={drag.begin}
        />
        <SeatingGrid
          mode="edit"
          floor={floor}
          guestsById={guestsById}
          assignments={assignments}
          copy={copy}
          lang={lang}
          query={query}
          overSeat={drag.overSeat}
          draggingGuestId={drag.sessionGuestId}
          onSeatPointerDown={drag.begin}
          onUnseat={onUnseat}
          ignoreClick={drag.ignoreClick}
        />
      </div>
      {dragging && (
        <div
          ref={drag.ghostRef}
          data-testid="drag-ghost"
          className="pointer-events-none fixed top-0 left-0 z-50 rounded-xl bg-ink px-3 py-2 text-lg text-white shadow-xl"
        >
          {dragging.name}
        </div>
      )}
    </div>
  );
}

export function ViewPlan({
  guests,
  floor,
  assignments,
  copy,
  lang,
}: {
  guests: Guest[];
  floor: FloorPlan;
  assignments: Assignments;
  copy: Copy;
  lang: Lang;
}) {
  const [query, setQuery] = useState("");
  const guestsById = useMemo(() => new Map(guests.map((guest) => [guest.id, guest])), [guests]);

  return (
    <div className="space-y-4">
      <p data-testid="view-only-note" className="rounded-2xl bg-card px-4 py-3 text-base text-muted">
        {copy.viewOnly}
      </p>
      <SearchField copy={copy} query={query} onQuery={setQuery} guests={guests} assignments={assignments} />
      {guests.length === 0 ? <EmptyState copy={copy} /> : null}
      <SeatingGrid
        mode="view"
        floor={floor}
        guestsById={guestsById}
        assignments={assignments}
        copy={copy}
        lang={lang}
        query={query}
      />
      <button type="button" data-testid="print-button" className={primaryButton} onClick={() => window.print()}>
        {copy.print}
      </button>
    </div>
  );
}

function SearchField({
  copy,
  query,
  onQuery,
  guests,
  assignments,
}: {
  copy: Copy;
  query: string;
  onQuery: (value: string) => void;
  guests: Guest[];
  assignments: Assignments;
}) {
  const seatedHits = Object.values(assignments).filter((guestId) => {
    const guest = guests.find((item) => item.id === guestId);
    return guest ? nameMatches(guest.name, query) : false;
  }).length;
  const unseatedHits = guests.filter(
    (guest) => nameMatches(guest.name, query) && !seatOfGuest(assignments, guest.id),
  ).length;

  return (
    <div>
      <label className="block text-base font-medium" htmlFor="guest-search">
        {copy.search}
        <input
          id="guest-search"
          data-testid="guest-search"
          className={fieldClass}
          placeholder={copy.searchPlaceholder}
          value={query}
          onChange={(event) => onQuery(event.target.value)}
        />
      </label>
      {query.trim() && (
        <p role="status" className="mt-2 text-base text-muted" data-testid="search-status">
          {seatedHits > 0 ? format(copy.searchHits, { count: seatedHits }) : ""}
          {seatedHits > 0 && unseatedHits > 0 ? " " : ""}
          {unseatedHits > 0 ? copy.notSeatedYet : ""}
        </p>
      )}
    </div>
  );
}
