import { apiRequest } from "./client.js";

export const profilesApi = {
  list: () => apiRequest("/profiles/"),
  create: (data) => apiRequest("/profiles/", { method: "POST", body: data }),
  get: (profileId) => apiRequest(`/profiles/${profileId}`),
  update: (profileId, data) =>
    apiRequest(`/profiles/${profileId}`, { method: "PATCH", body: data }),
  activate: (profileId) =>
    apiRequest(`/profiles/${profileId}/activate`, { method: "POST" }),
  remove: (profileId) =>
    apiRequest(`/profiles/${profileId}`, { method: "DELETE" }),
};
