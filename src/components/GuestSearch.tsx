import { fieldClass } from "../cx";
import { priorityLabel, type Copy } from "../i18n";
import { nameMatches } from "../plan";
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
  const matches = needle ? guests.filter((guest) => nameMatches(guest.name, needle)) : [];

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
                  <article data-testid="search-hit" className="rounded-2xl border border-line bg-card px-4 py-3">
                    <p className="text-xl font-semibold leading-snug">{guest.name}</p>
                    <p className="text-lg">
                      {resultDetail(guest, copy, lang, assignments, showPriority)}
                    </p>
                  </article>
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
