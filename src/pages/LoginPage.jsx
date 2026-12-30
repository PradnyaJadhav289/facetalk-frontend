import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { authApi } from "../api/auth.js";
import { ApiError } from "../api/client.js";

export default function LoginPage() {
  const { acceptAuth, user } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/dashboard" replace />;

  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      acceptAuth(await authApi.login(form));
      navigate("/dashboard", { replace: true });
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : "Unable to sign in. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="login-title">
        <div className="brand-mark" aria-hidden="true">F</div>
        <p className="eyebrow">FACETYPE ACCESS</p>
        <h1 id="login-title">Welcome back</h1>
        <p className="muted">Sign in to continue to your accessible keyboard.</p>
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        <form className="stack-form" onSubmit={submit}>
          <label>Email address<input type="email" autoComplete="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
          <label>Password<input type="password" autoComplete="current-password" required value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} /></label>
          <button className="button button-primary button-full" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        </form>
        <p className="auth-footer">New to FaceType? <Link to="/register">Create an account</Link></p>
      </section>
    </main>
  );
}
