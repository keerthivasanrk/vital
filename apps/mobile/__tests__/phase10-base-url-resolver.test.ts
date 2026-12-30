import React from "react";
import { NativeModules } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
import AuthAndSetupScreen from "@/app/auth";
import { AuthProvider } from "@/src/context/AuthContext";
import { ThemeProvider } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";
import {
  detectBundlerHost, detectDefaultApiBase, extractHostFromUri,
  isLocalDevHost, shouldDiscardStaleSavedBaseUrl, toRootOrigin,
} from "@/src/lib/api/baseUrlResolver";
import { VitalApiError } from "@/src/lib/api/errors";
import { VitalHttpTransport } from "@/src/lib/api/httpClient";

jest.mock("expo-constants", () => {
  const actual = jest.requireActual("expo-constants");
  return {
    __esModule: true,
    ...actual,
    default: { ...actual.default, expoConfig: null, expoGoConfig: null, manifest2: null, linkingUri: "" },
  };
});
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
}));

const LAN_A = [192, 168, 1, 4].join(".");
const LAN_B = [192, 168, 1, 9].join(".");
const LAN_C = [192, 168, 50, 12].join(".");
const EMU_IP = [10, 0, 2, 2].join(".");
const PRIV_172 = [172, 20, 0, 1].join(".");
const PUB_172 = [172, 32, 0, 1].join(".");
const SAFE_METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 44, left: 0, right: 0, bottom: 34 } };

