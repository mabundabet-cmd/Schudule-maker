import Link from "next/link";

export default function Home() {
  return <>
    <header className="header"><div className="headerinner"><h1>Schedule Maker</h1><span>Weekly staff scheduling</span></div></header>
    <main className="shell">
      <section className="card">
        <h2>Staff scheduling, made simpler.</h2>
        <p className="muted">Any company can set up its own store, positions and shift times, add staff, and prepare weekly rosters for manager review.</p>
        <Link className="btn" href="/signup">Create your account</Link>{" "}
        <Link className="btn" style={{background: "#eceff2", color: "#20242a"}} href="/login">Sign in</Link>
      </section>
    </main>
  </>;
}
