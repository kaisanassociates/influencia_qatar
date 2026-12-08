/** Seats left for display. `low` triggers the urgency message once fewer than 20% of seats remain. */
export function seatsInfo(capacity: number, confirmed: number) {
  const cap = Math.max(0, Math.floor(capacity)), taken = Math.max(0, Math.floor(confirmed));
  const remaining = Math.max(0, cap - taken);
  return { remaining, soldOut: cap > 0 && remaining === 0, low: cap > 0 && remaining > 0 && remaining / cap < 0.2 };
}
export type SeatsInfo = ReturnType<typeof seatsInfo>;
