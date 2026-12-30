import { apiRequest } from "./client.js";

export const speechApi = {
  settings: () => apiRequest("/speech/settings"),
  voices: () => apiRequest("/speech/voices"),
  speakText: (data) =>
    apiRequest("/speech/speak", { method: "POST", body: data, responseType: "blob" }),
  speakKeyboard: (sessionId, options = {}) =>
    apiRequest(`/speech/keyboard/${sessionId}/speak`, {
      method: "POST",
      body: options,
      responseType: "blob",
    }),
};
