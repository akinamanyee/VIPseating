export const SEAT_EDGE_PX = 56;

/**
 * Pixels to add to the seat pane's scrollLeft while a card is held.
 * Negative moves toward the left edge. Zero when the pointer is in the middle
 * or outside the small margin around the pane.
 */
export function edgeScrollStep(pointerX: number, left: number, right: number): number {
  const width = right - left;
  if (width <= 0) return 0;
  const edge = Math.min(SEAT_EDGE_PX, width / 3);
  const margin = 24;
  if (pointerX < left - margin || pointerX > right + margin) return 0;
  if (pointerX <= left + edge) {
    const distance = Math.max(0, pointerX - left);
    const closeness = 1 - distance / edge;
    return -Math.max(8, Math.round(closeness * 24));
  }
  if (pointerX >= right - edge) {
    const distance = Math.max(0, right - pointerX);
    const closeness = 1 - distance / edge;
    return Math.max(8, Math.round(closeness * 24));
  }
  return 0;
}

/** How far to move scrollLeft so this column sits inside the pane. Zero when it already does. */
export function columnScrollDelta(
  columnLeft: number,
  columnRight: number,
  paneLeft: number,
  paneRight: number,
): number {
  const columnWidth = columnRight - columnLeft;
  const paneWidth = paneRight - paneLeft;
  if (columnWidth <= 0 || paneWidth <= 0) return 0;
  if (columnLeft >= paneLeft && columnRight <= paneRight) return 0;
  if (columnWidth >= paneWidth) return columnLeft - paneLeft;
  if (columnLeft < paneLeft) return columnLeft - paneLeft;
  return columnRight - paneRight;
}
