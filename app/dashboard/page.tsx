import {createClient} from "@/lib/supabase/server";
import {getActiveStore, listStores} from "@/lib/store";
import Link from "next/link";
import {redirect} from "next/navigation";

function TeamGraphic(){return <svg className="dash-art" viewBox="0 0 440 280" role="img" aria-label="Illustration of a weekly team schedule">
 <defs><linearGradient id="panel" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#fff" stopOpacity=".98"/><stop offset="1" stopColor="#e9eaff" stopOpacity=".96"/></linearGradient></defs>
 <circle cx="333" cy="62" r="46" fill="#7c72ff" opacity=".2"/><circle cx="365" cy="220" r="27" fill="#4fd4bb" opacity=".18"/>
 <rect x="65" y="22" width="310" height="224" rx="20" fill="#0e1430" opacity=".35" transform="rotate(-4 220 130)"/>
 <g transform="rotate(-4 220 130)"><rect x="55" y="18" width="310" height="224" rx="20" fill="url(#panel)"/>
 <rect x="55" y="18" width="310" height="49" rx="20" fill="#fff"/><rect x="55" y="48" width="310" height="19" fill="#fff"/>
 <rect x="76" y="34" width="12" height="12" rx="4" fill="#6d60f4"/><rect x="95" y="35" width="76" height="8" rx="4" fill="#242b49" opacity=".8"/><rect x="315" y="34" width="28" height="12" rx="6" fill="#e8e6ff"/>
 <g fill="#9299b2" fontSize="8" fontFamily="sans-serif"><text x="78" y="86">MON</text><text x="122" y="86">TUE</text><text x="166" y="86">WED</text><text x="210" y="86">THU</text><text x="254" y="86">FRI</text><text x="298" y="86">SAT</text></g>
 <g fill="#e7e9f2"><rect x="75" y="98" width="272" height="1"/><rect x="75" y="137" width="272" height="1"/><rect x="75" y="176" width="272" height="1"/><rect x="75" y="215" width="272" height="1"/></g>
 <g><rect x="75" y="105" width="34" height="23" rx="6" fill="#e9e7ff"/><rect x="119" y="105" width="34" height="23" rx="6" fill="#dcf7f0"/><rect x="163" y="105" width="34" height="23" rx="6" fill="#e9e7ff"/><rect x="207" y="105" width="34" height="23" rx="6" fill="#fff0e9"/><rect x="251" y="105" width="34" height="23" rx="6" fill="#dcf7f0"/><rect x="295" y="105" width="34" height="23" rx="6" fill="#e9e7ff"/></g>
 <g><rect x="75" y="144" width="34" height="23" rx="6" fill="#dcf7f0"/><rect x="119" y="144" width="34" height="23" rx="6" fill="#e9e7ff"/><rect x="163" y="144" width="34" height="23" rx="6" fill="#fff0e9"/><rect x="207" y="144" width="34" height="23" rx="6" fill="#dcf7f0"/><rect x="251" y="144" width="34" height="23" rx="6" fill="#e9e7ff"/><rect x="295" y="144" width="34" height="23" rx="6" fill="#dcf7f0"/></g>
 <g><rect x="75" y="183" width="34" height="23" rx="6" fill="#fff0e9"/><rect x="119" y="183" width="34" height="23" rx="6" fill="#dcf7f0"/><rect x="163" y="183" width="34" height="23" rx="6" fill="#e9e7ff"/><rect x="207" y="183" width="34" height="23" rx="6" fill="#e9e7ff"/><rect x="251" y="183" width="34" height="23" rx="6" fill="#dcf7f0"/><rect x="295" y="183" width="34" height="23" rx="6" fill="#fff0e9"/></g></g>
 <g><circle cx="364" cy="75" r="26" fill="#4fd4bb"/><path d="M354 75l7 7 14-17" fill="none" stroke="#14213c" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"/></g>
 <g><rect x="20" y="174" width="94" height="67" rx="15" fill="#fff"/><circle cx="43" cy="197" r="10" fill="#ffd6c9"/><circle cx="69" cy="197" r="10" fill="#c9c4ff"/><circle cx="95" cy="197" r="10" fill="#b7efe3"/><rect x="34" y="216" width="70" height="6" rx="3" fill="#e4e6ef"/><rect x="44" y="228" width="50" height="5" rx="2.5" fill="#eef0f6"/></g>
 </svg>}
