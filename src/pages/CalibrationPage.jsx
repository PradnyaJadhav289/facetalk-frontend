import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { calibrationApi } from "../api/calibration.js";
import { profilesApi } from "../api/profiles.js";
import CameraPreview from "../components/CameraPreview.jsx";
import Loading from "../components/Loading.jsx";
import Notice from "../components/Notice.jsx";
import useFaceMetrics from "../hooks/useFaceMetrics.js";
import { assessCalibrationSample, averageEyeRatio, median } from "../hooks/calibrationQuality.js";

const STAGES = [
  { id: "neutral", title: "Neutral face", instruction: "Sit comfortably, look straight ahead, and relax your face." },
  { id: "eyes_open", title: "Eyes open", instruction: "Look at the screen and keep both eyes comfortably open." },
  { id: "blink", title: "Blink", instruction: "Close both eyes comfortably for a few seconds to collect measurements, then open them." },
  { id: "mouth_closed", title: "Mouth closed", instruction: "Rest your face with your mouth gently closed." },
  { id: "mouth_open", title: "Mouth open", instruction: "Open your mouth comfortably and hold it while samples are collected." },
  { id: "head_left", title: "Head left", instruction: "Turn your head a little toward the left side of the preview and hold." },
  { id: "head_right", title: "Head right", instruction: "Turn your head a little toward the right side of the preview and hold." },
  { id: "head_up", title: "Head up", instruction: "Raise your chin slightly and hold a comfortable position." },
  { id: "head_down", title: "Head down", instruction: "Lower your chin slightly and hold a comfortable position." },
];
const SESSION_KEY = "facetype.calibration-session";

