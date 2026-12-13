export type GenEmployee = {id: string; full_name: string; max_weekly_hours: number; availability: string[]};
export type GenShift = {id: string; name: string; start_time: string; end_time: string; required_staff: number};
export type Entry = {employee_id: string; day: number; shift_id: string};
export type Gap = {day: number; shift_id: string; missing: number};

export const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const MAX_DAYS_PER_WEEK = 5;      // every person gets at least 2 days off
const MAX_CONSECUTIVE_DAYS = 5;
const MIN_REST_MINUTES = 10 * 60; // at least 10 hours between shifts

function mins(t: string) {
  const [h, m] = t.split(":");
  return Number(h) * 60 + Number(m);
}

export function shiftSpanMinutes(s: GenShift) {
  const a = mins(s.start_time), b = mins(s.end_time);
  return b > a ? b - a : b + 1440 - a;
}

// Paid hours: span minus a 30 minute break for shifts of 6 hours or more.
export function shiftHours(s: GenShift) {
  const span = shiftSpanMinutes(s);
  return (span >= 360 ? span - 30 : span) / 60;
}

// Rule-based weekly roster. Fills each shift for each day from the available
// people who have the fewest hours so far, preferring to keep someone on the
// same shift as the day before.
export function generateSchedule(employees: GenEmployee[], shifts: GenShift[]) {
  const ordered = [...shifts].sort((a, b) => mins(a.start_time) - mins(b.start_time));
  const entries: Entry[] = [];
  const gaps: Gap[] = [];
  const hours = new Map<string, number>();
  const days = new Map<string, number>();
  const streak = new Map<string, number>();
  // last shift worked, by employee and day
  const worked = new Map<string, Map<number, GenShift>>();
  employees.forEach(e => { hours.set(e.id, 0); days.set(e.id, 0); streak.set(e.id, 0); worked.set(e.id, new Map()); });

  for (let d = 0; d < 7; d++) {
    const today = new Set<string>();
    for (const sh of ordered) {
      const need = sh.required_staff;
      const h = shiftHours(sh);
      const start = d * 1440 + mins(sh.start_time);
      const candidates = employees.filter(e => {
        if (today.has(e.id)) return false;
        if (!e.availability.includes(DAY_NAMES[d])) return false;
        if ((days.get(e.id) || 0) >= MAX_DAYS_PER_WEEK) return false;
        if ((hours.get(e.id) || 0) + h > e.max_weekly_hours) return false;
        const prev = worked.get(e.id)!.get(d - 1);
        if (prev) {
          if ((streak.get(e.id) || 0) >= MAX_CONSECUTIVE_DAYS) return false;
          const prevEnd = (d - 1) * 1440 + mins(prev.start_time) + shiftSpanMinutes(prev);
          if (start - prevEnd < MIN_REST_MINUTES) return false;
        }
        return true;
      });
      candidates.sort((a, b) => {
        const score = (e: GenEmployee) => {
          const prev = worked.get(e.id)!.get(d - 1);
          const keep = prev && prev.id === sh.id ? -5 : 0;
          return (days.get(e.id) || 0) * 10 + (hours.get(e.id) || 0) * 0.1 + keep;
        };
        return score(a) - score(b);
      });
      const chosen = candidates.slice(0, need);
      for (const e of chosen) {
        today.add(e.id);
        entries.push({employee_id: e.id, day: d, shift_id: sh.id});
        hours.set(e.id, (hours.get(e.id) || 0) + h);
        days.set(e.id, (days.get(e.id) || 0) + 1);
        worked.get(e.id)!.set(d, sh);
      }
      if (chosen.length < need) gaps.push({day: d, shift_id: sh.id, missing: need - chosen.length});
    }
    // update consecutive-day streaks at end of day
    for (const e of employees) {
      streak.set(e.id, today.has(e.id) ? (streak.get(e.id) || 0) + 1 : 0);
    }
  }
  return {entries, gaps, hours};
}

export function addDays(iso: string, n: number) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Next Monday on or after today.
export function nextMonday() {
  const d = new Date();
  const day = d.getUTCDay(); // 0 = Sunday
  const add = day === 1 ? 0 : (8 - day) % 7 || 7;
  d.setUTCDate(d.getUTCDate() + add);
  return d.toISOString().slice(0, 10);
}
