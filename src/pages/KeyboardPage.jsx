import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { keyboardApi, clearKeyboardSession, saveKeyboardSession } from "../api/keyboard.js";
import { speechApi } from "../api/speech.js";
import CameraPreview from "../components/CameraPreview.jsx";
import KeyboardGrid from "../components/KeyboardGrid.jsx";
import Loading from "../components/Loading.jsx";
import Notice from "../components/Notice.jsx";
import useFaceMetrics from "../hooks/useFaceMetrics.js";

const EMPTY_STATE = {
  layout: [], current_row: 0, current_column: 0,
  highlighted_character: "", selected_text: "", session_status: "active",
};

export default function KeyboardPage() {
  const { sessionId: rawSessionId } = useParams();
  const sessionId = Number(rawSessionId);
  const navigate = useNavigate();
  const camera = useFaceMetrics();
  const [keyboardState, setKeyboardState] = useState(EMPTY_STATE);
  const [gesture, setGesture] = useState({ detected_gesture: "Waiting", smoothed_gesture: null, keyboard_action: "Waiting" });
  const [speechSettings, setSpeechSettings] = useState({ default_rate: 180, default_volume: 1, voices: [] });
  const [voiceId, setVoiceId] = useState("");
  const [rate, setRate] = useState(180);
  const [volume, setVolume] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const keyboardStateRef = useRef(keyboardState);
  const requestQueueRef = useRef(Promise.resolve());
  const requestCountRef = useRef(0);
  const sampleIdRef = useRef(0);
  const faceWasPresentRef = useRef(false);
  const audioRef = useRef(null);
  const audioUrlRef = useRef("");
  const sessionStoppingRef = useRef(false);

  keyboardStateRef.current = keyboardState;

  const enqueue = useCallback((task, skipIfBusy = false) => {
    if (skipIfBusy && requestCountRef.current > 0) return Promise.resolve(null);
    requestCountRef.current += 1;
    const result = requestQueueRef.current.catch(() => undefined).then(task);
    requestQueueRef.current = result.finally(() => { requestCountRef.current -= 1; }).catch(() => undefined);
    return result;
  }, []);

  const loadState = useCallback(async () => {
    const next = await keyboardApi.state(sessionId);
    if (next.session_status !== "active") throw new Error("This keyboard session has ended.");
    setKeyboardState(next);
    return next;
  }, [sessionId]);

  useEffect(() => {
    let active = true;
    if (!Number.isInteger(sessionId) || sessionId <= 0) {
      navigate("/dashboard", { replace: true });
      return undefined;
    }

    async function load() {
      setLoading(true);
      setError("");
      try {
        const state = await keyboardApi.state(sessionId);
        if (!active) return;
        if (state.session_status !== "active") throw new Error("This keyboard session has ended.");
        setKeyboardState(state);
        saveKeyboardSession({ id: sessionId, profile_id: null, status: state.session_status });
        const [settingsResult, voicesResult] = await Promise.allSettled([speechApi.settings(), speechApi.voices()]);
        if (!active) return;
        const settings = settingsResult.status === "fulfilled" ? settingsResult.value : {};
        const voices = voicesResult.status === "fulfilled" ? voicesResult.value.voices : [];
        setSpeechSettings({ ...settings, voices });
        setRate(settings.default_rate ?? 180);
        setVolume(settings.default_volume ?? 1);
      } catch (requestError) {
        if (active) {
          setError(requestError.message || "Could not open the keyboard session.");
          if (requestError.status === 404 || requestError.status === 400) navigate("/dashboard", { replace: true });
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [sessionId, navigate]);

  useEffect(() => {
    if (sessionStoppingRef.current) return;
    if (!camera.metrics || camera.cameraState !== "ready" || loading) {
      if (camera.cameraState === "ready" && !camera.metrics && faceWasPresentRef.current) {
        faceWasPresentRef.current = false;
        enqueue(async () => {
          const result = await keyboardApi.detect(sessionId, null, sampleIdRef.current++);
          setGesture(result);
        }, true).catch((requestError) => setError(requestError.message || "Gesture detection was interrupted."));
      }
      return;
    }

    faceWasPresentRef.current = true;
    enqueue(async () => {
      const result = await keyboardApi.detect(sessionId, camera.metrics, sampleIdRef.current++);
      setGesture(result);
      if (result.keyboard_action && result.keyboard_action !== "NONE") {
        const nextState = await keyboardApi.state(sessionId);
        setKeyboardState(nextState);
      }
    }, true).catch((requestError) => setError(requestError.message || "Gesture detection could not reach the server."));
  }, [camera.metrics, camera.cameraState, loading, enqueue, sessionId]);

  useEffect(() => {
    if (!audioUrl) return undefined;
    const audio = audioRef.current;
    if (!audio) return undefined;
    audio.play().catch(() => setError("Audio is ready. Use the audio controls to start playback."));
    return undefined;
  }, [audioUrl]);

  useEffect(() => () => {
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
  }, []);

  async function runAction(action) {
    setError("");
    try {
      await enqueue(async () => {
        const next = action === "BACKSPACE"
          ? await keyboardApi.backspace(sessionId)
          : action === "CLEAR"
            ? await keyboardApi.clear(sessionId)
            : await keyboardApi.action(sessionId, action);
        setKeyboardState(next);
      });
    } catch (requestError) {
      setError(requestError.message || "Keyboard action failed.");
    }
  }

  async function chooseKey(targetRow, targetColumn) {
    setError("");
    try {
      await enqueue(async () => {
        let current = keyboardStateRef.current;
        while (current.current_row < targetRow) current = await keyboardApi.action(sessionId, "MOVE_DOWN");
        while (current.current_row > targetRow) current = await keyboardApi.action(sessionId, "MOVE_UP");
        while (current.current_column < targetColumn) current = await keyboardApi.action(sessionId, "MOVE_RIGHT");
        while (current.current_column > targetColumn) current = await keyboardApi.action(sessionId, "MOVE_LEFT");
        const next = await keyboardApi.action(sessionId, "SELECT");
        setKeyboardState(next);
      });
    } catch (requestError) {
      setError(requestError.message || "Could not select that key.");
    }
  }

  async function speakSentence() {
    setError("");
    setSpeaking(true);
    try {
      const blob = await speechApi.speakKeyboard(sessionId, {
        voice_id: voiceId || null,
        rate: Number(rate),
        volume: Number(volume),
      });
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
      const nextUrl = URL.createObjectURL(blob);
      audioUrlRef.current = nextUrl;
      setAudioUrl(nextUrl);
    } catch (requestError) {
      setError(requestError.message || "Speech audio could not be generated.");
    } finally {
      setSpeaking(false);
    }
  }

  async function endSession() {
    setBusy(true);
    sessionStoppingRef.current = true;
    faceWasPresentRef.current = false;
    camera.stop();
    setError("");
    try {
      await requestQueueRef.current.catch(() => undefined);
      await keyboardApi.stop(sessionId);
      clearKeyboardSession();
      navigate("/dashboard", { replace: true });
    } catch (requestError) {
      if (requestError.status === 400 || requestError.status === 404) {
        clearKeyboardSession();
        navigate("/dashboard", { replace: true });
      } else {
        sessionStoppingRef.current = false;
        setError(requestError.message || "Could not end the keyboard session.");
      }
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Loading label="Opening virtual keyboard…" />;

  return (
    <div className="page-wrap keyboard-page">
      <div className="page-heading"><div><p className="eyebrow">ACTIVE KEYBOARD SESSION</p><h1>Virtual keyboard</h1><p className="muted">Move your head to navigate, blink to select, and open your mouth for a space.</p></div><button className="button button-secondary" onClick={endSession} disabled={busy}>{busy ? "Ending…" : "End session"}</button></div>
      <Notice kind="error" onDismiss={() => setError("")}>{error}</Notice>
      <div className="keyboard-layout">
        <section className="panel keyboard-panel">
          <div className="panel-header"><div><p className="eyebrow">VIRTUAL KEYS</p><h2>Choose a character</h2></div><span className="highlight-chip">Highlighted: {keyboardState.highlighted_character || "—"}</span></div>
          <KeyboardGrid layout={keyboardState.layout} currentRow={keyboardState.current_row} currentColumn={keyboardState.current_column} onChoose={chooseKey} disabled={busy} />
          <div className="keyboard-controls" aria-label="Keyboard controls">
            <div className="direction-pad"><span className="sr-only">Move highlighted key</span><button disabled={busy} onClick={() => runAction("MOVE_UP")} aria-label="Move up">↑</button><div><button disabled={busy} onClick={() => runAction("MOVE_LEFT")} aria-label="Move left">←</button><button disabled={busy} onClick={() => runAction("MOVE_DOWN")} aria-label="Move down">↓</button><button disabled={busy} onClick={() => runAction("MOVE_RIGHT")} aria-label="Move right">→</button></div></div>
            <div className="action-buttons"><button className="button button-primary" disabled={busy} onClick={() => runAction("SELECT")}>Select highlighted</button><button className="button button-secondary" disabled={busy} onClick={() => runAction("SPACE")}>Space</button><button className="button button-secondary" disabled={busy} onClick={() => runAction("BACKSPACE")}>Backspace</button><button className="button button-quiet danger-text" disabled={busy} onClick={() => runAction("CLEAR")}>Clear sentence</button></div>
          </div>
        </section>
        <aside className="keyboard-aside"><CameraPreview camera={camera} compact /><section className="panel gesture-panel"><p className="eyebrow">GESTURE FEEDBACK</p><div className="gesture-current"><span className={`status-dot ${camera.faceDetected ? "dot-success" : "dot-warning"}`} /><strong>{gesture.smoothed_gesture || gesture.detected_gesture || "Waiting"}</strong></div><dl className="gesture-details"><div><dt>Detected</dt><dd>{gesture.detected_gesture || "Waiting"}</dd></div><div><dt>Last action</dt><dd>{gesture.keyboard_action || "Waiting"}</dd></div><div><dt>Camera</dt><dd>{camera.cameraState === "ready" ? (camera.faceDetected ? "Face detected" : "Searching for face") : "Off"}</dd></div></dl><p className="field-hint">Head movement navigates · blink selects · mouth opening adds a space.</p></section></aside>
      </div>
      <section className="panel sentence-panel">
        <div className="panel-header"><div><p className="eyebrow">YOUR MESSAGE</p><h2>Constructed sentence</h2></div><span className="character-count">{keyboardState.selected_text.length} characters</span></div>
        <div className="sentence-output" aria-live="polite" aria-label="Constructed sentence">{keyboardState.selected_text || <span className="placeholder-text">Your selected characters will appear here.</span>}</div>
        <div className="speech-toolbar"><div className="speech-options"><label>Voice<select disabled={busy} value={voiceId} onChange={(event) => setVoiceId(event.target.value)}><option value="">Default voice</option>{speechSettings.voices.map((voice) => <option value={voice.id} key={voice.id}>{voice.name} · {voice.language}</option>)}</select></label><label>Rate <strong>{rate}</strong><input disabled={busy} type="range" min={speechSettings.minimum_rate ?? 80} max={speechSettings.maximum_rate ?? 350} value={rate} onChange={(event) => setRate(event.target.value)} /></label><label>Volume <strong>{Math.round(Number(volume) * 100)}%</strong><input disabled={busy} type="range" min="0" max="1" step="0.05" value={volume} onChange={(event) => setVolume(event.target.value)} /></label></div><button className="button button-primary speak-button" onClick={speakSentence} disabled={!keyboardState.selected_text.trim() || speaking || busy}>{speaking ? "Preparing audio…" : "Speak sentence"}</button></div>
        {audioUrl && <audio className="audio-player" ref={audioRef} controls src={audioUrl} onError={() => setError("The generated audio could not be played in this browser.")} aria-label="Generated sentence audio" />}
      </section>
    </div>
  );
}
