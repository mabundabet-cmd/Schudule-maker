"use client";
import {useEffect, useState} from "react";
import {createClient} from "@/lib/supabase/client";
import {getActiveStore, type ActiveStore} from "@/lib/store";
import {DAY_NAMES, addDays, generateSchedule, nextMonday, shiftHours, type Entry, type Gap, type GenEmployee, type GenShift} from "@/lib/generate";

type Emp = GenEmployee & {position: string};

export default function SchedulePage() {
  const db = createClient();
  const [store, setStore] = useState<ActiveStore | null>(null);
  const [emps, setEmps] = useState<Emp[]>([]);
  const [shifts, setShifts] = useState<GenShift[]>([]);
  const [week, setWeek] = useState(nextMonday());
  const [entries, setEntries] = useState<Entry[]>([]);
  const [gaps, setGaps] = useState<Gap[]>([]);
  const [saved, setSaved] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const s = await getActiveStore(db, new URLSearchParams(location.search).get("s"));
      if (!s) { location.href = "/onboarding"; return; }
      setStore(s);
      const [e, t] = await Promise.all([
        db.from("employees").select("id,full_name,position,max_weekly_hours,availability").eq("store_id", s.id).eq("is_active", true).order("full_name"),
        db.from("shift_templates").select("id,name,start_time,end_time,required_staff").eq("store_id", s.id).order("start_time"),
      ]);
      setEmps((e.data || []) as Emp[]);
      setShifts(((t.data || []) as GenShift[]).map(x => ({...x, start_time: String(x.start_time).slice(0, 5), end_time: String(x.end_time).slice(0, 5)})));
    })();
  }, []);

  useEffect(() => { if (store) loadSaved(store.id, week); }, [store, week]);

  async function loadSaved(storeId: string, w: string) {
    setGaps([]); setSaved(false);
    const {data: sc} = await db.from("schedules").select("id").eq("store_id", storeId).eq("week_start", w).maybeSingle();
    if (!sc) { setEntries([]); return; }
    const {data} = await db.from("schedule_entries").select("employee_id,shift_id,work_date").eq("schedule_id", sc.id);
    setEntries((data || []).map((r: any) => ({employee_id: r.employee_id, shift_id: r.shift_id, day: Math.round((Date.parse(r.work_date) - Date.parse(w)) / 86400000)})));
    setSaved(true);
  }

  async function setRequired(id: string, n: number) {
    const v = Math.max(0, Math.min(200, n || 0));
    setShifts(list => list.map(s => s.id === id ? {...s, required_staff: v} : s));
    const {error} = await db.from("shift_templates").update({required_staff: v}).eq("id", id);
    if (error) setMsg(error.message);
  }

  async function generate() {
    if (!store) return;
    setMsg("");
    if (!emps.length) { setMsg("Add employees first."); return; }
    if (!shifts.length) { setMsg("This store has no shift times."); return; }
    setBusy(true);
    const r = generateSchedule(emps, shifts, week);
    const {data: old} = await db.from("schedules").select("id").eq("store_id", store.id).eq("week_start", week).maybeSingle();
    if (old) await db.from("schedules").delete().eq("id", old.id);
    const {data: sc, error} = await db.from("schedules").insert({store_id: store.id, week_start: week}).select("id").single();
    if (error || !sc) { setBusy(false); setMsg(error?.message || "Could not save the schedule."); return; }
    const rows = r.entries.map(x => ({schedule_id: sc.id, store_id: store.id, employee_id: x.employee_id, shift_id: x.shift_id, work_date: addDays(week, x.day)}));
    if (rows.length) {
      const {error: e2} = await db.from("schedule_entries").insert(rows);
      if (e2) { setBusy(false); setMsg(e2.message); return; }
    }
    setEntries(r.entries); setGaps(r.gaps); setSaved(true); setBusy(false);
    setMsg(r.gaps.length ? "Schedule created, but some shifts are short of staff (see below)." : "Schedule created.");
  }

  const shiftById = new Map(shifts.map(s => [s.id, s]));
  const cell = (empId: string, d: number) => entries.find(x => x.employee_id === empId && x.day === d);
  const weekHours = (empId: string) => entries.filter(x => x.employee_id === empId).reduce((a, x) => a + (shiftById.get(x.shift_id) ? shiftHours(shiftById.get(x.shift_id)!) : 0), 0);

  return <>
    <header className="header"><div className="headerinner"><h1>Schedule{store ? ` - ${store.name}` : ""}</h1><a href={store ? `/dashboard?s=${store.id}` : "/dashboard"} style={{color: "white"}}>Dashboard</a></div></header>
    <main className="shell">
      <section className="card noprint">
        <h2>People needed per shift</h2>
        <p className="muted">How many people must work each shift, every day.</p>
        {shifts.map(s => <div key={s.id} style={{display: "flex", alignItems: "center", gap: 10, marginBottom: 6}}>
          <span style={{flex: 1}}>{s.name} <span className="muted">{s.start_time}-{s.end_time}</span></span>
          <input type="number" min={0} max={200} style={{width: 80, margin: 0}} value={s.required_staff} onChange={e => setRequired(s.id, +e.target.value)} />
        </div>)}
        <label>Week starting (Monday)</label>
        <input type="date" value={week} onChange={e => e.target.value && setWeek(e.target.value)} />
        <button onClick={generate} disabled={busy}>{busy ? "Creating..." : saved ? "Create again" : "Create schedule"}</button>
        <p className="muted">{msg}</p>
        <p className="muted">{emps.length} active employees. Rules used: every person gets 2 days off in a row, shifts only move forward (Morning, then Afternoon, then Night) so people can rest, weekends are always staffed, only available days, max weekly hours, 10 hours rest between shifts, one shift per day.</p>
      </section>
      {gaps.length > 0 && <section className="card noprint">
        <h3>Short of staff</h3>
        {gaps.map((g, i) => <p key={i} className="error" style={{margin: "4px 0"}}>{DAY_NAMES[g.day]} {shiftById.get(g.shift_id)?.name}: need {g.missing} more</p>)}
        <p className="muted">Add more employees, raise their maximum hours or availability, or lower the people needed.</p>
      </section>}
      {entries.length > 0 && <section className="card">
        <div className="noprint" style={{display: "flex", justifyContent: "space-between"}}><h2>Week of {week}</h2><button className="secondary" onClick={() => window.print()}>Print / Save PDF</button></div>
        <div style={{overflowX: "auto"}}><table>
          <thead><tr><th>Name</th>{DAY_NAMES.map((d, i) => <th key={d}>{d}<br /><span className="muted">{addDays(week, i).slice(5)}</span></th>)}<th>Hours</th></tr></thead>
          <tbody>{emps.map(e => <tr key={e.id}>
            <td>{e.full_name}<br /><span className="muted">{e.position}</span></td>
            {DAY_NAMES.map((d, i) => {
              const c = cell(e.id, i); const sh = c ? shiftById.get(c.shift_id) : null;
              return <td key={d} style={{whiteSpace: "nowrap"}}>{sh ? <>{sh.start_time}-{sh.end_time}<br /><span className="muted">{sh.name}</span></> : <span className="muted">FREE</span>}</td>;
            })}
            <td>{weekHours(e.id).toFixed(1)}</td>
          </tr>)}</tbody>
        </table></div>
      </section>}
    </main>
  </>;
}
