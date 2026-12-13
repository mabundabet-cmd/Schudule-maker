"use client";
import {useState} from "react";
import Link from "next/link";
import {createClient} from "@/lib/supabase/client";

export default function Signup() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function go(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    if (password.length < 8) { setMsg("Password must be at least 8 characters."); return; }
    setBusy(true);
    try {
      const {data, error} = await createClient().auth.signUp({
        email,
        password,
        options: {emailRedirectTo: `${location.origin}/auth/callback`},
      });
      if (error) throw error;
      if (data.session) { location.href = "/onboarding"; return; }
      setDone(true);
    } catch (x) {
      setMsg(x instanceof Error ? x.message : "Sign up failed");
    } finally { setBusy(false); }
  }

  return <>
    <header className="header"><div className="headerinner"><h1>Schedule Maker</h1></div></header>
    <main className="shell">
      <section className="card" style={{maxWidth: 430, margin: "40px auto"}}>
        <h2>Create your account</h2>
        {done ? <>
          <p>Check your email and tap the confirmation link. After that you will set up your company and store.</p>
          <p className="muted">No email? Check spam, or try again in a few minutes.</p>
        </> : <form onSubmit={go}>
          <label>Email</label>
          <input type="email" required value={email} onChange={e => setEmail(e.target.value)} />
          <label>Password (8+ characters)</label>
          <input type="password" required minLength={8} value={password} onChange={e => setPassword(e.target.value)} />
          <button disabled={busy}>{busy ? "Creating..." : "Create account"}</button>
        </form>}
        <p className="error">{msg}</p>
        <p className="muted">Already have an account? <Link href="/login">Sign in</Link></p>
      </section>
    </main>
  </>;
}
