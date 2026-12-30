import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { authApi } from "../api/auth.js";
import { ApiError } from "../api/client.js";

export default function RegisterPage() {
  const { acceptAuth, user } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ full_name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/dashboard" replace />;

  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      acceptAuth(await authApi.register(form));
      navigate("/dashboard", { replace: true });
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : "Unable to create your account. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="register-title">
        <div className="brand-mark" aria-hidden="true">F</div>
        <p className="eyebrow">FACETYPE ACCESS</p>
        <h1 id="register-title">Create your account</h1>
        <p className="muted">Set up your personal accessibility workspace.</p>
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        <form className="stack-form" onSubmit={submit}>
          <label>Full name<input type="text" autoComplete="name" minLength="2" maxLength="100" required value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })} /></label>
          <label>Email address<input type="email" autoComplete="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
          <label>Password<input type="password" autoComplete="new-password" minLength="8" maxLength="128" required value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} /><span className="field-hint">Use at least 8 characters.</span></label>
          <button className="button button-primary button-full" type="submit" disabled={busy}>{busy ? "Creating account…" : "Create account"}</button>
        </form>
        <p className="auth-footer">Already registered? <Link to="/login">Sign in</Link></p>
      </section>
    </main>
  );
}