describe("baseUrlResolver, AuthProvider stale URL healing & transport errors", () => {
  const origSourceCode = NativeModules.SourceCode;
  const origApiBaseEnv = process.env.EXPO_PUBLIC_API_BASE_URL;
  const origVitalApiEnv = process.env.EXPO_PUBLIC_VITAL_API_URL;
  const origFetch = globalThis.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    Object.assign(Constants, { expoConfig: null, expoGoConfig: null, manifest2: null, linkingUri: "" });
    NativeModules.SourceCode = {};
    delete process.env.EXPO_PUBLIC_API_BASE_URL;
    delete process.env.EXPO_PUBLIC_VITAL_API_URL;
    vitalClient.setBaseUrl("http://localhost:8000/api/v1");
    jest.spyOn(SecureStore, "getItemAsync").mockResolvedValue(null);
    jest.spyOn(SecureStore, "setItemAsync").mockResolvedValue();
    jest.spyOn(SecureStore, "deleteItemAsync").mockResolvedValue();
  });

  afterEach(() => {
    NativeModules.SourceCode = origSourceCode;
    if (origApiBaseEnv === undefined) delete process.env.EXPO_PUBLIC_API_BASE_URL; else process.env.EXPO_PUBLIC_API_BASE_URL = origApiBaseEnv;
    if (origVitalApiEnv === undefined) delete process.env.EXPO_PUBLIC_VITAL_API_URL; else process.env.EXPO_PUBLIC_VITAL_API_URL = origVitalApiEnv;
    globalThis.fetch = origFetch;
    jest.restoreAllMocks();
  });

  it("extracts hosts cleanly and detects live Metro bundler host across Expo runtime sources", () => {
    expect(extractHostFromUri(`exp://${LAN_A}:8081/--/auth`)).toBe(LAN_A);
    expect(extractHostFromUri("http://203.0.113.10:8081/index.bundle?dev=true")).toBe("203.0.113.10");
    expect(extractHostFromUri("http://[::1]:8081/index.bundle")).toBe("::1");
    expect(extractHostFromUri("file:///data/user/0/bundle.js")).toBeNull();
    expect(toRootOrigin("http://203.0.113.10:8000/api/v1/")).toBe("http://203.0.113.10:8000");

    Object.assign(Constants, { expoConfig: { hostUri: `${LAN_A}:8081` } });
    expect(detectBundlerHost()).toBe(LAN_A);
    expect(detectDefaultApiBase()).toBe(`http://${LAN_A}:8000/api/v1`);

    Object.assign(Constants, { expoConfig: { hostUri: "localhost:8081" }, expoGoConfig: { debuggerHost: `${LAN_B}:8081` } });
    expect(detectBundlerHost()).toBe(LAN_B);

    Object.assign(Constants, { expoConfig: null, expoGoConfig: null, manifest2: { extra: { expoGo: { debuggerHost: `${LAN_C}:8081` } } } });
    expect(detectBundlerHost()).toBe(LAN_C);

    Object.assign(Constants, { manifest2: null, linkingUri: `exp://${LAN_A}:8081/--/` });
    expect(detectBundlerHost()).toBe(LAN_A);

    Object.assign(Constants, { linkingUri: "exp://127.0.0.1:8081" });
    NativeModules.SourceCode = { scriptURL: `http://${EMU_IP}:8081/index.bundle?platform=android` };
    expect(detectBundlerHost()).toBe(EMU_IP);

    NativeModules.SourceCode = {};
    expect(detectDefaultApiBase()).toBe("http://127.0.0.1:8000/api/v1");
    Object.assign(Constants, { linkingUri: "" });
    expect(detectDefaultApiBase()).toBe("http://localhost:8000/api/v1");

    process.env.EXPO_PUBLIC_API_BASE_URL = "https://staging.vital.example/api/v1/";
    expect(detectDefaultApiBase()).toBe("https://staging.vital.example/api/v1");
  });

  it("discards stale localhost and old LAN URLs while preserving explicit remote HTTPS domains", () => {
    for (const [host, expected] of [
      ["localhost", true], ["[::1]", true], [EMU_IP, true], [LAN_A, true],
      [PRIV_172, true], [PUB_172, false], ["staging.vital.example", false],
    ] as const) {
      expect(isLocalDevHost(host)).toBe(expected);
    }
    const liveLan = `http://${LAN_A}:8000/api/v1`;
    expect(shouldDiscardStaleSavedBaseUrl("http://localhost:8000/api/v1", liveLan)).toBe(true);
    expect(shouldDiscardStaleSavedBaseUrl("http://127.0.0.1:8000/api/v1", liveLan)).toBe(true);
    expect(shouldDiscardStaleSavedBaseUrl(`http://${LAN_B}:8000/api/v1`, liveLan)).toBe(true);
    expect(shouldDiscardStaleSavedBaseUrl(`http://${EMU_IP}:8000/api/v1`, liveLan)).toBe(true);
    expect(shouldDiscardStaleSavedBaseUrl("https://staging.vital.example/api/v1", liveLan)).toBe(false);
    expect(shouldDiscardStaleSavedBaseUrl(`http://${LAN_A}:8001/api/v1`, liveLan)).toBe(false);
    expect(shouldDiscardStaleSavedBaseUrl(`http://${LAN_B}:8000/api/v1`, "http://localhost:8000/api/v1")).toBe(false);
  });

  it("deletes stale saved URL on boot, does not persist failing login URL, and resets via 1-tap button", async () => {
    Object.assign(Constants, { expoConfig: { hostUri: `${LAN_A}:8081` } });
    jest.spyOn(SecureStore, "getItemAsync").mockImplementation(async (k) => (k === "vital_api_base_url" ? "http://localhost:8000/api/v1" : null));
    jest.spyOn(vitalClient, "loginWithMfa").mockRejectedValue(
      new VitalApiError({ status: 0, title: "Network Unavailable", detail: `Failed to reach http://${LAN_B}:8000 — failed to connect.`, isNetworkError: true })
    );

    const view = await render(
      React.createElement(SafeAreaProvider, { initialMetrics: SAFE_METRICS }, React.createElement(AuthProvider, null, React.createElement(ThemeProvider, null, React.createElement(AuthAndSetupScreen))))
    );

    await waitFor(() => expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith("vital_api_base_url"));
    expect(vitalClient.getBaseUrl()).toBe(`http://${LAN_A}:8000/api/v1`);

    await fireEvent.press(view.getByText("Sign In"));
    await fireEvent.press(view.getByTestId("auth-dev-server-toggle-btn"));
    const urlInput = view.getByTestId("auth-server-url-input");
    expect(urlInput.props.value).toBe(`http://${LAN_A}:8000/api/v1`);

    await fireEvent.changeText(urlInput, `http://${LAN_B}:8000/api/v1`);
    await fireEvent.changeText(view.getByTestId("auth-email-input"), "athlete@example.com");
    await fireEvent.changeText(view.getByTestId("auth-password-input"), "StrongPass123");
    await fireEvent.press(view.getByTestId("auth-submit-btn"));

    await waitFor(() => expect(view.getByText(/Failed to reach/)).toBeTruthy());
    expect(SecureStore.setItemAsync).not.toHaveBeenCalledWith("vital_api_base_url", `http://${LAN_B}:8000/api/v1`);

    await fireEvent.press(view.getByTestId("auth-reset-server-btn"));
    await waitFor(() => expect(view.getByTestId("auth-server-url-input").props.value).toBe(`http://${LAN_A}:8000/api/v1`));
    expect(vitalClient.getBaseUrl()).toBe(`http://${LAN_A}:8000/api/v1`);

    jest.spyOn(vitalClient, "loginWithMfa").mockResolvedValueOnce({ access_token: "tok", refresh_token: "ref", token_type: "bearer", user_id: "u-1", role: "user" });
    jest.spyOn(vitalClient, "getMe").mockResolvedValueOnce({
      id: "u-1", email: "athlete@example.com", phone: null, display_name: "A", username: "a", bio: null, fitness_interests: [],
      highlighted_achievements: [], profile_theme: "dark", height_cm: null, biological_sex: null, location_city: null, onboarding_completed: true,
    });
    await fireEvent.changeText(view.getByTestId("auth-server-url-input"), "https://staging.vital.example/api/v1");
    await fireEvent.press(view.getByTestId("auth-submit-btn"));
    await waitFor(() => expect(SecureStore.setItemAsync).toHaveBeenCalledWith("vital_api_base_url", "https://staging.vital.example/api/v1"));
  });

  it("surfaces attempted root origin in VitalHttpTransport network and timeout errors", async () => {
    const transport = new VitalHttpTransport();
    transport.setBaseUrl("http://203.0.113.20:8000/api/v1");

    globalThis.fetch = jest.fn().mockRejectedValueOnce(new TypeError("java.net.ConnectException: failed to connect"));
    await expect(transport.request("/health/sample-day")).rejects.toMatchObject({
      status: 0, isNetworkError: true,
      detail: "Failed to reach http://203.0.113.20:8000 — java.net.ConnectException: failed to connect. Check Wi-Fi and API server settings.",
    });

    const abortErr = Object.assign(new Error("Aborted"), { name: "AbortError" });
    globalThis.fetch = jest.fn().mockRejectedValueOnce(abortErr);
    await expect(transport.request("/health/sample-day")).rejects.toMatchObject({
      status: 408, isTimeout: true,
      detail: "Timed out reaching http://203.0.113.20:8000 after 15s. Check Wi-Fi and API server settings.",
    });
  });
});
