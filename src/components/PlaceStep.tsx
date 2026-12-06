import { useEffect, useMemo, useState } from "react";
import { fieldClass, primaryButton, secondaryButton } from "../cx";
import { format, type Copy } from "../i18n";
import { guestFieldLabel, nameMatches, seatOfGuest, type GuestPatch } from "../plan";
import { blankGuest, type Assignments, type FloorPlan, type Guest, type Lang } from "../types";
import { useSeatDrag } from "../useSeatDrag";
import { EmptyState, GuestList } from "./GuestList";
import { SeatingGrid } from "./SeatingGrid";

interface PlaceStepProps {
  guests: Guest[];
  floor: FloorPlan;
  assignments: Assignments;
  copy: Copy;
  lang: Lang;
  trash: Guest[];
  onPlace: (guestId: string, seatId: string) => "ok" | "occupied" | "missing";
  onUnseat: (guestId: string) => void;
  onTrash: (guestId: string) => void;
  onRestore: (guestId: string) => void;
  onUpdate: (id: string, patch: GuestPatch) => void;
  onAdd: (guests: Guest[]) => void;
}

export function PlaceStep({
  guests,
  floor,
  assignments,
  trash,
  copy,
  lang,
  onPlace,
  onUnseat,
  onTrash,
  onRestore,
  onUpdate,
  onAdd,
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
        <div className="space-y-6">
          <AddGuestForm copy={copy} onAdd={onAdd} />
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
            onTrash={onTrash}
            onDragStart={drag.begin}
          />
          {trash.length > 0 && <TrashList trash={trash} copy={copy} onRestore={onRestore} />}
        </div>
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

function AddGuestForm({ copy, onAdd }: { copy: Copy; onAdd: (guests: Guest[]) => void }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({ name: "", title: "", company: "" });
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setOpen(false);
    setDraft({ name: "", title: "", company: "" });
    setError(null);
  };

  if (!open) {
    return (
      <button type="button" data-testid="place-add-guest" className={secondaryButton} onClick={() => setOpen(true)}>
        {copy.addGuest}
      </button>
    );
  }

  return (
    <form
      data-testid="place-add-form"
      className="space-y-2 rounded-2xl border border-line bg-card p-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!draft.name.trim()) {
          setError(copy.nameRequired);
          return;
        }
        onAdd([blankGuest(draft)]);
        close();
      }}
    >
      <h2 className="text-base font-medium">{copy.addLegend}</h2>
      <label className="block text-sm text-muted" htmlFor="place-add-name">
        {copy.name}
        <input
          id="place-add-name"
          data-testid="place-add-name"
          className={fieldClass}
          value={draft.name}
          aria-invalid={error ? true : undefined}
          onChange={(event) => {
            setDraft((current) => ({ ...current, name: event.target.value }));
            setError(null);
          }}
        />
      </label>
      <label className="block text-sm text-muted" htmlFor="place-add-title">
        {copy.titleField}
        <input
          id="place-add-title"
          data-testid="place-add-title"
          className={fieldClass}
          value={draft.title}
          onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
        />
      </label>
      <label className="block text-sm text-muted" htmlFor="place-add-company">
        {copy.company}
        <input
          id="place-add-company"
          data-testid="place-add-company"
          className={fieldClass}
          value={draft.company}
          onChange={(event) => setDraft((current) => ({ ...current, company: event.target.value }))}
        />
      </label>
      {error && (
        <p role="alert" data-testid="place-add-error" className="text-base text-warn">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2 pt-1">
        <button type="submit" data-testid="place-add-save" className={primaryButton}>
          {copy.addGuest}
        </button>
        <button type="button" data-testid="place-add-cancel" className={secondaryButton} onClick={close}>
          {copy.cancel}
        </button>
      </div>
    </form>
  );
}

function TrashList({
  trash,
  copy,
  onRestore,
}: {
  trash: Guest[];
  copy: Copy;
  onRestore: (guestId: string) => void;
}) {
  return (
    <section data-testid="trash-list" aria-label={copy.trash}>
      <h2 className="text-xl font-semibold">{copy.trash}</h2>
      <ul className="mt-3 space-y-3">
        {trash.map((guest) => (
          <li key={guest.id}>
            <article data-testid="trash-row" className="rounded-2xl border border-line bg-card px-4 py-3">
              <h3 className="text-xl font-semibold leading-snug">{guest.name}</h3>
              <p className="mt-1 text-base">
                <span className="text-muted">{guestFieldLabel(guest, "title", copy.titleField)}</span>{" "}
                {guest.title || copy.none}
              </p>
              <p className="text-base">
                <span className="text-muted">{guestFieldLabel(guest, "company", copy.company)}</span>{" "}
                {guest.company || copy.none}
              </p>
              <button
                type="button"
                data-testid="restore-guest"
                className="mt-2 text-sm font-medium text-accent underline-offset-2 hover:underline"
                onClick={() => onRestore(guest.id)}
              >
                {copy.restore}
              </button>
            </article>
          </li>
        ))}
      </ul>
    </section>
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
