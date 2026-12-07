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
    scrollInsideList(list, card);
    return;
  }
  scrollIntoWindow(card);
}

function scrollInsideList(list: HTMLElement, card: HTMLElement): void {
  const listRect = list.getBoundingClientRect();
  const cardRect = card.getBoundingClientRect();
  if (cardRect.top >= listRect.top && cardRect.bottom <= listRect.bottom) return;
  if (cardRect.height >= listRect.height || cardRect.top < listRect.top) {
    list.scrollTop += cardRect.top - listRect.top;
    return;
  }
  list.scrollTop += cardRect.bottom - listRect.bottom;
}

function scrollIntoWindow(card: HTMLElement): void {
  const rect = card.getBoundingClientRect();
  const nav = document.querySelector("nav");
  const topLimit = nav instanceof HTMLElement ? Math.max(0, nav.getBoundingClientRect().bottom) : 0;
  if (rect.top >= topLimit && rect.bottom <= window.innerHeight) return;
  const top = window.scrollY + rect.top - topLimit - 8;
  window.scrollTo({ top: Math.max(0, top) });
}
