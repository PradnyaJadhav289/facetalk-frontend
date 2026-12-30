import { useEffect, useState } from "react";
import { authApi } from "../api/auth.js";
import { profilesApi } from "../api/profiles.js";
import { useAuth } from "../auth/AuthContext.jsx";
import Loading from "../components/Loading.jsx";
import Notice from "../components/Notice.jsx";

const DEFAULT_SETTINGS = {
  keyboard_layout: "qwerty",
  sensitivity: 1,
  dwell_time_ms: 1000,
  sound_enabled: true,
};

export default function ProfilePage() {
  const { user, updateUser } = useAuth();
  const [profiles, setProfiles] = useState([]);
  const [account, setAccount] = useState({ full_name: user?.full_name || "", email: user?.email || "" });
  const [selectedId, setSelectedId] = useState("");
  const [name, setName] = useState("");
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [accountBusy, setAccountBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const list = await profilesApi.list();
      setProfiles(list);
      const active = list.find((item) => item.is_active) || list[0];
      if (active) selectProfile(active);
    } catch (requestError) {
      setError(requestError.message || "Could not load profiles.");
    } finally {
      setLoading(false);
    }
  }

  function selectProfile(profile) {
    setSelectedId(String(profile.id));
    setName(profile.profile_name);
    setSettings({ ...DEFAULT_SETTINGS, ...(profile.control_settings || {}) });
  }

  useEffect(() => { load(); }, []);

  useEffect(() => {
    setAccount({ full_name: user?.full_name || "", email: user?.email || "" });
  }, [user?.id, user?.full_name, user?.email]);

  async function saveAccount(event) {
    event.preventDefault();
    setAccountBusy(true);
    setError("");
    try {
      const updated = await authApi.updateMe(account);
      updateUser(updated);
      setNotice("Account details saved.");
    } catch (requestError) {
      setError(requestError.message || "Could not update account details.");
    } finally {
      setAccountBusy(false);
    }
  }

  async function createProfile() {
    setBusy(true);
    setError("");
    try {
      const created = await profilesApi.create({ profile_name: "New Profile", control_settings: DEFAULT_SETTINGS });
      const activated = await profilesApi.activate(created.id);
      setProfiles((current) => current.map((item) => ({ ...item, is_active: false })).concat(activated));
      selectProfile(activated);
      setNotice("Profile created and activated.");
    } catch (requestError) {
      setError(requestError.message || "Could not create profile.");
    } finally {
      setBusy(false);
    }
  }

  async function activateProfile() {
    if (!selectedId) return;
    setBusy(true);
    setError("");
    try {
      const active = await profilesApi.activate(selectedId);
      setProfiles((current) => current.map((item) => ({ ...item, is_active: item.id === active.id })));
      setNotice(`${active.profile_name} is now active.`);
    } catch (requestError) {
      setError(requestError.message || "Could not activate profile.");
    } finally {
      setBusy(false);
    }
  }

  async function saveProfile(event) {
    event.preventDefault();
    if (!selectedId) return;
    setBusy(true);
    setError("");
    try {
      const updated = await profilesApi.update(selectedId, {
        profile_name: name,
        control_settings: {
          ...settings,
          sensitivity: Number(settings.sensitivity),
          dwell_time_ms: Number(settings.dwell_time_ms),
        },
      });
      setProfiles((current) => current.map((item) => item.id === updated.id ? updated : item));
      setNotice("Profile preferences saved.");
    } catch (requestError) {
      setError(requestError.message || "Could not save profile preferences.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Loading label="Loading profile settings…" />;

  const selected = profiles.find((profile) => String(profile.id) === selectedId);
  return (
    <div className="page-wrap narrow-wrap">
      <div className="page-heading"><div><p className="eyebrow">ACCOUNT & PREFERENCES</p><h1>Your profile</h1><p className="muted">Manage your accessibility setup and keyboard preferences.</p></div></div>
      <Notice kind="error" onDismiss={() => setError("")}>{error}</Notice>
      <Notice kind="success" onDismiss={() => setNotice("")}>{notice}</Notice>
      <section className="panel account-panel">
        <p className="eyebrow">ACCOUNT</p>
        <form className="stack-form" onSubmit={saveAccount}>
          <div className="form-grid">
            <label>Full name<input type="text" required minLength="2" maxLength="100" autoComplete="name" value={account.full_name} onChange={(event) => setAccount({ ...account, full_name: event.target.value })} /></label>
            <label>Email address<input type="email" required autoComplete="email" value={account.email} onChange={(event) => setAccount({ ...account, email: event.target.value })} /></label>
          </div>
          <div className="button-row"><span className="field-hint">Account status: {user?.is_active ? "Active" : "Disabled"}</span><button className="button button-secondary button-small" type="submit" disabled={accountBusy}>{accountBusy ? "Saving…" : "Save account"}</button></div>
        </form>
      </section>
      <section className="panel profile-editor">
        <div className="panel-header"><div><p className="eyebrow">ACCESSIBILITY PROFILE</p><h2>Profile settings</h2></div><button className="button button-secondary button-small" onClick={createProfile} disabled={busy}>Add profile</button></div>
        {profiles.length > 0 ? (
          <>
            <label className="profile-picker">Choose profile<select value={selectedId} onChange={(event) => { const next = profiles.find((item) => String(item.id) === event.target.value); if (next) selectProfile(next); }}><option value="" disabled>Select a profile</option>{profiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.profile_name}{profile.is_active ? " (active)" : ""}</option>)}</select></label>
            {selected && <form className="stack-form profile-form" onSubmit={saveProfile}>
              <label>Profile name<input required minLength="2" maxLength="100" value={name} onChange={(event) => setName(event.target.value)} /></label>
              <div className="form-grid">
                <label>Keyboard layout<select value={settings.keyboard_layout || "qwerty"} onChange={(event) => setSettings({ ...settings, keyboard_layout: event.target.value })}><option value="qwerty">QWERTY</option></select><span className="field-hint">The current backend provides a QWERTY layout.</span></label>
                <label>Gesture sensitivity<input type="number" min="0.1" max="3" step="0.1" value={settings.sensitivity ?? 1} onChange={(event) => setSettings({ ...settings, sensitivity: event.target.value })} /></label>
                <label>Dwell time (milliseconds)<input type="number" min="250" max="5000" step="50" value={settings.dwell_time_ms ?? 1000} onChange={(event) => setSettings({ ...settings, dwell_time_ms: event.target.value })} /></label>
                <label className="check-row"><input type="checkbox" checked={Boolean(settings.sound_enabled)} onChange={(event) => setSettings({ ...settings, sound_enabled: event.target.checked })} /> Enable sound preference</label>
              </div>
              <div className="button-row"><button className="button button-primary" type="submit" disabled={busy}>{busy ? "Saving…" : "Save preferences"}</button>{!selected.is_active && <button className="button button-secondary" type="button" onClick={activateProfile} disabled={busy}>Make active</button>}</div>
            </form>}
          </>
        ) : <div className="empty-inline"><p className="muted">No accessibility profiles yet.</p><button className="button button-primary" onClick={createProfile} disabled={busy}>Create profile</button></div>}
      </section>
    </div>
  );
}
