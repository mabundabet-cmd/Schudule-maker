import {createClient} from "@/lib/supabase/server";
import {getActiveStore, listStores} from "@/lib/store";
import Link from "next/link";
import {redirect} from "next/navigation";

export default async function Dashboard({searchParams}: {searchParams: Promise<{s?: string}>}) {
  const {s} = await searchParams;
  const db = await createClient();
  const {data: {user}} = await db.auth.getUser();
  if (!user) redirect("/login");
  const stores = await listStores(db);
  if (!stores.length) redirect("/onboarding");
  const store = (await getActiveStore(db, s))!;
  const [emp, pos, sh] = await Promise.all([
    db.from("employees").select("*", {count: "exact", head: true}).eq("store_id", store.id).eq("is_active", true),
    db.from("positions").select("*", {count: "exact", head: true}).eq("store_id", store.id),
    db.from("shift_templates").select("*", {count: "exact", head: true}).eq("store_id", store.id),
  ]);
  return <>
    <header className="header"><div className="headerinner">
      <h1>Schedule Maker</h1>
      <form action="/auth/signout" method="post"><button className="secondary">Sign out</button></form>
    </div></header>
    <main className="shell">
      <h2>{store.company_name}</h2>
      <p className="muted">{store.name}</p>
      <section className="card">
        <h3>Your stores</h3>
        <div style={{display: "flex", flexWrap: "wrap", gap: 8}}>
          {stores.map(x => <Link key={x.id} className="btn" href={`/dashboard?s=${x.id}`}
            style={x.id === store.id ? {} : {background: "#eceff2", color: "#20242a"}}>{x.name}</Link>)}
          <Link className="btn" href="/onboarding?new=1" style={{background: "#eceff2", color: "#20242a"}}>+ Add another store</Link>
        </div>
      </section>
      <section className="card">
        <h2>{emp.count ?? 0} employees</h2>
        <p className="muted">{pos.count ?? 0} positions, {sh.count ?? 0} shift times</p>
        <Link className="btn" href={`/employees?s=${store.id}`}>Manage employees</Link>
      </section>
      <section className="card">
        <h2>Weekly schedule</h2>
        <p className="muted">Set how many people each shift needs and create the week's roster automatically.</p>
        <Link className="btn" href={`/schedule?s=${store.id}`}>Create schedule</Link>
      </section>
    </main>
  </>;
}