export default function CalibrationPage() {
  const camera = useFaceMetrics();
  const [activeProfile, setActiveProfile] = useState(null);
  const [sessionId, setSessionId] = useState(null);
  const [stageIndex, setStageIndex] = useState(0);
  const [progress, setProgress] = useState(null);
  const [completed, setCompleted] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [captureHint, setCaptureHint] = useState("");
  const [sampleRetryPending, setSampleRetryPending] = useState(false);
  const [needsRestart, setNeedsRestart] = useState(false);
  const [canRestart, setCanRestart] = useState(false);
  const metricsRef = useRef(null);
  const progressRef = useRef(null);
  const sampleBusyRef = useRef(false);
  const sampleHistoryRef = useRef({});

  metricsRef.current = camera.metrics;
  progressRef.current = progress;

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const profiles = await profilesApi.list();
        const selected = profiles.find((profile) => profile.is_active);
        if (!active) return;
        setActiveProfile(selected || null);
        if (!selected) return;

        const history = await calibrationApi.history(selected.id);
        if (!active) return;
        const pending = history.find((item) => item.status === "pending");
        const stored = sessionStorage.getItem(SESSION_KEY);
        let saved = null;
        try { saved = stored ? JSON.parse(stored) : null; } catch { saved = null; }
        if (pending) {
          const sameSession = saved?.id === pending.id;
          const savedIndex = sameSession ? saved.stageIndex || 0 : 0;
          const currentStage = STAGES[Math.min(savedIndex, STAGES.length - 1)];
          setSessionId(pending.id);
          setStageIndex(Math.min(savedIndex, STAGES.length - 1));
          sampleHistoryRef.current = sameSession && saved.samples && typeof saved.samples === "object" ? saved.samples : {};
          setNeedsRestart(!sameSession || !saved.samples);
          setProgress(await calibrationApi.progress(pending.id, currentStage.id));
        } else {
          sessionStorage.removeItem(SESSION_KEY);
        }
      } catch (requestError) {
        if (active) setError(requestError.message || "Could not load calibration information.");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (sessionId) sessionStorage.setItem(SESSION_KEY, JSON.stringify({
      id: sessionId,
      stageIndex,
      samples: sampleHistoryRef.current,
    }));
  }, [sessionId, stageIndex]);

  useEffect(() => {
    if (!sessionId || camera.cameraState !== "ready") return undefined;
    let active = true;
    const timer = window.setInterval(async () => {
      const currentMetrics = metricsRef.current;
      const currentProgress = progressRef.current;
      if (!active || !currentMetrics || sampleBusyRef.current || currentProgress?.is_stage_complete || needsRestart || sampleRetryPending) return;
      const stageName = STAGES[stageIndex].id;
      const decision = assessCalibrationSample(stageName, currentMetrics, sampleHistoryRef.current);
      if (!decision.accepted) {
        setCaptureHint((current) => current === decision.message ? current : decision.message);
        return;
      }
      setCaptureHint("");
      sampleBusyRef.current = true;
      try {
        const result = await calibrationApi.sample(sessionId, { stage: stageName, ...currentMetrics });
        if (active) {
          sampleHistoryRef.current = {
            ...sampleHistoryRef.current,
            [stageName]: [...(sampleHistoryRef.current[stageName] || []), currentMetrics],
          };
          sessionStorage.setItem(SESSION_KEY, JSON.stringify({
            id: sessionId,
            stageIndex,
            samples: sampleHistoryRef.current,
          }));
          setProgress(result);
        }
      } catch (requestError) {
        if (active) {
          setError(requestError.message || "A calibration sample could not be saved.");
          setSampleRetryPending(true);
        }
      } finally {
        sampleBusyRef.current = false;
      }
    }, 130);
    return () => { active = false; window.clearInterval(timer); };
  }, [sessionId, stageIndex, camera.cameraState, needsRestart, sampleRetryPending]);

  async function startCalibration() {
    if (!activeProfile) return;
    setBusy(true);
    setError("");
    try {
      const session = await calibrationApi.start(activeProfile.id);
      sampleHistoryRef.current = {};
      setSessionId(session.id);
      setStageIndex(0);
      setProgress(await calibrationApi.progress(session.id, STAGES[0].id));
      setCompleted(null);
      setNeedsRestart(false);
      setCanRestart(false);
      setCaptureHint("");
      setSampleRetryPending(false);
    } catch (requestError) {
      setError(requestError.message || "Could not start calibration.");
    } finally {
      setBusy(false);
    }
  }

  async function retrySampleCapture() {
    setBusy(true);
    setError("");
    try {
      const currentProgress = await calibrationApi.progress(sessionId, STAGES[stageIndex].id);
      setProgress(currentProgress);
      setSampleRetryPending(false);
      setCaptureHint(currentProgress.is_stage_complete ? "" : "Sample capture resumed. Follow the prompt until the count advances.");
    } catch (requestError) {
      setError(requestError.message || "Could not check whether the sample was received. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function retryCurrentSample() {
    setCaptureHint("");
    camera.retryDetection();
  }

  async function moveToNextStage() {
    const nextIndex = stageIndex + 1;
    if (nextIndex >= STAGES.length) return completeCalibration();
    setBusy(true);
    setError("");
    try {
      const nextProgress = await calibrationApi.progress(sessionId, STAGES[nextIndex].id);
      setStageIndex(nextIndex);
      setProgress(nextProgress);
    } catch (requestError) {
      setError(requestError.message || "Could not load the next calibration stage.");
    } finally {
      setBusy(false);
    }
  }

  async function completeCalibration() {
    setBusy(true);
    setError("");
    try {
      const result = await calibrationApi.autoComplete(sessionId);
      setCompleted(result);
      setSessionId(null);
      sessionStorage.removeItem(SESSION_KEY);
    } catch (requestError) {
      const eyeOpenRatio = median((sampleHistoryRef.current.eyes_open || []).map(averageEyeRatio));
      const blinkRatio = median((sampleHistoryRef.current.blink || []).map(averageEyeRatio));
      const diagnostic = eyeOpenRatio !== null && blinkRatio !== null
        ? ` Captured eye ratios: eyes open ${eyeOpenRatio.toFixed(3)}, blink ${blinkRatio.toFixed(3)}.`
        : "";
      setError(`${requestError.message || "Calibration could not be completed."}${diagnostic}`);
      setCanRestart(true);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Loading label="Loading calibration…" />;
  const stage = STAGES[stageIndex];
  const samples = progress?.samples_collected || 0;
  const required = progress?.required_samples || 30;
  const stageComplete = Boolean(progress?.is_stage_complete);

  return (
    <div className="page-wrap">
      <div className="page-heading"><div><p className="eyebrow">PERSONALIZED CONTROLS</p><h1>Facial calibration</h1><p className="muted">Help FaceType learn comfortable, reliable gestures for your keyboard.</p></div></div>
      <Notice kind="error" onDismiss={() => setError("")}>{error}</Notice>
      {!activeProfile ? <section className="empty-card"><h2>No active accessibility profile</h2><p className="muted">Create or activate a profile before calibrating gestures.</p><Link className="button button-primary" to="/profile">Open profile settings</Link></section> : completed ? (
        <section className="panel completion-panel" aria-live="polite"><span className="completion-check" aria-hidden="true">✓</span><p className="eyebrow">CALIBRATION COMPLETE</p><h2>Your gesture controls are ready</h2><p className="muted">FaceType saved the calibration for {activeProfile.profile_name}.</p><div className="result-grid"><div><span className="detail-label">Quality score</span><strong>{Math.round(completed.quality_score ?? 0)}%</strong></div><div><span className="detail-label">Gestures configured</span><strong>{completed.thresholds?.length || 0}</strong></div><div><span className="detail-label">Status</span><strong>{completed.status}</strong></div></div><button className="button button-secondary" onClick={() => setCompleted(null)}>Review calibration screen</button></section>
      ) : needsRestart ? (
        <section className="panel completion-panel"><p className="eyebrow">CALIBRATION NEEDS A FRESH START</p><h2>Sample measurements are unavailable</h2><p className="muted">The pending session cannot be safely resumed in this browser. Start a fresh calibration and keep this tab open until it finishes.</p><button className="button button-primary" onClick={startCalibration} disabled={busy}>{busy ? "Starting…" : "Start fresh calibration"}</button></section>
      ) : !sessionId ? (
        <div className="calibration-intro-grid"><section className="panel calibration-start"><p className="eyebrow">ACTIVE PROFILE · {activeProfile.profile_name}</p><h2>Let’s set up your gestures</h2><p className="muted">You’ll complete nine short stages. Keep your face visible and follow the prompt. Each stage collects 30 measurements.</p><ol className="calibration-list">{STAGES.map((item) => <li key={item.id}>{item.title}</li>)}</ol><button className="button button-primary" onClick={startCalibration} disabled={busy}>{busy ? "Starting…" : "Begin calibration"}</button></section><CameraPreview camera={camera} /></div>
      ) : (
        <div className="calibration-grid">
          <section className="panel calibration-step">
            <div className="step-topline"><span>Stage {stageIndex + 1} of {STAGES.length}</span><span>{activeProfile.profile_name}</span></div>
            <div className="progress-track" role="progressbar" aria-label="Calibration stage progress" aria-valuemin="0" aria-valuemax={required} aria-valuenow={samples}><span style={{ width: `${Math.min(100, (samples / required) * 100)}%` }} /></div>
            <p className="eyebrow">CURRENT STAGE</p><h2>{stage.title}</h2><p className="muted stage-instruction">{stage.instruction}</p>
            <div className="sample-count"><strong>{samples}</strong><span>of {required} measurements</span></div>
            <p className="field-hint">{camera.cameraState !== "ready" ? "Enable the camera to begin collecting measurements." : camera.faceDetected ? (captureHint ? `${captureHint} This sample was skipped; adjust and try again.` : "Face detected. Measurements are being collected.") : "No face detected. This sample was skipped. Move into the camera frame and try again."}</p>
            {captureHint && !sampleRetryPending && <button className="button button-secondary button-small sample-retry-button" onClick={retryCurrentSample}>Retry current sample</button>}
            {sampleRetryPending && <div className="sample-retry-row"><p className="field-hint">A sample response was interrupted. Check its status to retry safely.</p><button className="button button-secondary button-small" onClick={retrySampleCapture} disabled={busy}>{busy ? "Checking sample…" : "Retry sample capture"}</button></div>}
            {camera.faceDetected && <p className="live-metrics">Eye ratio {averageEyeRatio(camera.metrics).toFixed(3)} <span>·</span> Mouth ratio {camera.metrics.mouth_ratio.toFixed(3)}</p>}
            <div className="button-row"><button className="button button-primary" onClick={moveToNextStage} disabled={!stageComplete || busy}>{stageIndex === STAGES.length - 1 ? (busy ? "Finishing…" : "Finish calibration") : "Continue"}</button>{stageComplete && <span className="success-text">Stage complete</span>}{canRestart && <button className="button button-secondary" onClick={startCalibration} disabled={busy}>Start over</button>}</div>
          </section>
          <CameraPreview camera={camera} />
        </div>
      )}
    </div>
  );
}
