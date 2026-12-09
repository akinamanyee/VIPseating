import { Fragment, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { cx } from "../cx";
import { format, seatLabel, seatNumberLabel, type Copy } from "../i18n";
import { SeatName } from "../seatName";
import { displayRowIndexes, guestMatches, isCenterSeat, neutralSeat, swatchForRow } from "../plan";
import { parseSeatKey, seatKey, type Assignments, type FloorPlan, type Guest, type Lang, type RowTier } from "../types";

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
  onUnseat?: (guestId: string, point?: { x: number; y: number }) => void;
  ignoreClick?: () => boolean;
  /** On-screen export seats use the print layout and still open the Place card. Paper does not. */
  screenHover?: boolean;
}

function matchesQuery(guest: Guest | undefined, query: string): boolean {
  if (!guest) return false;
  return guestMatches(guest, query);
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
  screenHover = false,
}: SeatingGridProps) {
  const [hoverTip, setHoverTip] = useState<Tip | null>(null);
  const [pinnedTip, setPinnedTip] = useState<Tip | null>(null);
  const order = displayRowIndexes(floor);
  const neutral = neutralSeat();
  const hoverRef = useRef({
    mode,
    assignments,
    guestsById,
    draggingGuestId,
    screenHover,
  });
  hoverRef.current = { mode, assignments, guestsById, draggingGuestId, screenHover };

  useEffect(() => {
    if (mode === "print" && !screenHover) return;
    const showAt = (x: number, y: number) => {
      const current = hoverRef.current;
      if ((current.mode === "print" && !current.screenHover) || current.draggingGuestId) {
        setHoverTip((tip) => (tip ? null : tip));
        return;
      }
      const element = document.elementFromPoint(x, y);
      const seat = element?.closest("[data-seat-id]");
      const printed = Boolean(seat?.closest("[data-print-sheet]"));
      if (!seat || (printed && !current.screenHover)) {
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
  }, [mode, screenHover]);

  const tip = mode === "print" && !screenHover ? null : hoverTip ?? pinnedTip;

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

  const headerSeats = floor.rows[order[0]]?.seats;

  return (
    <div
      className="min-w-0"
      data-testid={mode === "print" ? "print-grid" : "seating-grid"}
      aria-label={copy.diagram}
    >
      {mode !== "print" && floor.stage === "front" && <StageBar label={copy.stage} />}
      {mode !== "print" && headerSeats && headerSeats.length > 0 && (
        <div className={floor.stage === "front" ? "mt-4" : undefined}>
          <ColumnHeaders seats={headerSeats} copy={copy} interactive />
        </div>
      )}
      <div
        className={mode === "print" ? "w-full" : "pointer-events-auto overflow-x-auto pb-2"}
        {...(mode === "print" ? {} : { "data-seat-scroller": "" })}
      >
        <div className={mode === "print" ? "w-full" : "w-max min-w-full"}>
          {mode === "print" && floor.stage === "front" && <StageBar label={copy.stage} />}
          <div className={mode === "print" && floor.stage === "front" ? "mt-4" : ""}>
            {mode === "print" && headerSeats && headerSeats.length > 0 && <ColumnHeaders seats={headerSeats} copy={copy} />}
            {order.map((rowIndex) => {
              const row = floor.rows[rowIndex];
              const rowNumber = rowIndex + 1;
              const swatch = swatchForRow(floor.rows, rowIndex);
              const tierLabel = tierName(copy, row.tier);
              return (
                <div
                  key={rowNumber}
                  className="mb-2 flex items-stretch gap-2"
                  data-row={rowNumber}
                  data-tier={row.tier}
                  data-vip={swatch ? "true" : "false"}
                  data-vip-color={swatch?.id ?? ""}
                >
                  <div className="flex w-24 shrink-0 flex-col justify-center">
                    <span className="text-sm font-medium">{format(copy.rowLabel, { row: rowNumber })}</span>
                    {swatch && (
                      <span
                        className="mt-1 inline-flex w-fit rounded-full px-2 py-0.5 text-xs font-medium text-white"
                        style={{ backgroundColor: swatch.chip }}
                      >
                        {tierLabel}
                      </span>
                    )}
                  </div>
                  <div className="flex min-w-0 flex-1 items-stretch">
                    {row.seats.map((seatCount, columnIndex) => (
                      <Fragment key={columnIndex}>
                        {columnIndex > 0 && (
                          <div
                            className="mx-1 flex w-6 shrink-0 justify-center"
                            data-testid={mode === "print" ? undefined : "aisle"}
                            aria-hidden="true"
                          >
                            <div className="h-full border-l-2 border-dashed border-[#c4b8a4]" />
                          </div>
                        )}
                        <div
                          data-testid={mode === "print" ? undefined : "seat-column"}
                          data-column={columnIndex + 1}
                          className="grid flex-1 gap-2"
                          style={{
                            flex: `${seatCount} 1 0%`,
                            gridTemplateColumns:
                              mode === "print"
                                ? `repeat(${seatCount}, minmax(0, 1fr))`
                                : `repeat(${seatCount}, minmax(${mode === "view" ? "10rem" : "5.5rem"}, 1fr))`,
                          }}
                        >
                          {Array.from({ length: seatCount }, (_, seatIndex) => {
                            const seatNumber = seatIndex + 1;
                            const columnNumber = columnIndex + 1;
                            const id = seatKey(rowNumber, columnNumber, seatNumber);
                            const guest = guestsById.get(assignments[id] ?? "");
                            const label = seatNumberLabel(lang, seatNumber);
                            const center = isCenterSeat(rowIndex, seatCount, seatNumber);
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
                                  "print-seat flex min-h-24 flex-col rounded-xl border py-2",
                                  mode === "print" ? "min-w-0 overflow-hidden px-0.5" : "px-2.5",
                                  mode === "edit" && guest && "cursor-grab",
                                  outline,
                                )}
                                style={{
                                  backgroundColor: swatch?.bg ?? neutral.bg,
                                  borderColor: swatch?.border ?? neutral.border,
                                  boxShadow: swatch ? `inset 4px 0 0 ${swatch.chip}` : undefined,
                                }}
                                {...(mode === "print"
                                  ? {
                                      "data-print-seat": id,
                                      "data-center": center ? "true" : "false",
                                      ...(screenHover ? { "data-seat-id": id } : {}),
                                    }
                                  : {
                                      "data-seat-id": id,
                                      "data-testid": "seat",
                                      "data-occupied": guest ? "true" : "false",
                                      "data-search-hit": hit ? "true" : "false",
                                      "data-vip": swatch ? "true" : "false",
                                      "data-tier": row.tier,
                                      "data-center": center ? "true" : "false",
                                    })}
                                onPointerDown={(event) => {
                                  if (mode !== "edit" || !guest || !onSeatPointerDown) return;
                                  onSeatPointerDown(event, guest.id);
                                }}
                                onClick={(event) => {
                                  if (!guest || (mode === "print" && !screenHover)) return;
                                  if (ignoreClick?.()) return;
                                  const rect = event.currentTarget.getBoundingClientRect();
                                  setPinnedTip((current) => (current?.seatId === id ? null : placeTip(id, guest, rect)));
                                }}
                              >
                                {mode !== "print" && (
                                  <p className={cx("leading-tight text-muted", mode === "view" ? "text-sm whitespace-nowrap" : "text-xs")}>
                                    {label}
                                  </p>
                                )}
                                {center && (
                                  <p data-testid="center-seat" className="text-xs font-semibold text-accent">
                                    {copy.centerSeat}
                                  </p>
                                )}
                                {guest ? (
                                  <>
                                    <SeatName name={guest.name} layout={mode === "print" ? "print" : "place"} />
                                    {mode === "edit" && onUnseat && (
                                      <button
                                        type="button"
                                        data-testid="unseat"
                                        data-no-drag
                                        className="mt-auto pt-1 text-left text-sm font-medium text-accent underline-offset-2 hover:underline"
                                        onPointerDown={(event) => event.stopPropagation()}
                                        onClick={(event) => {
                                          event.stopPropagation();
                                          onUnseat(guest.id, { x: event.clientX, y: event.clientY });
                                        }}
                                      >
                                        {copy.unseat}
                                      </button>
                                    )}
                                  </>
                                ) : mode !== "print" ? (
                                  <p className="mt-1 text-sm text-muted">
                                    {draggingGuestId && overSeat === id ? copy.dropHere : copy.emptySeat}
                                  </p>
                                ) : null}
                              </div>
                            );
                          })}
                        </div>
                      </Fragment>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          {mode === "print" && floor.stage === "back" && (
            <div className="mt-4">
              <StageBar label={copy.stage} />
            </div>
          )}
        </div>
      </div>
      {mode !== "print" && floor.stage === "back" && (
        <div className="mt-4">
          <StageBar label={copy.stage} />
        </div>
      )}
      {tip &&
        createPortal(
          <div
            role="tooltip"
            data-testid="seat-tooltip"
            className="no-print pointer-events-none fixed z-50 w-64 rounded-xl border border-line bg-card p-3 shadow-lg"
            style={{ top: tip.top, left: tip.left }}
          >
            <TipBody guest={tip.guest} seatId={tip.seatId} copy={copy} lang={lang} />
          </div>,
          document.body,
        )}
    </div>
  );
}

function TipBody({ guest, seatId, copy, lang }: { guest: Guest; seatId: string; copy: Copy; lang: Lang }) {
  const parsed = parseSeatKey(seatId);
  return (
    <>
      <p className="text-base font-semibold">{guest.name}</p>
      {parsed && <p className="text-sm text-muted">{seatLabel(lang, parsed.row, parsed.column, parsed.seat)}</p>}
      <p className="mt-2 text-sm text-muted">{copy.titleField}</p>
      <p className="text-lg" data-testid="tooltip-title">
        {guest.title || copy.none}
      </p>
      <p className="mt-2 text-sm text-muted">{copy.company}</p>
      <p className="text-lg" data-testid="tooltip-company">
        {guest.company || copy.none}
      </p>
    </>
  );
}

function ColumnHeaders({ seats, copy, interactive = false }: { seats: number[]; copy: Copy; interactive?: boolean }) {
  return (
    <div className="mb-2 flex items-end gap-2" data-testid="column-headers">
      <div className="w-24 shrink-0" />
      <div className="flex min-w-0 flex-1 items-end">
        {seats.map((seatCount, columnIndex) => (
          <Fragment key={columnIndex}>
            {columnIndex > 0 && <div className="mx-1 w-6 shrink-0" aria-hidden="true" />}
            <div
              data-testid="column-label"
              data-column={columnIndex + 1}
              {...(interactive ? { "data-column-target": String(columnIndex + 1) } : {})}
              className="min-w-0 text-center text-lg text-ink"
              style={{ flex: `${seatCount} 1 0%` }}
            >
              {format(copy.columnLabel, { column: columnIndex + 1 })}
            </div>
          </Fragment>
        ))}
      </div>
    </div>
  );
}

function tierName(copy: Copy, tier: RowTier): string {
  if (tier === "vvip") return copy.tierVvip;
  if (tier === "vip") return copy.tierVip;
  return copy.tierOrdinary;
}

function StageBar({ label }: { label: string }) {
  return <div className="stage-bar mx-auto max-w-xl">{label}</div>;
}

export function findSeatLabel(lang: Lang, assignments: Assignments, guestId: string): string | null {
  for (const [seat, id] of Object.entries(assignments)) {
    if (id !== guestId) continue;
    const parsed = parseSeatKey(seat);
    if (!parsed) return null;
    return seatLabel(lang, parsed.row, parsed.column, parsed.seat);
  }
  return null;
}
