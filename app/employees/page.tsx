"use client";
import {useEffect, useState} from "react";
import {createClient} from "@/lib/supabase/client";
import {getActiveStore, type ActiveStore} from "@/lib/store";

type Emp = {id: string; full_name: string; position: string; max_weekly_hours: number; availability: string[]; is_active: boolean; whatsapp_phone?: string|null};
const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function Employees() {
  const db = createClient();
  const [store, setStore] = useState<ActiveStore | null>(null);
  const [roles, setRoles] = useState<string[]>([]);
  const [rows, setRows] = useState<Emp[]>([]);
  const [name, setName] = useState("");\n  const [whatsappPhone, setWhatsappPhone] = useState("");
  const [role, setRole] = useState("");
  const [hours, setHours] = useState(40);
  const [avail, setAvail] = useState<string[]>(days);
  const [msg, setMsg] = useState("");
  const [bulk, setBulk] = useState("");
  const [newRole, setNewRole] = useState("");

  async function load(storeId: string) {
    const {data, error} = await db.from("employees").select("*").eq("store_id", storeId).order("full_name");
    if (error) setMsg(error.message); else setRows(data || []);
  }

  useEffect(() => {
    (async () => {
      const s = await getActiveStore(db, new URLSearchParams(location.search).get("s"));
      if (!s) { location.href = "/onboarding"; return; }
      setStore(s);
      const {data} = await db.from("positions").select("name").eq("store_id", s.id).order("sort_order");
      const names = (data || []).map((p: {name: string}) => p.name);
      setRoles(names);
      setRole(names[0] || "");
      load(s.id);
    })();
  }, []);

  async function addPosition() {
    if (!store || !newRole.trim()) return;
    const clean = newRole.trim();
    if (roles.some(r => r.toLowerCase() === clean.toLowerCase())) { setMsg("That position already exists."); return; }
    const {error} = await db.from("positions").insert({store_id: store.id, name: clean, sort_order: roles.length});
    if (error) setMsg(error.message); else { setRoles(v => [...v, clean]); setNewRole(""); setMsg("Position added."); }
  }

  async function changePosition(id: string, position: string) {
    const {error} = await db.from("employees").update({position}).eq("id", id);
    if (error) setMsg(error.message); else { setRows(v => v.map(x => x.id === id ? {...x, position} : x)); setMsg("Employee position updated."); }
  }

  async function changeHours(id: string, value: number) {
    const max_weekly_hours = Math.max(1, Math.min(70, value || 1));
    const {error} = await db.from("employees").update({max_weekly_hours}).eq("id", id);
    if (error) setMsg(error.message); else { setRows(v => v.map(x => x.id === id ? {...x, max_weekly_hours} : x)); setMsg("Weekly hours updated."); }
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!store) return;
    const {data: {user}} = await db.auth.getUser();
    if (!user) { setMsg("Please sign in again."); return; }
    const {error} = await db.from("employees").insert({
      user_id: user.id, store_id: store.id, full_name: name.trim(), position: role,
      max_weekly_hours: hours, availability: avail, whatsapp_phone: whatsappPhone.trim() || null, is_active: true,
    });
    if (error) setMsg(error.message); else { setName(""); setWhatsappPhone(""); setMsg("Employee saved."); load(store.id); }
  }

  async function addBulk() {
    if (!store) return;
    const {data: {user}} = await db.auth.getUser();
    if (!user) { setMsg("Please sign in again."); return; }
    const out: any[] = [];
    const bad: string[] = [];
    for (const line of bulk.split("\n").map(l => l.trim()).filter(Boolean)) {
      const [n, p] = line.split(",").map(x => x.trim());
      const pos = roles.find(r => r.toLowerCase() === (p || "").toLowerCase()) || (p ? "" : roles[0]);
      if (!n || !pos) { bad.push(line); continue; }
      out.push({user_id: user.id, store_id: store.id, full_name: n, position: pos, max_weekly_hours: 40, availability: days, is_active: true});
    }
    if (bad.length) { setMsg("Check these lines (name, then a position from your list): " + bad.slice(0, 3).join(" | ")); return; }
    if (!out.length) return;
    const {error} = await db.from("employees").insert(out);
    if (error) setMsg(error.message); else { setBulk(""); setMsg(out.length + " employees added."); load(store.id); }
  }

  async function toggleAvailability(id: string, day: string, current: string[]) {
    const availability = current.includes(day) ? current.filter(x => x !== day) : [...current, day];
    if (!availability.length) { setMsg("An employee must have at least one available day."); return; }
    const {error} = await db.from("employees").update({availability}).eq("id", id);
    if (error) setMsg(error.message); else { setRows(v => v.map(x => x.id === id ? {...x, availability} : x)); setMsg("Availability updated."); }
  }

  async function toggleActive(id: string, active: boolean) {
    if (!store) return;
    const {error} = await db.from("employees").update({is_active: !active}).eq("id", id);
    if (error) setMsg(error.message); else { setRows(v => v.map(x => x.id === id ? {...x, is_active: !active} : x)); setMsg(active ? "Employee deactivated. Previous schedules are preserved." : "Employee reactivated."); }
  }


  return <>
    <header className="header"><div className="headerinner"><h1>Employees{store ? ` - ${store.name}` : ""}</h1><a href={store ? `/dashboard?s=${store.id}` : "/dashboard"} style={{color: "white"}}>Dashboard</a></div></header>
    <main className="shell">
      <section className="card">
        <h2>Manage positions</h2>
        <p className="muted">Add the job titles used at this store. Then assign each employee to the correct position below.</p>
        <p>{roles.join(" · ")}</p>
        <div style={{display:"flex",gap:8}}>
          <input value={newRole} onChange={e => setNewRole(e.target.value)} placeholder="New position title" />
          <button type="button" onClick={addPosition} disabled={!newRole.trim()}>Add position</button>
        </div>
      </section>
      <section className="card">
        <h2>Add employee</h2>
        <form onSubmit={add}>
          <label>Full name</label>
          <input required value={name} onChange={e => setName(e.target.value)} placeholder="Employee full name" />
          <label>WhatsApp number (include country code, e.g. +27...)</label>
          <input type="tel" value={whatsappPhone} onChange={e => setWhatsappPhone(e.target.value)} placeholder="+27 82 123 4567" />
          <label>Position</label>
          <select value={role} onChange={e => setRole(e.target.value)}>{roles.map(x => <option key={x}>{x}</option>)}</select>
          <label>Maximum planned hours per week</label>
          <input type="number" min="1" max="70" value={hours} onChange={e => setHours(+e.target.value)} />
          <label>Available days</label>
          <div className="row">{days.map(d => <label key={d}><input style={{width: "auto"}} type="checkbox" checked={avail.includes(d)} onChange={() => setAvail(v => v.includes(d) ? v.filter(x => x !== d) : [...v, d])} />{d} </label>)}</div>
          <button disabled={!avail.length || !role}>Save employee</button>
        </form>
        <p className="muted">{msg}</p>
      </section>
      <section className="card">
        <h2>Add many at once</h2>
        <p className="muted">One person per line: name, position. Positions: {roles.join(", ")}. Everyone starts at 40 hours a week, available every day.</p>
        <textarea rows={6} value={bulk} onChange={e => setBulk(e.target.value)} placeholder={"Thandi Nkosi, " + (roles[0] || "Crew")} style={{width: "100%", padding: 10, borderRadius: 8, border: "1px solid #cbd0d6", font: "inherit"}} />
        <button type="button" onClick={addBulk} disabled={!bulk.trim()}>Add all</button>
      </section>
      <section className="card">
        <h2>Employees ({rows.length})</h2>
        <div style={{overflowX: "auto"}}><table><thead><tr><th>Name</th><th>WhatsApp</th><th>Position</th><th>Max hours</th><th>Availability</th><th></th></tr></thead>
          <tbody>{rows.map(e => <tr key={e.id} style={!e.is_active?{opacity:.55}:undefined}><td>{e.full_name}<br/><span className="muted">{e.is_active?"Active":"Inactive"}</span></td><td><input aria-label={"WhatsApp number for "+e.full_name} type="tel" defaultValue={e.whatsapp_phone||""} placeholder="+27..." onBlur={async ev=>{const value=ev.target.value.trim()||null;if(value!== (e.whatsapp_phone||null)){const {error}=await db.from("employees").update({whatsapp_phone:value}).eq("id",e.id);if(error)setMsg(error.message);else{setRows(v=>v.map(x=>x.id===e.id?{...x,whatsapp_phone:value}:x));setMsg("WhatsApp number saved.")}}}} style={{width:150,margin:0}} /></td><td><select aria-label={"Position for "+e.full_name} value={e.position} onChange={ev => changePosition(e.id, ev.target.value)}>{roles.map(r => <option key={r} value={r}>{r}</option>)}</select></td><td><input aria-label={"Maximum weekly hours for "+e.full_name} type="number" min="1" max="70" defaultValue={e.max_weekly_hours} onBlur={ev => Number(ev.target.value)!==e.max_weekly_hours && changeHours(e.id, Number(ev.target.value))} style={{width:78,margin:0}} /></td><td><div style={{display:"flex",gap:5,flexWrap:"wrap"}}>{days.map(d=><label key={d} style={{fontSize:11,fontWeight:400}}><input type="checkbox" style={{width:"auto",minHeight:0,margin:"0 2px 0 0"}} checked={(e.availability||[]).includes(d)} onChange={()=>toggleAvailability(e.id,d,e.availability||[])} />{d}</label>)}</div></td><td><button className="secondary" onClick={() => toggleActive(e.id,e.is_active)}>{e.is_active?"Deactivate":"Reactivate"}</button></td></tr>)}</tbody></table></div>
      </section>
    </main>
  </>;
}
