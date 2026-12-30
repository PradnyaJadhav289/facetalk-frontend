import { apiRequest } from "./client.js";

export const authApi = {
  register: (data) =>
    apiRequest("/auth/register", { method: "POST", auth: false, body: data }),
  login: (data) =>
    apiRequest("/auth/login", { method: "POST", auth: false, body: data }),
  logout: (refreshToken) =>
    apiRequest("/auth/logout", {
      method: "POST",
      auth: false,
      body: { refresh_token: refreshToken },
    }),
  me: () => apiRequest("/users/me"),
  updateMe: (data) => apiRequest("/users/me", { method: "PATCH", body: data }),
};