export default async function Dashboard({searchParams}:{searchParams:Promise<{s?:string}>}){
 const {s}=await searchParams;const db=await createClient();const {data:{user}}=await db.auth.getUser();if(!user)redirect("/login");
 const stores=await listStores(db);if(!stores.length)redirect("/onboarding");const store=(await getActiveStore(db,s))!;
 const [emp,pos,sh]=await Promise.all([
  db.from("employees").select("*",{count:"exact",head:true}).eq("store_id",store.id).eq("is_active",true),
  db.from("positions").select("*",{count:"exact",head:true}).eq("store_id",store.id),
  db.from("shift_templates").select("*",{count:"exact",head:true}).eq("store_id",store.id)
 ]);
 return <>
  <header className="header"><div className="headerinner"><h1>Schedule Maker</h1><form action="/auth/signout" method="post"><button className="secondary">Sign out</button></form></div></header>
  <main className="dash-shell">
   <section className="dash-hero"><div className="dash-hero-copy"><div className="dash-eyebrow">Your workforce, in sync</div><h2>Make every shift feel organised.</h2><p>Plan smarter weeks, balance your team and keep every shift covered — all from one simple workspace.</p><Link className="btn" href={`/schedule?s=${store.id}`}>Open weekly planner <span aria-hidden="true">→</span></Link></div><TeamGraphic/></section>
   <div className="dash-stats">
    <div className="dash-stat"><div className="dash-stat-icon"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.5-3.5 2.8-5.5 6.5-5.5s6 2 6.5 5.5M16 5.5a3 3 0 010 5.8M17 15c2.6.5 4.1 2.1 4.5 5"/></svg></div><div><strong>{emp.count??0}</strong><span>Active employees</span></div></div>
    <div className="dash-stat"><div className="dash-stat-icon"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 20V5a2 2 0 012-2h12a2 2 0 012 2v15M2 20h20M8 7h3M8 11h3M8 15h3M15 7h2M15 11h2M15 15h2"/></svg></div><div><strong>{pos.count??0}</strong><span>Team positions</span></div></div>
    <div className="dash-stat"><div className="dash-stat-icon"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M16 2v4M8 2v4M3 9h18M8 13h3M8 17h3"/></svg></div><div><strong>{sh.count??0}</strong><span>Shift templates</span></div></div>
   </div>
   <div className="dash-section-head"><div><div className="dash-eyebrow">Workspace</div><h2>Welcome back, manager</h2><p className="muted">{store.company_name} · {store.name}</p></div></div>
   <section className="dash-panel"><h3 style={{margin:"0 0 13px"}}>Your stores</h3><div className="dash-store-list">{stores.map(x=><Link key={x.id} className={`btn ${x.id===store.id?"active":""}`} href={`/dashboard?s=${x.id}`}>{x.name}</Link>)}<Link className="btn add" href="/onboarding?new=1">+ Add another store</Link></div></section>
   <div className="dash-section-head"><div><div className="dash-eyebrow">Get things done</div><h2>Quick actions</h2><p className="muted">Everything your team needs, one click away.</p></div></div>
   <section className="dash-actions">
    <Link className="dash-action" href={`/schedule?s=${store.id}`}><div className="dash-action-icon"><svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M16 2v4M8 2v4M3 9h18M8 13h3M8 17h3M14 13h3M14 17h3"/></svg></div><div><h3>Weekly schedule</h3><p>Generate, adjust and approve your team's weekly shifts.</p></div><span className="dash-arrow">↗</span></Link>
    <Link className="dash-action" href={`/employees?s=${store.id}`}><div className="dash-action-icon"><svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.5-3.5 2.8-5.5 6.5-5.5s6 2 6.5 5.5M16 5.5a3 3 0 010 5.8M17 15c2.6.5 4.1 2.1 4.5 5"/></svg></div><div><h3>Manage employees</h3><p>Add team members, assign roles and update availability.</p></div><span className="dash-arrow">↗</span></Link>
   <Link className="dash-action" href={`/requests?s=${store.id}`}><div className="dash-action-icon">✉</div><div><h3>Time-off requests & WhatsApp</h3><p>Connect this store’s WhatsApp number and review staff day-off requests.</p></div><span className="dash-arrow">↗</span></Link></section><p className="muted" style={{textAlign:"center",marginTop:28}}>A clearer week starts here.</p>
  </main>
 </>;
}
