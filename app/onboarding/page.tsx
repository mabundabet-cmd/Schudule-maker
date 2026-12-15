"use client";
import {useEffect, useState} from "react";
import {createClient} from "@/lib/supabase/client";
import {getActiveStore} from "@/lib/store";

type Shift = {name: string; start: string; end: string};

export default function Onboarding() {
  const db = createClient();
  const [company, setCompany] = useState("");
  const [store, setStore] = useState("");
  const [positions, setPositions] = useState("Manager\nSupervisor\nCrew");
  const [shifts, setShifts] = useState<Shift[]>([
    {name: "Morning", start: "06:00", end: "14:30"},
    {name: "Afternoon", start: "14:30", end: "23:00"},
    {name: "Night", start: "22:00", end: "06:30"},
  ]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const [adding, setAdding] = useState(false);

  useEffect(() => {
    (async () => {
      const isNew = new URLSearchParams(location.search).get("new") === "1";
      const current = await getActiveStore(db);
      if (!current) return;
      if (!isNew) { location.href = "/dashboard"; return; }
      // Adding another store: copy company, positions and shifts from the current store.
      setAdding(true);
      setCompany(current.company_name);
      const [p, t] = await Promise.all([
        db.from("positions").select("name").eq("store_id", current.id).order("sort_order"),
        db.from("shift_templates").select("name,start_time,end_time").eq("store_id", current.id).order("start_time"),
      ]);
      if (p.data && p.data.length) setPositions(p.data.map((x: any) => x.name).join("\n"));
      if (t.data && t.data.length) setShifts(t.data.map((x: any) => ({name: x.name, start: String(x.start_time).slice(0, 5), end: String(x.end_time).slice(0, 5)})));
    })();
  }, []);

  function setShift(i: number, patch: Partial<Shift>) {
    setShifts(v => v.map((s, j) => j === i ? {...s, ...patch} : s));
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    const list = positions.split("\n").map(x => x.trim()).filter(Boolean);
    if (!list.length) { setMsg("Add at least one position."); return; }
    if (new Set(list.map(x => x.toLowerCase())).size !== list.length) { setMsg("Position names must be unique."); return; }
    const cleanShifts = shifts.filter(s => s.name.trim() && s.start && s.end);
    if (!cleanShifts.length) { setMsg("Add at least one shift."); return; }
    if (cleanShifts.some(s => s.start === s.end)) { setMsg("A shift cannot start and end at the same time. For overnight shifts, choose an earlier end time."); return; }
    setBusy(true);
    const {data: newId, error} = await db.rpc("create_workspace", {
      p_company: company,
      p_store: store,
      p_positions: list,
      p_shifts: cleanShifts.map(s => ({name: s.name.trim(), start: s.start, end: s.end})),
    });
    setBusy(false);
    if (error) { setMsg(error.message); return; }
    location.href = newId ? `/dashboard?s=${newId}` : "/dashboard";
  }

  return <>
    <header className="header"><div className="headerinner"><h1>{adding ? "Add another store" : "Set up your workspace"}</h1></div></header>
    <main className="shell">
      <form onSubmit={create}>
        <section className="card">
          <h2>{adding ? "New store" : "Your company"}</h2>
          <label>Company name</label>
          <input required minLength={2} value={company} readOnly={adding} onChange={e => setCompany(e.target.value)} placeholder="e.g. Sunrise Foods" />
          <label>Store or branch name</label>
          <input required minLength={2} value={store} onChange={e => setStore(e.target.value)} placeholder="e.g. Main Street" />
        </section>
        <section className="card">
          <h2>Positions</h2>
          <p className="muted">One position per line. Use the job titles your staff have.</p>
          <textarea rows={6} value={positions} onChange={e => setPositions(e.target.value)} style={{width: "100%", padding: 10, borderRadius: 8, border: "1px solid #cbd0d6", font: "inherit"}} />
        </section>
        <section className="card">
          <h2>Shift times</h2>
          <p className="muted">Add the shifts you use. A shift can end after midnight.</p>
          {shifts.map((s, i) => <div key={i} style={{marginBottom: 12}}>
            <input value={s.name} onChange={e => setShift(i, {name: e.target.value})} placeholder="Shift name" />
            <div className="row" style={{display: "flex", gap: 8}}>
              <input type="time" value={s.start} onChange={e => setShift(i, {start: e.target.value})} />
              <input type="time" value={s.end} onChange={e => setShift(i, {end: e.target.value})} />
              <button type="button" className="secondary" onClick={() => setShifts(v => v.filter((_, j) => j !== i))}>Remove</button>
            </div>
          </div>)}
          <button type="button" className="secondary" onClick={() => setShifts(v => [...v, {name: "", start: "09:00", end: "17:00"}])}>Add shift</button>
        </section>
        <button disabled={busy}>{busy ? "Creating..." : adding ? "Create store" : "Create workspace"}</button>
        <p className="error">{msg}</p>
      </form>
    </main>
  </>;
}
