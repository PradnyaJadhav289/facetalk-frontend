const STORAGE_KEY = "facetype.auth";

export function readAuthSession() {
  try {
    const value = sessionStorage.getItem(STORAGE_KEY);
    return value ? JSON.parse(value) : null;
  } catch {
    return null;
  }
}

export function writeAuthSession(session) {
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function clearAuthSession() {
  sessionStorage.removeItem(STORAGE_KEY);
}

export function notifyAuthExpired() {
  window.dispatchEvent(new CustomEvent("facetype:auth-expired"));
}
