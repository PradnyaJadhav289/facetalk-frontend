import assert from "node:assert/strict";
import test from "node:test";

import { ApiError, apiRequest } from "../src/api/client.js";
import { readAuthSession, writeAuthSession } from "../src/api/storage.js";
import { cameraErrorMessage, requestCameraStream } from "../src/hooks/cameraAccess.js";
import { assessCalibrationSample } from "../src/hooks/calibrationQuality.js";

function createStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function installBrowserStubs() {
  globalThis.sessionStorage = createStorage();
  const dispatched = [];
  globalThis.window = { dispatchEvent: (event) => dispatched.push(event) };
  globalThis.CustomEvent = class CustomEvent {
    constructor(type) { this.type = type; }
  };
  return dispatched;
}

function setSession() {
  writeAuthSession({
    access_token: "old-access",
    refresh_token: "refresh-token",
    token_type: "bearer",
    user: { id: 9, full_name: "Test User", email: "test@example.com", is_active: true },
  });
}

test("expired access token refreshes once and retries with the rotated token", async () => {
  installBrowserStubs();
  setSession();
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), options });
    if (String(url).endsWith("/users/me") && calls.filter((call) => call.url.endsWith("/users/me")).length === 1) {
      return jsonResponse({ detail: "Invalid or expired authentication token" }, 401);
    }
    if (String(url).endsWith("/auth/refresh")) {
      return jsonResponse({
        access_token: "new-access",
        refresh_token: "new-refresh",
        token_type: "bearer",
        expires_in: 900,
        user: { id: 9, full_name: "Test User", email: "test@example.com", is_active: true },
      });
    }
    return jsonResponse({ id: 9, full_name: "Test User", email: "test@example.com", is_active: true });
  };

  const user = await apiRequest("/users/me");

  assert.equal(user.id, 9);
  assert.equal(calls.filter((call) => call.url.endsWith("/users/me")).length, 2);
  assert.equal(calls.find((call) => call.url.endsWith("/auth/refresh")).options.body, JSON.stringify({ refresh_token: "refresh-token" }));
  assert.equal(calls.at(-1).options.headers.get("Authorization"), "bearer new-access");
  assert.equal(readAuthSession().refresh_token, "new-refresh");
});

test("invalid refresh clears auth and notifies protected routes", async () => {
  const dispatched = installBrowserStubs();
  setSession();
  globalThis.fetch = async (url) => String(url).endsWith("/auth/refresh")
    ? jsonResponse({ detail: "Invalid or expired authentication token" }, 401)
    : jsonResponse({ detail: "Invalid or expired authentication token" }, 401);

  await assert.rejects(apiRequest("/users/me"), (error) => error instanceof ApiError && error.status === 401);

  assert.equal(readAuthSession(), null);
  assert.equal(dispatched.some((event) => event.type === "facetype:auth-expired"), true);
});

test("network errors do not erase a saved session", async () => {
  installBrowserStubs();
  setSession();
  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/auth/refresh")) throw new TypeError("offline");
    return jsonResponse({ detail: "Invalid or expired authentication token" }, 401);
  };

  await assert.rejects(apiRequest("/users/me"), (error) => error instanceof ApiError && error.status === 0);

  assert.equal(readAuthSession().refresh_token, "refresh-token");
});

test("simultaneous GET requests to the same resource are deduplicated", async () => {
  installBrowserStubs();
  setSession();
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    await new Promise((resolve) => setTimeout(resolve, 15));
    return jsonResponse({ id: 9 });
  };

  const [first, second] = await Promise.all([
    apiRequest("/users/me"),
    apiRequest("/users/me"),
  ]);

  assert.deepEqual(first, second);
  assert.equal(calls, 1);
});

test("camera access requests video only and reports permission denial", async () => {
  let requestedConstraints;
  const stream = { id: "camera-stream" };
  const granted = await requestCameraStream({
    getUserMedia: async (constraints) => {
      requestedConstraints = constraints;
      return stream;
    },
  });
  assert.equal(granted, stream);
  assert.equal(requestedConstraints.audio, false);
  assert.equal(requestedConstraints.video.facingMode, "user");

  const denial = new Error("permission denied");
  denial.name = "NotAllowedError";
  assert.match(cameraErrorMessage(denial), /permission was denied/i);
});

test("camera access distinguishes missing devices and unsupported browsers", async () => {
  const missing = new Error("no camera");
  missing.name = "NotFoundError";
  assert.match(cameraErrorMessage(missing), /no camera was found/i);

  await assert.rejects(requestCameraStream(undefined), (error) => {
    assert.equal(error.name, "NotSupportedError");
    assert.match(cameraErrorMessage(error), /secure connection or localhost/i);
    return true;
  });
});

test("calibration only accepts blink measurements below the open-eye baseline", () => {
  const history = {
    neutral: [{ left_ear: 0.3, right_ear: 0.3, nose_x: 0.5, nose_y: 0.5 }],
    eyes_open: [{ left_ear: 0.3, right_ear: 0.3 }],
  };
  const eyesStillOpen = assessCalibrationSample("blink", {
    left_ear: 0.29,
    right_ear: 0.29,
    mouth_ratio: 0.15,
    nose_x: 0.5,
    nose_y: 0.5,
  }, history);
  const eyesClosed = assessCalibrationSample("blink", {
    left_ear: 0.14,
    right_ear: 0.14,
    mouth_ratio: 0.15,
    nose_x: 0.5,
    nose_y: 0.5,
  }, history);

  assert.equal(eyesStillOpen.accepted, false);
  assert.match(eyesStillOpen.message, /close both eyes/i);
  assert.equal(eyesClosed.accepted, true);
});
