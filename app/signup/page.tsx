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
    if (password.length < 12 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) { setMsg("Use at least 12 characters with uppercase, lowercase, a number and a symbol."); return; }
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
    <main className="auth-shell">
      <section className="auth-card"><div className="dash-eyebrow">Start planning smarter</div>
        <h2>Create your workspace.</h2><p className="muted">Set up your manager account and bring your team schedule into one place.</p>
        {done ? <>
          <p>Check your email and tap the confirmation link. After that you will set up your company and store.</p>
          <p className="muted">No email? Check spam, or try again in a few minutes.</p>
        </> : <form onSubmit={go}>
          <label>Email</label>
          <input type="email" required value={email} onChange={e => setEmail(e.target.value)} />
          <label>Password (12+ characters, mixed characters)</label>
          <input type="password" required minLength={12} value={password} onChange={e => setPassword(e.target.value)} />
          <button disabled={busy}>{busy ? "Creating..." : "Create account"}</button>
        </form>}
        <p className="error">{msg}</p>
        <p className="muted">Already have an account? <Link href="/login">Sign in</Link></p>
      </section>
    </main>
  </>;
}
