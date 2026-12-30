import {
  clearAuthSession,
  notifyAuthExpired,
  readAuthSession,
  writeAuthSession,
} from "./storage.js";

const API_BASE_URL = (import.meta.env?.VITE_API_BASE_URL || "/api").replace(
  /\/$/,
  "",
);

let refreshInFlight = null;
const pendingGets = new Map();

export class ApiError extends Error {
  constructor(message, status, payload) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
  }
}

function endpointUrl(path) {
  return `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

async function readError(response) {
  let payload = null;
  const contentType = response.headers.get("content-type") || "";
  try {
    if (contentType.includes("application/json")) {
      payload = await response.json();
    } else {
      payload = await response.text();
    }
  } catch {
    payload = null;
  }

  const detail = payload && typeof payload === "object" ? payload.detail : null;
  const message = Array.isArray(detail)
    ? detail.map((item) => item.msg || "Invalid input").join("; ")
    : typeof detail === "string"
      ? detail
      : typeof payload === "string" && payload
        ? payload
        : `Request failed (${response.status})`;

  return new ApiError(message, response.status, payload);
}

async function refreshSession() {
  if (refreshInFlight) return refreshInFlight;

  const current = readAuthSession();
  if (!current?.refresh_token) throw new ApiError("Session expired", 401);

  refreshInFlight = (async () => {
    let response;
    try {
      response = await fetch(endpointUrl("/auth/refresh"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: current.refresh_token }),
      });
    } catch (error) {
      throw new ApiError("Could not reach FaceType to refresh your session.", 0, error);
    }

    if (!response.ok) throw await readError(response);

    const refreshed = await response.json();
    const session = { ...current, ...refreshed };
    writeAuthSession(session);
    return session;
  })();

  try {
    return await refreshInFlight;
  } finally {
    refreshInFlight = null;
  }
}

async function fetchResponse(path, options, retried = false) {
  const {
    auth = true,
    body,
    headers: suppliedHeaders,
    method = "GET",
    responseType = "json",
    dedupe = true,
    ...fetchOptions
  } = options;
  const headers = new Headers(suppliedHeaders || {});
  const stored = readAuthSession();

  if (body !== undefined && !(body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (auth && stored?.access_token) {
    headers.set("Authorization", `${stored.token_type || "bearer"} ${stored.access_token}`);
  }

  let response;
  try {
    response = await fetch(endpointUrl(path), {
      ...fetchOptions,
      method,
      headers,
      body:
        body === undefined || body instanceof FormData
          ? body
          : JSON.stringify(body),
    });
  } catch (error) {
    throw new ApiError("Could not reach the FaceType API. Check your network and API URL.", 0, error);
  }

  if (response.status === 401 && auth && !retried && !path.startsWith("/auth/")) {
    try {
      await refreshSession();
      return fetchResponse(path, options, true);
    } catch (refreshError) {
      if (refreshError.status === 401 || refreshError.status === 403) {
        clearAuthSession();
        notifyAuthExpired();
      }
      throw refreshError;
    }
  }

  if (response.status === 401 && auth && retried) {
    clearAuthSession();
    notifyAuthExpired();
  }

  if (!response.ok) throw await readError(response);
  if (responseType === "blob") return response.blob();
  if (response.status === 204) return null;
  return response.json();
}

export function apiRequest(path, options = {}) {
  const method = (options.method || "GET").toUpperCase();
  if (method !== "GET" || options.dedupe === false) {
    return fetchResponse(path, options);
  }

  const session = readAuthSession();
  const key = `${endpointUrl(path)}:${session?.access_token || "public"}`;
  const pending = pendingGets.get(key);
  if (pending) return pending;

  const request = fetchResponse(path, options).finally(() => pendingGets.delete(key));
  pendingGets.set(key, request);
  return request;
}
