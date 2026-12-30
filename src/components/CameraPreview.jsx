import Notice from "./Notice.jsx";

const STATUS_LABELS = {
  idle: "Camera off",
  requesting: "Requesting camera access…",
  loading: "Loading facial detection…",
  ready: "Camera ready",
  error: "Camera unavailable",
};

export default function CameraPreview({ camera, compact = false }) {
  return (
    <section className={`camera-card${compact ? " camera-card-compact" : ""}`} aria-label="Camera preview">
      <div className="camera-heading"><div><p className="eyebrow">LIVE CAMERA</p><strong>{STATUS_LABELS[camera.cameraState] || "Camera"}</strong></div><span className={`camera-indicator ${camera.faceDetected ? "camera-indicator-live" : ""}`}><span />{camera.faceDetected ? "Face detected" : "No face"}</span></div>
      <div className="camera-viewport">
        <video ref={camera.videoRef} className="camera-video" autoPlay muted playsInline aria-label="Live camera preview" />
        {camera.cameraState !== "ready" && <div className="camera-placeholder"><span className="camera-placeholder-icon" aria-hidden="true">◉</span><span>{camera.cameraState === "error" ? "Camera access needs attention" : "Your preview will appear here"}</span></div>}
        {camera.cameraState === "ready" && !camera.faceDetected && <div className="camera-overlay-note">Position your face in the frame</div>}
      </div>
      <Notice kind="error">{camera.error}</Notice>
      <div className="camera-footer"><span className="field-hint">Video is processed on this device; only facial measurements are sent.</span>{camera.cameraState === "idle" || camera.cameraState === "error" ? <button className="button button-secondary button-small" onClick={camera.start}>Enable camera</button> : <div className="button-row camera-actions">{camera.cameraState === "ready" && !camera.faceDetected && <button className="button button-secondary button-small" onClick={camera.retryDetection}>Retry face detection</button>}<button className="text-button" onClick={camera.stop}>Turn camera off</button></div>}</div>
    </section>
  );
}
