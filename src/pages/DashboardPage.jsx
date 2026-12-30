import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { profilesApi } from "../api/profiles.js";
import { calibrationApi } from "../api/calibration.js";
import { keyboardApi, clearKeyboardSession, readKeyboardSession, saveKeyboardSession } from "../api/keyboard.js";
import { useAuth } from "../auth/AuthContext.jsx";
import Loading from "../components/Loading.jsx";
import Notice from "../components/Notice.jsx";

export default function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [profiles, setProfiles] = useState([]);
  const [calibrations, setCalibrations] = useState([]);
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const profileList = await profilesApi.list();
      setProfiles(profileList);
      const active = profileList.find((profile) => profile.is_active);
      if (active) {
        try {
          setCalibrations(await calibrationApi.history(active.id));
        } catch {
          setCalibrations([]);
        }
      } else {
        setCalibrations([]);
      }

      const storedSession = readKeyboardSession();
      if (storedSession?.id) {
        try {
          const state = await keyboardApi.state(storedSession.id);
          if (state.session_status === "active") {
            setSession(storedSession);
          } else {
            clearKeyboardSession();
            setSession(null);
          }
        } catch {
          clearKeyboardSession();
          setSession(null);
        }
      }
    } catch (requestError) {
      setError(requestError.message || "Could not load your dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadDashboard(); }, [loadDashboard]);

  const activeProfile = profiles.find((profile) => profile.is_active);
  const latestCalibration = calibrations[0];
  const calibrated = latestCalibration?.status === "completed";

  async function createDefaultProfile() {
    setBusy(true);
    setError("");
    try {
      const profile = await profilesApi.create({
        profile_name: "My Profile",
        control_settings: {
          keyboard_layout: "qwerty",
          sensitivity: 1,
          dwell_time_ms: 1000,
          sound_enabled: true,
        },
      });
      const activated = await profilesApi.activate(profile.id);
      setProfiles([activated]);
      setCalibrations([]);
    } catch (requestError) {
      setError(requestError.message || "Could not create an accessibility profile.");
    } finally {
      setBusy(false);
    }
  }

  async function startKeyboard() {
    if (!activeProfile) return;
    setBusy(true);
    setError("");
    try {
      const next = await keyboardApi.start(activeProfile.id);
      saveKeyboardSession(next);
      setSession(next);
      navigate(`/keyboard/${next.id}`);
    } catch (requestError) {
      setError(requestError.message || "Could not start the keyboard session.");
    } finally {
      setBusy(false);
    }
  }

  async function stopKeyboard() {
    if (!session) return;
    setBusy(true);
    setError("");
    try {
      await keyboardApi.stop(session.id);
      clearKeyboardSession();
      setSession(null);
    } catch (requestError) {
      setError(requestError.message || "Could not end the keyboard session.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Loading label="Loading your dashboard…" />;

  return (
    <div className="page-wrap">
      <div className="page-heading">
        <div><p className="eyebrow">YOUR WORKSPACE</p><h1>Good to see you, {user?.full_name?.split(" ")[0]}</h1><p className="muted">Manage your setup and start communicating.</p></div>
        <Link className="button button-secondary" to="/profile">Manage profile</Link>
      </div>
      <Notice kind="error" onDismiss={() => setError("")}>{error}</Notice>
      {!activeProfile ? (
        <section className="empty-card">
          <div className="empty-icon" aria-hidden="true">◉</div>
          <h2>Set up your accessibility profile</h2>
          <p className="muted">A profile stores your keyboard preferences and calibration.</p>
          <button className="button button-primary" onClick={createDefaultProfile} disabled={busy}>{busy ? "Setting up…" : "Create my profile"}</button>
        </section>
      ) : (
        <>
          <div className="dashboard-grid">
            <section className="panel welcome-panel">
              <div className="panel-header"><div><p className="eyebrow">ACTIVE PROFILE</p><h2>{activeProfile.profile_name}</h2></div><span className="status-pill status-active">Active</span></div>
              <p className="muted">{calibrated ? "Your facial controls are ready." : "Complete calibration to personalize gesture controls."}</p>
              <div className="button-row">
                {session ? <Link className="button button-primary" to={`/keyboard/${session.id}`}>Continue keyboard</Link> : <button className="button button-primary" onClick={startKeyboard} disabled={busy || !calibrated}>{busy ? "Starting…" : "Start keyboard"}</button>}
                <Link className="button button-secondary" to="/calibration">{calibrated ? "Recalibrate gestures" : "Start calibration"}</Link>
              </div>
              {session && <button className="text-button danger-text" onClick={stopKeyboard} disabled={busy}>End active session</button>}
              {!calibrated && <p className="field-hint">Calibration is required before a keyboard session can start.</p>}
            </section>
            <section className="panel status-panel">
              <p className="eyebrow">CALIBRATION STATUS</p>
              <div className="status-large"><span className={`status-dot ${calibrated ? "dot-success" : "dot-warning"}`} />{calibrated ? "Ready" : latestCalibration?.status === "pending" ? "In progress" : "Not calibrated"}</div>
              <p className="muted">{latestCalibration?.completed_at ? `Last calibrated ${new Date(latestCalibration.completed_at).toLocaleDateString()}` : "Calibrate your neutral face, blink, mouth, and head movement."}</p>
              {latestCalibration?.quality_score != null && <p className="quality-score">Quality score <strong>{Math.round(latestCalibration.quality_score)}%</strong></p>}
            </section>
          </div>
          <section className="section-block">
            <div className="section-heading"><div><p className="eyebrow">QUICK ACCESS</p><h2>Tools for today</h2></div></div>
            <div className="quick-grid">
              <Link className="quick-card" to="/calibration"><span className="quick-icon" aria-hidden="true">◎</span><span><strong>Facial calibration</strong><small>Set up your gestures</small></span><span className="card-arrow" aria-hidden="true">→</span></Link>
              <Link className="quick-card" to="/profile"><span className="quick-icon" aria-hidden="true">⚙</span><span><strong>Preferences</strong><small>Adjust keyboard controls</small></span><span className="card-arrow" aria-hidden="true">→</span></Link>
            </div>
          </section>
          {profiles.length > 1 && <p className="field-hint">You have {profiles.length} profiles. Choose the active profile on the Profile page.</p>}
        </>
      )}
    </div>
  );
}
