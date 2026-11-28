/**
 * Daily streak (SPEC §12.4, §17.5): consecutive days with at least one counted action.
 * - Today not done yet does not break the streak; it is still alive from yesterday.
 * - Weekly freeze: one missed day per week (Monday–Sunday) is covered and keeps the streak alive.
 *   A frozen day does not add to the count. Derived from the activity history alone, nothing stored.
 */

/** Monday of the day's week, "YYYY-MM-DD". */
function weekOf(d: Date): string {
  const monday = new Date(d);
  monday.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return monday.toISOString().slice(0, 10);
}

export function computeStreak(
  activity: Record<string, number>,
  today: string,
  { freeze = true }: { freeze?: boolean } = {},
): { days: number; doneToday: boolean; frozen: string[] } {
  const doneToday = (activity[today] ?? 0) > 0;
  let days = 0;
  const frozen: string[] = [];
  const usedWeeks = new Set<string>();
  const d = new Date(`${today}T12:00:00Z`);
  if (!doneToday) d.setUTCDate(d.getUTCDate() - 1);
  for (;;) {
    const key = d.toISOString().slice(0, 10);
    if ((activity[key] ?? 0) > 0) days++;
    else if (freeze && days > 0 && !usedWeeks.has(weekOf(d))) {
      // Only a gap inside a streak is frozen: the day before it must have been played.
      usedWeeks.add(weekOf(d));
      frozen.push(key);
    } else break;
    d.setUTCDate(d.getUTCDate() - 1);
  }
  // A freeze right before the start of the streak protects nothing.
  while (frozen.length && frozen[frozen.length - 1] < firstPlayed(activity, today, frozen)) frozen.pop();
  return { days, doneToday, frozen };
}

/** Earliest played day of the current run (helper for trimming a useless freeze at the start). */
function firstPlayed(activity: Record<string, number>, today: string, frozen: string[]): string {
  let first = today;
  const d = new Date(`${today}T12:00:00Z`);
  for (let i = 0; i < 3660; i++) {
    const key = d.toISOString().slice(0, 10);
    if ((activity[key] ?? 0) > 0) first = key;
    else if (!frozen.includes(key) && key !== today) break;
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return first;
}
