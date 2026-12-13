export type GenEmployee = {id: string; full_name: string; max_weekly_hours: number; availability: string[]};
export type GenShift = {id: string; name: string; start_time: string; end_time: string; required_staff: number};
export type Entry = {employee_id: string; day: number; shift_id: string};
export type Gap = {day: number; shift_id: string; missing: number};

export const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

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

// How it works
// 1. Every person gets two days off IN A ROW. The pairs are spread over the
//    week (Mon-Tue, Tue-Wed, Wed-Thu, Thu-Fri, Fri-Sat) so the weekend always
//    has people, and they rotate to different people each week.
// 2. After the days off, a person's working days start again. Within those
//    working days the shifts only move forward: Morning, then Afternoon, then
//    Night. Nobody goes from a late shift back to an early one.
// 3. 10 hours rest between shifts, max weekly hours, one shift a day.
const OFF_PAIR_STARTS = [0, 1, 2, 3, 4];
const PATTERNS = [[0, 0, 1, 1, 2], [0, 1, 1, 2, 2], [0, 0, 1, 2, 2]];

export function generateSchedule(employees: GenEmployee[], shifts: GenShift[], weekStart?: string) {
  const ordered = [...shifts].sort((a, b) => mins(a.start_time) - mins(b.start_time));
  const idxOf = new Map(ordered.map((s, i) => [s.id, i]));
  const entries: Entry[] = [];
  const gaps: Gap[] = [];
  const hours = new Map<string, number>();
  const days = new Map<string, number>();
  const worked = new Map<string, Map<number, GenShift>>();

  // Rotate the order each week so different people get different days off.
  const seed = weekStart ? Math.floor(Date.parse(weekStart) / (7 * 86400000)) : 0;
  const staff = employees.length ? [...employees.slice(seed % employees.length), ...employees.slice(0, seed % employees.length)] : [];

  // Each person's two days off in a row, and where their working block starts.
  const offStart = new Map<string, number>();
  staff.forEach((e, i) => {
    let start = OFF_PAIR_STARTS[i % OFF_PAIR_STARTS.length];
    // if the person is already unavailable two days in a row, use those as the days off
    for (let d = 0; d < 6; d++) {
      if (!e.availability.includes(DAY_NAMES[d]) && !e.availability.includes(DAY_NAMES[d + 1])) { start = d; break; }
    }
    offStart.set(e.id, start);
    hours.set(e.id, 0); days.set(e.id, 0); worked.set(e.id, new Map());
  });
  const isOff = (e: GenEmployee, d: number) => { const s = offStart.get(e.id)!; return d === s || d === s + 1; };
  // position inside the working block that starts right after the days off
  const pos = (e: GenEmployee, d: number) => (d - (offStart.get(e.id)! + 2) + 14) % 7;
  const target = (e: GenEmployee, p: number) => PATTERNS[staff.indexOf(e) % PATTERNS.length][Math.min(4, p)];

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
  // shifts only move forward inside the working block
  const forwardOk = (e: GenEmployee, d: number, k: number) => {
    for (const [d2, sh2] of worked.get(e.id)!) {
      const k2 = idxOf.get(sh2.id)!;
      if (pos(e, d2) < pos(e, d) && k2 > k) return false;
      if (pos(e, d2) > pos(e, d) && k2 < k) return false;
    }
    return true;
  };

  for (let d = 0; d < 7; d++) {
    const today = new Set<string>();
    const remaining = new Map(ordered.map(s => [s.id, s.required_staff]));
    const stuck = new Set<string>();
    while (true) {
      const open = ordered.filter(s => !stuck.has(s.id) && (remaining.get(s.id) || 0) > 0)
        .sort((a, b) => (remaining.get(b.id)! - remaining.get(a.id)!) || (mins(a.start_time) - mins(b.start_time)));
      if (!open.length) break;
      const sh = open[0];
      const k = idxOf.get(sh.id)!;
      const h = shiftHours(sh);
      const candidates = staff.filter(e =>
        !today.has(e.id) &&
        !isOff(e, d) &&
        e.availability.includes(DAY_NAMES[d]) &&
        (hours.get(e.id) || 0) + h <= e.max_weekly_hours &&
        restOk(e, d, sh) &&
        forwardOk(e, d, k));
      if (!candidates.length) { stuck.add(sh.id); continue; }
      const score = (e: GenEmployee) =>
        (days.get(e.id) || 0) * 10 + (hours.get(e.id) || 0) * 0.1 +
        Math.abs(k - target(e, pos(e, d))) * 6;
      candidates.sort((a, b) => score(a) - score(b));
      const e = candidates[0];
      today.add(e.id);
      entries.push({employee_id: e.id, day: d, shift_id: sh.id});
      hours.set(e.id, (hours.get(e.id) || 0) + h);
      days.set(e.id, (days.get(e.id) || 0) + 1);
      worked.get(e.id)!.set(d, sh);
      remaining.set(sh.id, remaining.get(sh.id)! - 1);
    }
    for (const sh of ordered) {
      const left = remaining.get(sh.id) || 0;
      if (left > 0) gaps.push({day: d, shift_id: sh.id, missing: left});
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
