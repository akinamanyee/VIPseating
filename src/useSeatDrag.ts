import { useCallback, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";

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
): {
  begin: (event: ReactPointerEvent, guestId: string) => void;
  sessionGuestId: string | null;
  overSeat: string | null;
  ghostRef: RefObject<HTMLDivElement | null>;
  ignoreClick: () => boolean;
} {
  const onDropRef = useRef(onDrop);
  onDropRef.current = onDrop;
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
    if (!enabled) return;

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
        drag.active = true;
        setSessionGuestId(drag.guestId);
      }
      moveGhost(event.clientX, event.clientY);
      const next = seatAt(event.clientX, event.clientY);
      setOverSeat((current) => (current === next ? current : next));
    };

    const finish = (event: PointerEvent) => {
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
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
    };
  }, [enabled]);

  const begin = useCallback((event: ReactPointerEvent, guestId: string) => {
    if (!enabled || event.button !== 0) return;
    const target = event.target;
    if (target instanceof Element && target.closest("input, textarea, select, button, a, [data-no-drag]")) {
      return;
    }
    event.preventDefault();
    pending.current = {
      guestId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      active: false,
    };
  }, [enabled]);

  const ignoreClick = useCallback(() => {
    if (!suppressClick.current) return false;
    suppressClick.current = false;
    return true;
  }, []);

  return { begin, sessionGuestId, overSeat, ghostRef, ignoreClick };
}
