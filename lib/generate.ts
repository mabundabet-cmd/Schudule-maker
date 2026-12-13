export type GenEmployee = {id: string; full_name: string; max_weekly_hours: number; availability: string[]};
export type GenShift = {id: string; name: string; start_time: string; end_time: string; required_staff: number};
export type Entry = {employee_id: string; day: number; shift_id: string};
export type Gap = {day: number; shift_id: string; missing: number};

export const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const MAX_DAYS_PER_WEEK = 5;      // every person gets at least 2 days off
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

// Weekend days are filled first, then Friday, then Monday to Thursday, so the
// weekend is always staffed. Each day is filled from the people with the fewest
// days so far, preferring people who have not yet worked a weekend day and
// people who have worked the fewest of that particular shift (mixed shifts).
const DAY_ORDER = [5, 6, 4, 0, 1, 2, 3];

export function generateSchedule(employees: GenEmployee[], shifts: GenShift[], weekStart?: string) {
  const ordered = [...shifts].sort((a, b) => mins(a.start_time) - mins(b.start_time));
  const entries: Entry[] = [];
  const gaps: Gap[] = [];
  const hours = new Map<string, number>();
  const days = new Map<string, number>();
  const weekendDays = new Map<string, number>();
  const shiftCount = new Map<string, Map<string, number>>();
  const worked = new Map<string, Map<number, GenShift>>();

  // Rotate the order each week so different people get the first pick.
  const seed = weekStart ? Math.floor(Date.parse(weekStart) / (7 * 86400000)) : 0;
  const staff = employees.length ? [...employees.slice(seed % employees.length), ...employees.slice(0, seed % employees.length)] : [];
  staff.forEach(e => { hours.set(e.id, 0); days.set(e.id, 0); weekendDays.set(e.id, 0); shiftCount.set(e.id, new Map()); worked.set(e.id, new Map()); });

  const perDay = ordered.reduce((a, s) => a + s.required_staff, 0);
  const avgHours = ordered.length ? ordered.reduce((a, s) => a + shiftHours(s), 0) / ordered.length : 8;
  const capacity = staff.reduce((a, e) => {
    const availDays = DAY_NAMES.filter(d => e.availability.includes(d)).length;
    return a + Math.max(0, Math.min(MAX_DAYS_PER_WEEK, availDays, Math.floor(e.max_weekly_hours / (avgHours || 8))));
  }, 0);
  // If there is not enough staff for every day, share the shortage evenly
  // (weekend gets any extra person) instead of emptying the weekend.
  const dayCap: number[] = Array(7).fill(perDay);
  if (perDay * 7 > capacity) {
    const base = Math.floor(capacity / 7), extra = capacity % 7;
    DAY_ORDER.forEach((d, i) => { dayCap[d] = base + (i < extra ? 1 : 0); });
  }

  const restOk = (e: GenEmployee, d: number, sh: GenShift) => {
    const w = worked.get(e.id)!;
    const start = d * 1440 + mins(sh.start_time);
    const end = start + shiftSpanMinutes(sh);
    const prev = w.get(d - 1);
    if (prev && start - ((d - 1) * 1440 + mins(prev.start_time) + shiftSpanMinutes(prev)) < MIN_REST_MINUTES) return false;
    const next = w.get(d + 1);
    if (next && (d + 1) * 1440 + mins(next.start_time) - end < MIN_REST_MINUTES) return false;
    return true;
  };

  for (const d of DAY_ORDER) {
    const today = new Set<string>();
    const remaining = new Map(ordered.map(s => [s.id, s.required_staff]));
    const stuck = new Set<string>();
    let assigned = 0;
    const weekend = d >= 5;
    while (assigned < dayCap[d]) {
      // the open shift with the most people still needed
      const open = ordered.filter(s => !stuck.has(s.id) && (remaining.get(s.id) || 0) > 0)
        .sort((a, b) => (remaining.get(b.id)! - remaining.get(a.id)!) || (mins(a.start_time) - mins(b.start_time)));
      if (!open.length) break;
      const sh = open[0];
      const h = shiftHours(sh);
      const candidates = staff.filter(e =>
        !today.has(e.id) &&
        e.availability.includes(DAY_NAMES[d]) &&
        (days.get(e.id) || 0) < MAX_DAYS_PER_WEEK &&
        (hours.get(e.id) || 0) + h <= e.max_weekly_hours &&
        restOk(e, d, sh));
      if (!candidates.length) { stuck.add(sh.id); continue; }
      const score = (e: GenEmployee) =>
        (days.get(e.id) || 0) * 10 +
        (hours.get(e.id) || 0) * 0.1 +
        (shiftCount.get(e.id)!.get(sh.id) || 0) * 4 +
        (weekend && (weekendDays.get(e.id) || 0) > 0 ? 30 : 0);
      candidates.sort((a, b) => score(a) - score(b));
      const e = candidates[0];
      today.add(e.id);
      entries.push({employee_id: e.id, day: d, shift_id: sh.id});
      hours.set(e.id, (hours.get(e.id) || 0) + h);
      days.set(e.id, (days.get(e.id) || 0) + 1);
      if (weekend) weekendDays.set(e.id, (weekendDays.get(e.id) || 0) + 1);
      const sc = shiftCount.get(e.id)!; sc.set(sh.id, (sc.get(sh.id) || 0) + 1);
      worked.get(e.id)!.set(d, sh);
      remaining.set(sh.id, remaining.get(sh.id)! - 1);
      assigned++;
    }
    for (const sh of ordered) {
      const left = remaining.get(sh.id) || 0;
      if (left > 0) gaps.push({day: d, shift_id: sh.id, missing: left});
    }
  }
  gaps.sort((a, b) => a.day - b.day);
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
