export default function Notice({ children, kind = "info", onDismiss }) {
  if (!children) return null;
  return (
    <div className={`alert alert-${kind}`} role={kind === "error" ? "alert" : "status"}>
      <span>{children}</span>
      {onDismiss && <button className="notice-dismiss" onClick={onDismiss} aria-label="Dismiss message">×</button>}
    </div>
  );
}
