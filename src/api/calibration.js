import { apiRequest } from "./client.js";

export const calibrationApi = {
  start: (profileId) =>
    apiRequest(`/calibration/profiles/${profileId}/start`, { method: "POST" }),
  history: (profileId) =>
    apiRequest(`/calibration/profiles/${profileId}/history`),
  get: (sessionId) => apiRequest(`/calibration/${sessionId}`),
  sample: (sessionId, data) =>
    apiRequest(`/calibration/${sessionId}/samples`, { method: "POST", body: data }),
  progress: (sessionId, stage) =>
    apiRequest(`/calibration/${sessionId}/progress?stage=${encodeURIComponent(stage)}`),
  autoComplete: (sessionId) =>
    apiRequest(`/calibration/${sessionId}/auto-complete`, { method: "POST" }),
};
