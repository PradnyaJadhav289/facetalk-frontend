import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { keyboardApi, clearKeyboardSession, readKeyboardSession } from "../api/keyboard.js";
import Notice from "./Notice.jsx";

export default function AppLayout() {
  const { user, logout, sessionWarning, clearSessionWarning } = useAuth();
  const navigate = useNavigate();

  async function signOut() {
    const activeKeyboardSession = readKeyboardSession();
    if (activeKeyboardSession?.id) {
      let sessionFinished = false;
      try {
        await keyboardApi.stop(activeKeyboardSession.id);
        sessionFinished = true;
      } catch (error) {
        sessionFinished = error.status === 400 || error.status === 404;
      }
      if (sessionFinished) clearKeyboardSession();
    }
    try {
      await logout();
    } catch {
      // The local session is cleared even if the API is unavailable.
    }
    navigate("/login", { replace: true });
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <NavLink to="/dashboard" className="wordmark" aria-label="FaceType dashboard">
          <span className="brand-mark brand-mark-small" aria-hidden="true">F</span>
          <span>FaceType</span>
        </NavLink>
        <nav className="main-nav" aria-label="Main navigation">
          <NavLink to="/dashboard">Dashboard</NavLink>
          <NavLink to="/calibration">Calibration</NavLink>
          <NavLink to="/profile">Profile</NavLink>
        </nav>
        <div className="account-actions">
          <span className="account-name">{user?.full_name}</span>
          <button className="button button-quiet button-small" onClick={signOut}>Sign out</button>
        </div>
      </header>
      <main className="app-main">
        {sessionWarning && <div className="page-wrap session-notice-wrap"><Notice kind="error" onDismiss={clearSessionWarning}>{sessionWarning}</Notice></div>}
        <Outlet />
      </main>
      <footer className="app-footer">FaceType · Hands-free communication</footer>
    </div>
  );
}
