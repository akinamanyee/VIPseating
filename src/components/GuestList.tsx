import { useState, type PointerEvent as ReactPointerEvent } from "react";
import { cx, fieldClass } from "../cx";
import { format, priorityLabel, type Copy } from "../i18n";
import { filterGuests, guestFieldLabel, nameMatches, placeListOrder, unseatedGuestCount, type GuestPatch, type PriorityFilter } from "../plan";
import { PRIORITIES, type Assignments, type Guest, type Lang } from "../types";
import { findSeatLabel } from "./SeatingGrid";

interface GuestListProps {
  guests: Guest[];
  assignments: Assignments;
  copy: Copy;
  lang: Lang;
  mode: "import" | "priority" | "place";
  query: string;
  draggingGuestId?: string | null;
  onUpdate: (id: string, patch: GuestPatch) => void;
  onDelete?: (id: string) => void;
  onUnseat?: (id: string) => void;
  onTrash?: (id: string) => void;
  onDragStart?: (event: ReactPointerEvent, guestId: string) => void;
}

export function GuestList({
  guests,
  assignments,
  copy,
  lang,
  mode,
  query,
  draggingGuestId,
  onUpdate,
  onDelete,
  onUnseat,
  onTrash,
  onDragStart,
}: GuestListProps) {
  const [filter, setFilter] = useState<PriorityFilter>("all");
  const [sortByPriority, setSortByPriority] = useState(false);
  const filtered = mode === "import" ? guests : filterGuests(guests, filter, sortByPriority);
  const visible = mode === "place" ? placeListOrder(filtered, assignments) : filtered;
  const seated = Object.values(assignments).length;
  const unseated = unseatedGuestCount(guests, assignments);

  return (
    <section data-testid="guest-list" aria-label={copy.name}>
      <p className="mb-3 text-base text-muted">
        {format(copy.guestCount, { count: guests.length })}
        {" · "}
        {format(copy.seatedCount, { count: seated })}
        {mode === "place" && (
          <>
            {" · "}
            <span className="text-lg font-normal" data-testid="unseated-count">
              {format(copy.unseatedCount, { count: unseated })}
            </span>
          </>
        )}
      </p>
      {mode !== "import" && (
        <div className="mb-4 space-y-2">
          <label className="block text-sm text-muted">
            {copy.filter}
            <select
              data-testid="priority-filter"
              className={fieldClass}
              value={filter}
              onChange={(event) => setFilter(event.target.value as PriorityFilter)}
            >
              <option value="all">{copy.filterAll}</option>
              <option value="unset">{copy.filterUnset}</option>
              {PRIORITIES.map((priority) => (
                <option key={priority} value={priority}>
                  {copy.priorities[priority]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-base">
            <input
              type="checkbox"
              checked={sortByPriority}
              onChange={(event) => setSortByPriority(event.target.checked)}
            />
            {copy.sortByPriority}
          </label>
          <p className="text-sm text-muted">{copy.sortHint}</p>
        </div>
      )}
      {guests.length === 0 ? (
        <EmptyState copy={copy} />
      ) : visible.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line bg-card px-4 py-6 text-lg">{copy.noFilterMatch}</p>
      ) : (
        <ul
          data-testid={mode === "place" ? "place-guest-scroll" : undefined}
          className={cx(
            "space-y-3",
            mode === "place" && "max-h-[calc(100dvh-22rem)] overflow-y-auto overscroll-contain pr-1",
          )}
        >
          {visible.map((guest) => {
            const seat = findSeatLabel(lang, assignments, guest.id);
            const placed = Boolean(seat);
            const hit = nameMatches(guest.name, query);
            return (
              <li key={guest.id}>
                <article
                  data-testid="guest-row"
                  data-guest-id={guest.id}
                  data-placed={placed ? "true" : "false"}
                  data-list-hit={hit ? "true" : "false"}
                  className={cx(
                    "rounded-2xl border px-4 py-3",
                    placed ? "border-[#ddd4c6] bg-placed text-placed-ink" : "border-line bg-card text-ink",
                    mode === "place" && "cursor-grab touch-none select-none",
                    draggingGuestId === guest.id && "opacity-40",
                    hit && "ring-2 ring-[#c47b12]",
                  )}
                  onPointerDown={mode === "place" && onDragStart ? (event) => onDragStart(event, guest.id) : undefined}
                >
                  {mode === "import" ? (
                      <div className="space-y-2">
                        <BlurField
                          label={guestFieldLabel(guest, "name", copy.name)}
                          value={guest.name}
                          onCommit={(name) => onUpdate(guest.id, { name })}
                        />
                        <BlurField
                          label={guestFieldLabel(guest, "title", copy.titleField)}
                          value={guest.title}
                          allowEmpty
                          onCommit={(title) => onUpdate(guest.id, { title })}
                        />
                        <BlurField
                          label={guestFieldLabel(guest, "company", copy.company)}
                          value={guest.company}
                          allowEmpty
                          onCommit={(company) => onUpdate(guest.id, { company })}
                        />
                        {guest.extras.map((extra, index) => (
                          <BlurField
                            key={`${extra.header}:${index}`}
                            label={extra.header}
                            value={extra.value}
                            allowEmpty
                            testId="guest-extra"
                            onCommit={(value) =>
                              onUpdate(guest.id, {
                                extras: guest.extras.map((item, itemIndex) =>
                                  itemIndex === index ? { ...item, value } : item,
                                ),
                              })
                            }
                          />
                        ))}
                      </div>
                  ) : (
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <h3 className="text-xl font-semibold leading-snug">{guest.name}</h3>
                        <p className="mt-1 text-base">
                          <span className="text-muted">{guestFieldLabel(guest, "title", copy.titleField)}</span>{" "}
                          {guest.title || copy.none}
                        </p>
                        <p className="text-base">
                          <span className="text-muted">{guestFieldLabel(guest, "company", copy.company)}</span>{" "}
                          {guest.company || copy.none}
                        </p>
                        {guest.extras.map((extra, index) => (
                          <p key={`${extra.header}:${index}`} className="text-base" data-testid="guest-extra">
                            <span className="text-muted">{extra.header}</span> {extra.value || copy.none}
                          </p>
                        ))}
                      </div>
                      {mode === "place" && onTrash && (
                        <button
                          type="button"
                          data-testid="trash-guest"
                          data-no-drag
                          aria-label={copy.trashGuest}
                          title={copy.trashGuest}
                          className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-warn hover:bg-[#fff1ea]"
                          onPointerDown={(event) => event.stopPropagation()}
                          onClick={() => onTrash(guest.id)}
                        >
                          <TrashIcon />
                        </button>
                      )}
                    </div>
                  )}
                  {guest.priority && mode !== "priority" && (
                    <p className="mt-2 inline-flex rounded-full bg-[#f3e6dc] px-2 py-0.5 text-sm text-accent">
                      {priorityLabel(copy, guest.priority)}
                    </p>
                  )}
                  {placed && seat && (
                    <p className="mt-2 text-sm" title={mode === "place" ? copy.placedHint : undefined}>
                      {copy.placed}
                      {" · "}
                      {seat}
                    </p>
                  )}
                  {mode === "priority" && (
                    <div className="mt-3 space-y-2">
                      <label className="block text-sm text-muted">
                        {copy.steps.priority}
                        <select
                          data-testid="priority-select"
                          className={fieldClass}
                          value={guest.priority}
                          onChange={(event) =>
                            onUpdate(guest.id, { priority: event.target.value as Guest["priority"] })
                          }
                        >
                          <option value="">{copy.priorityUnset}</option>
                          {PRIORITIES.map((priority) => (
                            <option key={priority} value={priority}>
                              {copy.priorities[priority]}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  )}
                  {mode === "place" && placed && onUnseat && (
                    <button
                      type="button"
                      data-testid="unseat-list"
                      data-no-drag
                      className="mt-2 text-sm font-medium text-accent underline-offset-2 hover:underline"
                      onPointerDown={(event) => event.stopPropagation()}
                      onClick={() => onUnseat(guest.id)}
                    >
                      {copy.unseat}
                    </button>
                  )}
                  {mode === "import" && onDelete && (
                    <button
                      type="button"
                      className="mt-3 text-sm font-medium text-warn underline-offset-2 hover:underline"
                      onClick={() => onDelete(guest.id)}
                    >
                      {copy.deleteGuest}
                    </button>
                  )}
                  {mode === "place" && !placed && (
                    <p className="mt-2 text-sm text-muted">{copy.dragGuest}</p>
                  )}
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function TrashIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 7h16" />
      <path d="M9 7V5h6v2" />
      <path d="M8 7l1 12h6l1-12" />
      <path d="M10 11v5" />
      <path d="M14 11v5" />
    </svg>
  );
}

function BlurField({
  label,
  value,
  onCommit,
  allowEmpty = false,
  testId,
}: {
  label: string;
  value: string;
  onCommit: (value: string) => void;
  allowEmpty?: boolean;
  testId?: string;
}) {
  return (
    <label className="block text-sm text-muted">
      {label}
      <input
        className={fieldClass}
        aria-label={label}
        data-testid={testId}
        defaultValue={value}
        key={`${label}:${value}`}
        onBlur={(event) => {
          const next = event.target.value.trim();
          if (next === value) return;
          if (!next && !allowEmpty) {
            event.target.value = value;
            return;
          }
          onCommit(next);
        }}
      />
    </label>
  );
}

export function EmptyState({ copy }: { copy: Copy }) {
  return (
    <div data-testid="empty-state" className="rounded-2xl border border-dashed border-line bg-card px-5 py-8">
      <h2 className="text-2xl font-semibold">{copy.emptyTitle}</h2>
      <p className="mt-2 text-lg text-muted">{copy.emptyBody}</p>
    </div>
  );
}
