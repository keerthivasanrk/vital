/**
 * VITAL Phase 10 k6 Load Test Script
 * Scope: Distributed Postgres + staging network execution is PENDING EXTERNAL/STAGING EXECUTION.
 * Run: BASE_URL=https://staging.example.com k6 run k6/vital_load_test.js
 */

import { check, group, sleep } from "k6";
import http from "k6/http";
import { Rate, Trend } from "k6/metrics";

const BASE_URL = (__ENV.BASE_URL || "http://localhost:8000").replace(/\/+$/, "");
const RUN_ID = String(__ENV.K6_RUN_ID || Date.now());
const TEST_PASSWORD = __ENV.K6_TEST_PASSWORD || `VitalK6_${RUN_ID}_Pass!`;

export const readLatency = new Trend("read_latency", true);
export const writeLatency = new Trend("write_latency", true);
export const errorRate = new Rate("errors");

export const options = {
  stages: [
    { duration: "15s", target: 10 },
    { duration: "30s", target: 25 },
    { duration: "15s", target: 0 },
  ],
  thresholds: {
    read_latency: ["p(95)<300"],
    write_latency: ["p(95)<500"],
    http_req_failed: ["rate<0.01"],
    errors: ["rate<0.01"],
  },
};

let vuAccessToken = null;
let vuInitialized = false;

function jsonHeaders(token) {
  const headers = { "Content-Type": "application/json" };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function recordCheck(res, trend, expectedStatus = 200) {
  if (trend) {
    trend.add(res.timings.duration);
  }
  const ok = check(res, {
    [`status is ${expectedStatus}`]: (r) => r.status === expectedStatus,
  });
  errorRate.add(!ok);
  return ok;
}

function ensureVuSession() {
  if (vuInitialized && vuAccessToken) {
    return;
  }
  const email = `k6_vu${__VU}_${RUN_ID}@vital.example`;
  const regPayload = JSON.stringify({
    email,
    password: TEST_PASSWORD,
    display_name: `K6 Athlete ${__VU}`,
    date_of_birth: "1994-06-15",
    country: "IN",
    timezone: "Asia/Kolkata",
    dpdp_health_consent: true,
  });

  let regRes = http.post(`${BASE_URL}/api/v1/auth/register`, regPayload, {
    headers: jsonHeaders(null),
  });
  if (regRes.status === 201) {
    vuAccessToken = regRes.json("access_token");
  } else {
    const loginPayload = JSON.stringify({ email, password: TEST_PASSWORD });
    const loginRes = http.post(`${BASE_URL}/api/v1/auth/login`, loginPayload, {
      headers: jsonHeaders(null),
    });
    recordCheck(loginRes, writeLatency, 200);
    vuAccessToken = loginRes.json("access_token");
  }

  if (!vuAccessToken) {
    errorRate.add(1);
    return;
  }

  const hdrs = jsonHeaders(vuAccessToken);
  const consentRes = http.put(
    `${BASE_URL}/api/v1/privacy/consents`,
    JSON.stringify({ consent_type: "analytics_telemetry", granted: true }),
    { headers: hdrs }
  );
  recordCheck(consentRes, writeLatency, 200);

  const measRes = http.post(
    `${BASE_URL}/api/v1/health/measurements`,
    JSON.stringify({
      weight_kg: 68.0,
      height_cm: 172.0,
      activity_level: "moderately_active",
    }),
    { headers: hdrs }
  );
  recordCheck(measRes, writeLatency, 201);

  const goalRes = http.post(
    `${BASE_URL}/api/v1/goals`,
    JSON.stringify({
      primary_objective: "general_fitness",
      experience_level: "beginner",
    }),
    { headers: hdrs }
  );
  recordCheck(goalRes, writeLatency, 201);

  vuInitialized = true;
}

export default function () {
  const healthRes = http.get(`${BASE_URL}/healthz`);
  recordCheck(healthRes, readLatency, 200);

  ensureVuSession();
  if (!vuAccessToken) {
    sleep(1);
    return;
  }
  const hdrs = jsonHeaders(vuAccessToken);

  group("read_endpoints", () => {
    const meRes = http.get(`${BASE_URL}/api/v1/users/me`, { headers: hdrs });
    recordCheck(meRes, readLatency, 200);

    const fuelRes = http.get(`${BASE_URL}/api/v1/nutrition/daily-summary`, {
      headers: hdrs,
    });
    recordCheck(fuelRes, readLatency, 200);

    const flowRes = http.get(`${BASE_URL}/api/v1/nutrition/hydration/today`, {
      headers: hdrs,
    });
    recordCheck(flowRes, readLatency, 200);

    const trainRes = http.get(`${BASE_URL}/api/v1/workouts/today`, {
      headers: hdrs,
    });
    recordCheck(trainRes, readLatency, 200);

    const restRes = http.get(`${BASE_URL}/api/v1/recovery/overview`, {
      headers: hdrs,
    });
    recordCheck(restRes, readLatency, 200);
  });

  group("write_endpoints", () => {
    const waterRes = http.post(
      `${BASE_URL}/api/v1/nutrition/hydration/log`,
      JSON.stringify({ amount_ml: 250, beverage_type: "water" }),
      { headers: hdrs }
    );
    recordCheck(waterRes, writeLatency, 201);

    const pulseRes = http.post(
      `${BASE_URL}/api/v1/platform/telemetry/wellbeing-pulse`,
      JSON.stringify({ energy_score: 4, calmness_score: 5, locale: "en" }),
      { headers: hdrs }
    );
    recordCheck(pulseRes, writeLatency, 200);

    const telemetryRes = http.post(
      `${BASE_URL}/api/v1/platform/telemetry/events`,
      JSON.stringify({
        event_name: "today_screen_viewed",
        locale: "en",
        properties: { surface: "today" },
      }),
      { headers: hdrs }
    );
    recordCheck(telemetryRes, writeLatency, 200);
  });

  sleep(2);
}
