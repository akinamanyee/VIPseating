import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { cx } from "../cx";
import { format, seatLabel, type Copy } from "../i18n";
import { displayRowIndexes, neutralSeat, swatchForRow } from "../plan";
import { parseSeatKey, seatKey, type Assignments, type FloorPlan, type Guest, type Lang } from "../types";

type GridMode = "edit" | "view" | "print";

interface Tip {
  seatId: string;
  guest: Guest;
  top: number;
  left: number;
}

interface SeatingGridProps {
  mode: GridMode;
  floor: FloorPlan;
  guestsById: Map<string, Guest>;
  assignments: Assignments;
  copy: Copy;
  lang: Lang;
  query: string;
  overSeat?: string | null;
  draggingGuestId?: string | null;
  onSeatPointerDown?: (event: ReactPointerEvent, guestId: string) => void;
  onUnseat?: (guestId: string) => void;
  ignoreClick?: () => boolean;
}

function matchesQuery(guest: Guest | undefined, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle || !guest) return false;
  return guest.name.toLowerCase().includes(needle);
}

export function SeatingGrid({
  mode,
  floor,
  guestsById,
  assignments,
  copy,
  lang,
  query,
  overSeat = null,
  draggingGuestId = null,
  onSeatPointerDown,
  onUnseat,
  ignoreClick,
}: SeatingGridProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [hoverTip, setHoverTip] = useState<Tip | null>(null);
  const [pinnedTip, setPinnedTip] = useState<Tip | null>(null);
  const order = displayRowIndexes(floor);
  const neutral = neutralSeat();
  const hoverRef = useRef({
    mode,
    assignments,
    guestsById,
    draggingGuestId,
  });
  hoverRef.current = { mode, assignments, guestsById, draggingGuestId };

  useEffect(() => {
    if (mode === "print" || !query.trim()) return;
    const hit = rootRef.current?.querySelector('[data-search-hit="true"]');
    hit?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [mode, query]);

  useEffect(() => {
    if (mode === "print") return;
    const showAt = (x: number, y: number) => {
      const current = hoverRef.current;
      if (current.mode === "print" || current.draggingGuestId) {
        setHoverTip((tip) => (tip ? null : tip));
        return;
      }
      const element = document.elementFromPoint(x, y);
      const seat = element?.closest("[data-seat-id]");
      if (!seat || seat.closest("[data-print-sheet]")) {
        setHoverTip((tip) => (tip ? null : tip));
        return;
      }
      const seatId = seat.getAttribute("data-seat-id");
      const guest = seatId ? current.guestsById.get(current.assignments[seatId] ?? "") : undefined;
      if (!seatId || !guest) {
        setHoverTip((tip) => (tip ? null : tip));
        return;
      }
      const rect = seat.getBoundingClientRect();
      setHoverTip((tip) => (tip?.seatId === seatId ? tip : placeTip(seatId, guest, rect)));
    };
    const onPointer = (event: PointerEvent) => showAt(event.clientX, event.clientY);
    const hide = () => {
      setHoverTip(null);
      setPinnedTip(null);
    };
    window.addEventListener("pointermove", onPointer);
    window.addEventListener("scroll", hide, true);
    return () => {
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("scroll", hide, true);
    };
  }, [mode]);

  const tip = mode === "print" ? null : hoverTip ?? pinnedTip;

  const placeTip = (seatId: string, guest: Guest, rect: DOMRect): Tip => {
    const width = 256;
    const beside = rect.right + 8;
    if (beside + width < window.innerWidth - 8) {
      return { seatId, guest, top: Math.max(8, rect.top), left: beside };
    }
    const below = rect.bottom + 8;
    const top = below + 180 > window.innerHeight ? Math.max(8, rect.top - 180) : below;
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
    return { seatId, guest, top, left };
  };

  return (
    <div
      ref={rootRef}
      className="min-w-0"
      data-testid={mode === "print" ? "print-grid" : "seating-grid"}
      aria-label={copy.diagram}
    >
      <div className={mode === "print" ? "w-full" : "overflow-x-auto pb-2"}>
        <div className="w-full">
          {floor.stage === "front" && <StageBar label={copy.stage} />}
          <div className={floor.stage === "front" ? "mt-4" : ""}>
            {order.map((rowIndex) => {
              const row = floor.rows[rowIndex];
              const rowNumber = rowIndex + 1;
              const swatch = swatchForRow(floor.rows, rowIndex);
              return (
                <div
                  key={rowNumber}
                  className="mb-2 flex items-stretch gap-2"
                  data-row={rowNumber}
                  data-vip={swatch ? "true" : "false"}
                  data-vip-color={swatch?.id ?? ""}
                >
                  <div className="flex w-20 shrink-0 flex-col justify-center">
                    <span className="text-sm font-medium">{format(copy.rowLabel, { row: rowNumber })}</span>
                    {swatch && (
                      <span
                        className="mt-1 inline-flex w-fit rounded-full px-2 py-0.5 text-xs font-medium text-white"
                        style={{ backgroundColor: swatch.chip }}
                      >
                        {copy.vipRow}
                      </span>
                    )}
                  </div>
                  <div
                    className="grid flex-1 gap-2"
                      style={{
                      gridTemplateColumns:
                        mode === "print"
                          ? `repeat(${row.seats}, minmax(0, 1fr))`
                          : `repeat(${row.seats}, minmax(${mode === "view" ? "10rem" : "5.5rem"}, 1fr))`,
                      minWidth: mode === "print" ? undefined : "100%",
                    }}
                  >
                    {Array.from({ length: row.seats }, (_, seatIndex) => {
                      const seatNumber = seatIndex + 1;
                      const id = seatKey(rowNumber, seatNumber);
                      const guest = guestsById.get(assignments[id] ?? "");
                      const label = seatLabel(lang, rowNumber, seatNumber);
                      const hit = matchesQuery(guest, query);
                      const blocked = Boolean(overSeat === id && guest && draggingGuestId && guest.id !== draggingGuestId);
                      const allowed = overSeat === id && (!guest || guest.id === draggingGuestId) && Boolean(draggingGuestId);
                      const outline = blocked
                        ? "outline outline-[3px] outline-offset-2 outline-[#9c3418]"
                        : allowed
                          ? "outline outline-[3px] outline-offset-2 outline-[#2f6b32]"
                          : hit
                            ? "outline outline-4 outline-offset-2 outline-[#c47b12]"
                            : "";
                      return (
                        <div
                          key={id}
                          className={cx(
                            "print-seat flex min-h-24 flex-col rounded-xl border px-2.5 py-2",
                            mode === "edit" && guest && "cursor-grab",
                            outline,
                          )}
                          style={{
                            backgroundColor: swatch?.bg ?? neutral.bg,
                            borderColor: swatch?.border ?? neutral.border,
                            boxShadow: swatch ? `inset 4px 0 0 ${swatch.chip}` : undefined,
                          }}
                          {...(mode === "print"
                            ? { "data-print-seat": id }
                            : {
                                "data-seat-id": id,
                                "data-testid": "seat",
                                "data-occupied": guest ? "true" : "false",
                                "data-search-hit": hit ? "true" : "false",
                                "data-vip": swatch ? "true" : "false",
                              })}
                          onPointerDown={(event) => {
                            if (mode !== "edit" || !guest || !onSeatPointerDown) return;
                            onSeatPointerDown(event, guest.id);
                          }}
                          onClick={(event) => {
                            if (mode === "print" || !guest) return;
                            if (ignoreClick?.()) return;
                            const rect = event.currentTarget.getBoundingClientRect();
                            setPinnedTip((current) => (current?.seatId === id ? null : placeTip(id, guest, rect)));
                          }}
                        >
                          <p className={cx("leading-tight text-muted", mode === "view" ? "text-sm whitespace-nowrap" : "text-xs")}>
                            {label}
                          </p>
                          {guest ? (
                            <>
                              <p className="mt-1 text-lg font-semibold leading-snug">{guest.name}</p>
                              {mode === "print" && (
                                <p className="mt-1 text-xs leading-snug text-muted">
                                  {guest.title || copy.none}
                                  {" · "}
                                  {guest.company || copy.none}
                                </p>
                              )}
                              {mode === "edit" && onUnseat && (
                                <button
                                  type="button"
                                  data-testid="unseat"
                                  data-no-drag
                                  className="mt-auto pt-1 text-left text-sm font-medium text-accent underline-offset-2 hover:underline"
                                  onPointerDown={(event) => event.stopPropagation()}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    onUnseat(guest.id);
                                  }}
                                >
                                  {copy.unseat}
                                </button>
                              )}
                            </>
                          ) : (
                            <p className="mt-1 text-sm text-muted">
                              {draggingGuestId && overSeat === id ? copy.dropHere : copy.emptySeat}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          {floor.stage === "back" && (
            <div className="mt-4">
              <StageBar label={copy.stage} />
            </div>
          )}
        </div>
      </div>
      {tip &&
        createPortal(
          <div
            role="tooltip"
            data-testid="seat-tooltip"
            className="pointer-events-none fixed z-50 w-64 rounded-xl border border-line bg-card p-3 shadow-lg"
            style={{ top: tip.top, left: tip.left }}
          >
            <p className="text-base font-semibold">{tip.guest.name}</p>
            <p className="mt-2 text-sm text-muted">{copy.titleField}</p>
            <p className="text-lg" data-testid="tooltip-title">
              {tip.guest.title || copy.none}
            </p>
            <p className="mt-2 text-sm text-muted">{copy.company}</p>
            <p className="text-lg" data-testid="tooltip-company">
              {tip.guest.company || copy.none}
            </p>
          </div>,
          document.body,
        )}
    </div>
  );
}

function StageBar({ label }: { label: string }) {
  return <div className="stage-bar mx-auto max-w-xl">{label}</div>;
}

export function findSeatLabel(lang: Lang, assignments: Assignments, guestId: string): string | null {
  for (const [seat, id] of Object.entries(assignments)) {
    if (id !== guestId) continue;
    const parsed = parseSeatKey(seat);
    if (!parsed) return null;
    return seatLabel(lang, parsed.row, parsed.seat);
  }
  return null;
}
