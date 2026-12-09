export type EditGesture = "drag" | "change-seat" | "look";

/** A look at the title card never asks. A drag or a seat change asks only when the lock is free. */
export function shouldAskToEdit(editing: boolean, someoneHoldsLock: boolean, gesture: EditGesture): boolean {
  if (gesture === "look" || editing || someoneHoldsLock) return false;
  return true;
}

/** Put the existing name box beside the gesture, and keep it on screen. */
export function placeEditorNameBox(
  x: number,
  y: number,
  boxWidth: number,
  boxHeight: number,
  viewWidth: number,
  viewHeight: number,
): { left: number; top: number } {
  const margin = 8;
  const gap = 12;
  let left = x + gap;
  let top = y + gap;
  if (left + boxWidth > viewWidth - margin) left = x - boxWidth - gap;
  if (top + boxHeight > viewHeight - margin) top = y - boxHeight - gap;
  left = Math.max(margin, Math.min(left, viewWidth - boxWidth - margin));
  top = Math.max(margin, Math.min(top, viewHeight - boxHeight - margin));
  return { left, top };
}
