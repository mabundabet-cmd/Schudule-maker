import {createClient} from "@/lib/supabase/server";
import {getActiveStore} from "@/lib/store";
import Link from "next/link";
import {redirect} from "next/navigation";

export default async function Dashboard() {
  const db = await createClient();
  const {data: {user}} = await db.auth.getUser();
  if (!user) redirect("/login");
  const store = await getActiveStore(db);
  if (!store) redirect("/onboarding");
  const [emp, pos, sh] = await Promise.all([
    db.from("employees").select("*", {count: "exact", head: true}).eq("store_id", store.id),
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
        <h2>{emp.count ?? 0} employees</h2>
        <p className="muted">{pos.count ?? 0} positions, {sh.count ?? 0} shift times</p>
        <Link className="btn" href="/employees">Manage employees</Link>
      </section>
      <section className="card">
        <h3>Coming next</h3>
        <p className="muted">Staffing rules, validated weekly generation, manager approval and PDF export.</p>
      </section>
    </main>
  </>;
}
