import { apiRequest } from "./client.js";

export const keyboardApi = {
  start: (profileId) =>
    apiRequest("/keyboard/start", { method: "POST", body: { profile_id: profileId } }),
  detect: (sessionId, metrics, sampleId) =>
    apiRequest(`/keyboard/${sessionId}/detect`, {
      method: "POST",
      body: { metrics, sample_id: sampleId },
    }),
  layout: (sessionId) => apiRequest(`/keyboard/${sessionId}/layout`),
  state: (sessionId) => apiRequest(`/keyboard/${sessionId}/state`),
  sentence: (sessionId) => apiRequest(`/keyboard/${sessionId}/sentence`),
  action: (sessionId, action) =>
    apiRequest(`/keyboard/${sessionId}/actions`, { method: "POST", body: { action } }),
  backspace: (sessionId) =>
    apiRequest(`/keyboard/${sessionId}/backspace`, { method: "POST" }),
  clear: (sessionId) =>
    apiRequest(`/keyboard/${sessionId}/clear`, { method: "POST" }),
  stop: (sessionId) =>
    apiRequest(`/keyboard/${sessionId}/stop`, { method: "POST" }),
};

const SESSION_KEY = "facetype.keyboard-session";

export function saveKeyboardSession(session) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function readKeyboardSession() {
  try {
    const value = sessionStorage.getItem(SESSION_KEY);
    return value ? JSON.parse(value) : null;
  } catch {
    return null;
  }
}

export function clearKeyboardSession() {
  sessionStorage.removeItem(SESSION_KEY);
}
