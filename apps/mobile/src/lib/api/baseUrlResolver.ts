import Constants from "expo-constants";
import { NativeModules } from "react-native";

const ALLOWED_URI_SCHEMES_RE = /^(exp|exps|https?):\/\//i;
const ANY_SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//;
const VALID_HOST_CHARS_RE = /^[A-Za-z0-9._-]+$/;
const PORT_DIGITS_RE = /^\d{1,5}$/;

function parseIpv4Octets(hostname: string): readonly [number, number, number, number] | null {
  const parts = hostname.split(".");
  if (parts.length !== 4) return null;
  const nums: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const value = Number(part);
    if (!Number.isInteger(value) || value < 0 || value > 255) return null;
    nums.push(value);
  }
  return [nums[0], nums[1], nums[2], nums[3]];
}

function normalizeHostname(hostname: string): string {
  const trimmed = hostname.trim().toLowerCase();
  return trimmed.startsWith("[") && trimmed.endsWith("]") ? trimmed.slice(1, -1).trim() : trimmed;
}

function isLoopbackHost(hostname: string): boolean {
  const normalized = normalizeHostname(hostname);
  if (!normalized) return false;
  if (normalized === "localhost" || normalized === "::1" || normalized === "0:0:0:0:0:0:0:1") {
    return true;
  }
  const octets = parseIpv4Octets(normalized);
  return octets !== null && octets[0] === 127;
}

function readScriptUrl(): string | null {
  const sourceCode: unknown = NativeModules?.SourceCode;
  if (typeof sourceCode === "object" && sourceCode !== null && "scriptURL" in sourceCode) {
    return typeof sourceCode.scriptURL === "string" ? sourceCode.scriptURL : null;
  }
  return null;
}

function parseHttpHostname(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  return /^https?:\/\//i.test(trimmed) ? extractHostFromUri(trimmed) : null;
}

/** Extract hostname cleanly from exp://, http://, https://, or host:port strings. */
export function extractHostFromUri(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || (ANY_SCHEME_RE.test(trimmed) && !ALLOWED_URI_SCHEMES_RE.test(trimmed))) {
    return null;
  }
  const authority = trimmed.replace(ALLOWED_URI_SCHEMES_RE, "").split(/[/?#]/, 1)[0]?.trim() ?? "";
  const atIndex = authority.lastIndexOf("@");
  const hostPort = atIndex === -1 ? authority : authority.slice(atIndex + 1).trim();
  if (!hostPort) return null;

  if (hostPort.startsWith("[")) {
    const closeIdx = hostPort.indexOf("]");
    if (closeIdx <= 1) return null;
    const suffix = hostPort.slice(closeIdx + 1);
    if (suffix && (!suffix.startsWith(":") || !PORT_DIGITS_RE.test(suffix.slice(1)))) return null;
    return hostPort.slice(1, closeIdx).trim() || null;
  }

  const firstColon = hostPort.indexOf(":");
  if (firstColon !== -1 && hostPort.indexOf(":", firstColon + 1) !== -1) return hostPort;
  if (firstColon !== -1) {
    const portPart = hostPort.slice(firstColon + 1);
    if (portPart && !PORT_DIGITS_RE.test(portPart)) return null;
  }
  const host = (firstColon === -1 ? hostPort : hostPort.slice(0, firstColon)).trim();
  return host && VALID_HOST_CHARS_RE.test(host) ? host : null;
}

/** Detect loopback or RFC 1918 private LAN/emulator dev hosts via numeric octet checks. */
export function isLocalDevHost(hostname: string): boolean {
  const normalized = normalizeHostname(hostname);
  if (!normalized) return false;
  if (isLoopbackHost(normalized)) return true;
  const octets = parseIpv4Octets(normalized);
  if (!octets) return false;
  const [first, second] = octets;
  return first === 10 || (first === 172 && second >= 16 && second <= 31) || (first === 192 && second === 168);
}

/** Resolve the live Metro/Expo bundler host, preferring non-loopback LAN hosts first. */
export function detectBundlerHost(): string | null {
  const candidates: readonly (string | null | undefined)[] = [
    Constants.expoConfig?.hostUri,
    Constants.expoGoConfig?.debuggerHost,
    Constants.manifest2?.extra?.expoGo?.debuggerHost,
    Constants.linkingUri,
    readScriptUrl(),
  ];
  let loopbackFallback: string | null = null;
  for (const candidate of candidates) {
    if (!candidate) continue;
    const host = extractHostFromUri(candidate);
    if (!host) continue;
    if (!isLoopbackHost(host)) return host;
    if (!loopbackFallback) loopbackFallback = host;
  }
  return loopbackFallback;
}

/** Resolve the default VITAL API v1 base URL from env vars or the live Expo host. */
export function detectDefaultApiBase(): string {
  const envUrl =
    process.env.EXPO_PUBLIC_API_BASE_URL?.trim() || process.env.EXPO_PUBLIC_VITAL_API_URL?.trim();
  if (envUrl) return envUrl.replace(/\/+$/, "");

  const host = detectBundlerHost();
  if (host) {
    const formattedHost = host.includes(":") && !host.startsWith("[") ? `[${host}]` : host;
    return `http://${formattedHost}:8000/api/v1`;
  }
  return "http://localhost:8000/api/v1";
}

/** Discard cached dev/loopback URLs when Metro reports a different non-loopback LAN host. */
export function shouldDiscardStaleSavedBaseUrl(savedUrl: string, detectedUrl: string): boolean {
  const savedHost = parseHttpHostname(savedUrl)?.toLowerCase() ?? null;
  const detectedHost = parseHttpHostname(detectedUrl)?.toLowerCase() ?? null;
  if (!savedHost || !detectedHost || savedHost === detectedHost) return false;
  return isLocalDevHost(detectedHost) && !isLoopbackHost(detectedHost) && isLocalDevHost(savedHost);
}

/** Strip /api/v1 and trailing slashes to obtain the root HTTP origin. */
export function toRootOrigin(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, "").replace(/\/api\/v1$/, "");
}
