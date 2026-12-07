import { fieldClass } from "../cx";
import { priorityLabel, type Copy } from "../i18n";
import { guestMatches } from "../plan";
import type { Assignments, Guest, Lang } from "../types";
import { findSeatLabel } from "./SeatingGrid";

interface GuestSearchProps {
  copy: Copy;
  lang: Lang;
  query: string;
  onQuery: (value: string) => void;
  guests: Guest[];
  assignments: Assignments;
  showPriority?: boolean;
}

export function GuestSearch({
  copy,
  lang,
  query,
  onQuery,
  guests,
  assignments,
  showPriority = false,
}: GuestSearchProps) {
  const needle = query.trim();
  const matches = needle ? guests.filter((guest) => guestMatches(guest, needle)) : [];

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
      {needle && (
        <div role="status" data-testid="search-results" className="mt-2">
          {matches.length === 0 ? (
            <p data-testid="search-miss" className="rounded-2xl border border-line bg-card px-4 py-3 text-lg">
              {copy.searchMiss}
            </p>
          ) : (
            <ul className="max-h-60 space-y-2 overflow-y-auto">
              {matches.map((guest) => (
                <li key={guest.id}>
                  <button
                    type="button"
                    data-testid="search-hit"
                    className="w-full rounded-2xl border border-line bg-card px-4 py-3 text-left"
                    onClick={() => scrollGuestCardIntoView(guest.id)}
                  >
                    <p className="text-xl font-semibold leading-snug">{guest.name}</p>
                    <p className="text-lg">
                      {resultDetail(guest, copy, lang, assignments, showPriority)}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function resultDetail(
  guest: Guest,
  copy: Copy,
  lang: Lang,
  assignments: Assignments,
  showPriority: boolean,
): string {
  const title = guest.title || copy.none;
  const company = guest.company || copy.none;
  const seat = findSeatLabel(lang, assignments, guest.id);
  const place = seat ? `${copy.placed} · ${seat}` : copy.searchUnseated;
  const detail = `${title} · ${company} · ${place}`;
  if (!showPriority) return detail;
  return `${detail} · ${priorityLabel(copy, guest.priority)}`;
}

/** Bring the list card into view. A missing card (phone, or hidden by the priority filter) does nothing. */
function scrollGuestCardIntoView(guestId: string): void {
  const card = document.querySelector(
    `[data-testid="guest-list"] [data-guest-id="${CSS.escape(guestId)}"]`,
  );
  if (!(card instanceof HTMLElement)) return;
  const list = card.closest("[data-testid='place-guest-scroll']");
  if (list instanceof HTMLElement) {
    revealInPlaceList(list, card);
    return;
  }
  revealInWindow(card);
}

/**
 * On Place the guest cards sit in their own box, under the search results.
 * Move that box until the card is inside it. If the box itself is below the
 * screen, move the page just enough to show the card. The seating diagram is
 * sticky, so it stays beside the list.
 */
function revealInPlaceList(list: HTMLElement, card: HTMLElement): void {
  const floor = navFloor();
  const ceiling = window.innerHeight - 8;
  const listRect = list.getBoundingClientRect();
  const cardRect = card.getBoundingClientRect();
  const viewTop = Math.max(listRect.top, floor);
  const viewBottom = Math.min(listRect.bottom, ceiling);
  const room = viewBottom - viewTop;
  const fitsInView = room >= 48 && cardRect.top >= viewTop && cardRect.bottom <= viewBottom;
  if (fitsInView) return;

  if (room < 48) {
    list.scrollTop += cardRect.top - listRect.top;
  } else if (cardRect.height >= room || cardRect.top < viewTop) {
    list.scrollTop += cardRect.top - viewTop;
  } else {
    list.scrollTop += cardRect.bottom - viewBottom;
  }

  const next = card.getBoundingClientRect();
  if (next.top >= floor && next.bottom <= ceiling) return;
  window.scrollTo({ top: Math.max(0, window.scrollY + next.top - floor) });
}

function revealInWindow(card: HTMLElement): void {
  const rect = card.getBoundingClientRect();
  const floor = navFloor();
  const ceiling = window.innerHeight - 8;
  if (rect.top >= floor && rect.bottom <= ceiling) return;
  if (rect.top < floor || rect.height > ceiling - floor) {
    window.scrollTo({ top: Math.max(0, window.scrollY + rect.top - floor) });
    return;
  }
  window.scrollTo({ top: Math.max(0, window.scrollY + rect.bottom - ceiling) });
}

function navFloor(): number {
  const nav = document.querySelector("nav");
  const bottom = nav instanceof HTMLElement ? nav.getBoundingClientRect().bottom : 0;
  return Math.max(0, bottom) + 8;
}
