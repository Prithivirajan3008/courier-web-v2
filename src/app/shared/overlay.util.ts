export interface PanelPos {
  top: number | null;
  bottom: number | null;
  left: number;
  width: number;
}

/**
 * Positions a `position: fixed` popup next to its trigger. It opens below the trigger, flips above
 * when there is no room, and is kept inside the screen (important on phones).
 */
export function placePanel(trigger: HTMLElement, estHeight: number, preferredWidth?: number): PanelPos {
  const r = trigger.getBoundingClientRect();
  const margin = 8;
  const width = Math.min(preferredWidth ?? Math.max(r.width, 180), window.innerWidth - margin * 2);
  const left = Math.max(margin, Math.min(r.left, window.innerWidth - width - margin));
  const below = window.innerHeight - r.bottom;
  const flip = below < estHeight + margin && r.top > below;
  return flip
    ? { top: null, bottom: window.innerHeight - r.top + 6, left, width }
    : { top: r.bottom + 6, bottom: null, left, width };
}
