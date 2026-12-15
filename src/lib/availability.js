// Helpers for interpreting station availability into UI states.

/**
 * Rental-model availability. Users care about two things:
 *  - can I GRAB a charged bank here?  (availableBatteries)
 *  - can I RETURN my bank here?       (emptySlots)
 */
export function getBatteryStatus(count) {
  if (count <= 0) return { level: "empty", label: "None available" };
  if (count <= 2) return { level: "low", label: `${count} available` };
  return { level: "good", label: `${count} available` };
}

export function getReturnStatus(emptySlots) {
  if (emptySlots <= 0) return { level: "empty", label: "No return slots" };
  if (emptySlots <= 1) return { level: "low", label: `${emptySlots} return slot` };
  return { level: "good", label: `${emptySlots} return slots` };
}

// Maps a level to brand color classes (kept in one place for consistency).
export const STATUS_STYLES = {
  good: {
    dot: "bg-brand-green",
    text: "text-brand-green",
    chip: "bg-brand-green/15 text-brand-green",
  },
  low: {
    dot: "bg-warning",
    text: "text-warning",
    chip: "bg-warning/15 text-warning",
  },
  empty: {
    dot: "bg-muted",
    text: "text-muted",
    chip: "bg-raised text-muted",
  },
};
