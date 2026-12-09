import { useCallback, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { columnScrollDelta, edgeScrollStep } from "./seatScroll";

interface PendingDrag {
  guestId: string;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  active: boolean;
}

export function useSeatDrag(
  enabled: boolean,
  onDrop: (guestId: string, seatId: string) => void,
  onBlocked?: (x: number, y: number) => void,
): {
  begin: (event: ReactPointerEvent, guestId: string) => void;
  sessionGuestId: string | null;
  overSeat: string | null;
  ghostRef: RefObject<HTMLDivElement | null>;
  ignoreClick: () => boolean;
} {
  const onDropRef = useRef(onDrop);
  onDropRef.current = onDrop;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const onBlockedRef = useRef(onBlocked);
  onBlockedRef.current = onBlocked;
  const pending = useRef<PendingDrag | null>(null);
  const suppressClick = useRef(false);
  const ghostRef = useRef<HTMLDivElement | null>(null);
  const [sessionGuestId, setSessionGuestId] = useState<string | null>(null);
  const [overSeat, setOverSeat] = useState<string | null>(null);

  const seatAt = (x: number, y: number): string | null => {
    const element = document.elementFromPoint(x, y);
    const seat = element?.closest("[data-seat-id]");
    if (!seat || seat.closest("[data-print-sheet]")) return null;
    return seat.getAttribute("data-seat-id");
  };

  useLayoutEffect(() => {
    const node = ghostRef.current;
    const drag = pending.current;
    if (!sessionGuestId || !node || !drag) return;
    node.style.transform = `translate(${drag.lastX + 14}px, ${drag.lastY + 14}px)`;
  });

  useLayoutEffect(() => {
    if (!enabled && !onBlocked) return;

    let frame = 0;
    const stopScroll = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    };
    const loop = () => {
      const drag = pending.current;
      if (!drag?.active) {
        frame = 0;
        return;
      }
      scrollSeatPane(drag.lastX, drag.lastY);
      frame = requestAnimationFrame(loop);
    };
    const startScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(loop);
    };

    const moveGhost = (x: number, y: number) => {
      const node = ghostRef.current;
      if (!node) return;
      node.style.transform = `translate(${x + 14}px, ${y + 14}px)`;
    };

    const onMove = (event: PointerEvent) => {
      const drag = pending.current;
      if (!drag) return;
      drag.lastX = event.clientX;
      drag.lastY = event.clientY;
      if (!drag.active) {
        const dx = event.clientX - drag.startX;
        const dy = event.clientY - drag.startY;
        if (dx * dx + dy * dy < 25) return;
        if (!enabledRef.current) {
          suppressClick.current = true;
          pending.current = null;
          window.getSelection()?.removeAllRanges();
          onBlockedRef.current?.(event.clientX, event.clientY);
          return;
        }
        drag.active = true;
        setSessionGuestId(drag.guestId);
        startScroll();
      }
      if (!enabledRef.current) return;
      moveGhost(event.clientX, event.clientY);
      const next = seatAt(event.clientX, event.clientY);
      setOverSeat((current) => (current === next ? current : next));
    };

    const finish = (event: PointerEvent) => {
      stopScroll();
      const drag = pending.current;
      pending.current = null;
      if (!drag?.active) {
        setSessionGuestId(null);
        setOverSeat(null);
        return;
      }
      suppressClick.current = true;
      const seatId = seatAt(event.clientX, event.clientY);
      setSessionGuestId(null);
      setOverSeat(null);
      if (seatId) onDropRef.current(drag.guestId, seatId);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    return () => {
      stopScroll();
      pending.current = null;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
    };
  }, [enabled, Boolean(onBlocked)]);

  const begin = useCallback((event: ReactPointerEvent, guestId: string) => {
    if (event.button !== 0) return;
    const asking = !enabledRef.current && Boolean(onBlockedRef.current);
    if (!enabledRef.current && !asking) return;
    const target = event.target;
    if (target instanceof Element && target.closest("input, textarea, select, button, a, [data-no-drag]")) {
      return;
    }
    if (enabledRef.current) event.preventDefault();
    pending.current = {
      guestId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      active: false,
    };
  }, []);

  const ignoreClick = useCallback(() => {
    if (!suppressClick.current) return false;
    suppressClick.current = false;
    return true;
  }, []);

  return { begin, sessionGuestId, overSeat, ghostRef, ignoreClick };
}

function seatScroller(): HTMLElement | null {
  const node = document.querySelector("[data-testid='seating-grid'] [data-seat-scroller]");
  return node instanceof HTMLElement ? node : null;
}

function columnUnderPointer(x: number, y: number): string | null {
  const element = document.elementFromPoint(x, y);
  const label = element?.closest("[data-column-target]");
  if (!(label instanceof HTMLElement) || label.closest("[data-print-sheet]")) return null;
  const column = label.getAttribute("data-column-target");
  return column && /^\d+$/.test(column) ? column : null;
}

/** Edge of the seat pane, or a column name, moves that pane. The card stays in hand. */
function scrollSeatPane(x: number, y: number) {
  const scroller = seatScroller();
  if (!scroller) return;
  const column = columnUnderPointer(x, y);
  if (column) {
    const target = scroller.querySelector(`[data-testid="seat-column"][data-column="${column}"]`);
    if (!(target instanceof HTMLElement)) return;
    const pane = scroller.getBoundingClientRect();
    const box = target.getBoundingClientRect();
    const delta = columnScrollDelta(box.left, box.right, pane.left, pane.right);
    if (delta !== 0) scroller.scrollLeft += Math.max(-28, Math.min(28, delta));
    return;
  }
  const pane = scroller.getBoundingClientRect();
  if (y < pane.top || y > pane.bottom) return;
  const step = edgeScrollStep(x, pane.left, pane.right);
  if (step !== 0) scroller.scrollLeft += step;
}
