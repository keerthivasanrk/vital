#!/usr/bin/env node
/**
 * Verify Admin (.next) initial/total client JS and Mobile (dist) bundle budgets.
 * Usage:
 *   node scripts/ci/check_bundle_budget.mjs
 *   node scripts/ci/check_bundle_budget.mjs --admin-only
 *   node scripts/ci/check_bundle_budget.mjs --mobile-only
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const ADMIN_INITIAL_JS_MAX_GZIP_BYTES = 500 * 1024; // 500 KB gzipped
const MOBILE_BUNDLE_MAX_RAW_BYTES = 15 * 1024 * 1024; // 15 MB

function formatKiB(bytes) {
  return `${(bytes / 1024).toFixed(1)} KiB`;
}

function formatMiB(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

function collectFilesRecursive(dirPath) {
  const results = [];
  if (!fs.existsSync(dirPath)) {
    return results;
  }
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursive(fullPath));
    } else if (entry.isFile()) {
      results.push(fullPath);
    }
  }
  return results;
}

function readJsonFile(filePath) {
  const raw = fs.readFileSync(filePath, "utf8");
  return JSON.parse(raw);
}

function measureAdminInitialChunks(nextDir) {
  const appManifestPath = path.join(nextDir, "app-build-manifest.json");
  const buildManifestPath = path.join(nextDir, "build-manifest.json");
  const chunkRelPaths = new Set();

  if (fs.existsSync(appManifestPath)) {
    const appManifest = readJsonFile(appManifestPath);
    const pageChunks = appManifest?.pages?.["/page"];
    if (Array.isArray(pageChunks)) {
      for (const rel of pageChunks) {
        if (typeof rel === "string" && rel.endsWith(".js")) {
          chunkRelPaths.add(rel);
        }
      }
    }
  }

  if (fs.existsSync(buildManifestPath)) {
    const buildManifest = readJsonFile(buildManifestPath);
    for (const rel of buildManifest?.polyfillFiles ?? []) {
      if (typeof rel === "string" && rel.endsWith(".js")) {
        chunkRelPaths.add(rel);
      }
    }
  }

  let initialRaw = 0;
  let initialGzip = 0;
  for (const rel of chunkRelPaths) {
    const fullPath = path.join(nextDir, rel);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`Manifest references missing chunk: ${fullPath}`);
    }
    const content = fs.readFileSync(fullPath);
    initialRaw += content.length;
    initialGzip += gzipSync(content).length;
  }
  return { count: chunkRelPaths.size, initialRaw, initialGzip };
}

function checkAdminBudget(repoRoot) {
  const nextDir = path.join(repoRoot, "apps", "admin", ".next");
  const staticChunksDir = path.join(nextDir, "static", "chunks");
  if (!fs.existsSync(staticChunksDir)) {
    throw new Error(`Admin build output not found at ${staticChunksDir}. Run npm run build first.`);
  }

  const initial = measureAdminInitialChunks(nextDir);
  const allJsFiles = collectFilesRecursive(staticChunksDir).filter((f) => f.endsWith(".js"));
  let totalRaw = 0;
  let totalGzip = 0;
  for (const filePath of allJsFiles) {
    const content = fs.readFileSync(filePath);
    totalRaw += content.length;
    totalGzip += gzipSync(content).length;
  }

  const measuredGzip = initial.count > 0 ? initial.initialGzip : totalGzip;
  const ok = measuredGzip <= ADMIN_INITIAL_JS_MAX_GZIP_BYTES;
  console.log(
    `Admin JS: initial=${formatKiB(measuredGzip)} gzip (${initial.count} chunks, ${formatKiB(initial.initialRaw)} raw), ` +
      `total=${formatKiB(totalGzip)} gzip (${allJsFiles.length} chunks), budget=${formatKiB(ADMIN_INITIAL_JS_MAX_GZIP_BYTES)} gzip -> ${ok ? "PASS" : "FAIL"}`
  );
  return ok;
}

function checkMobileBudget(repoRoot) {
  const distDir = path.join(repoRoot, "apps", "mobile", "dist");
  if (!fs.existsSync(distDir)) {
    throw new Error(`Mobile export directory not found at ${distDir}. Run expo export first.`);
  }

  const bundleFiles = collectFilesRecursive(distDir).filter(
    (f) => f.endsWith(".js") || f.endsWith(".hbc")
  );
  if (bundleFiles.length === 0) {
    throw new Error(`No .js or .hbc bundle files found in ${distDir}.`);
  }

  let totalRaw = 0;
  let totalGzip = 0;
  for (const filePath of bundleFiles) {
    const content = fs.readFileSync(filePath);
    totalRaw += content.length;
    totalGzip += gzipSync(content).length;
  }

  const ok = totalRaw <= MOBILE_BUNDLE_MAX_RAW_BYTES;
  console.log(
    `Mobile Bundle: raw=${formatMiB(totalRaw)} (${formatMiB(totalGzip)} gzip, ${bundleFiles.length} file(s)), ` +
      `budget=${formatMiB(MOBILE_BUNDLE_MAX_RAW_BYTES)} raw -> ${ok ? "PASS" : "FAIL"}`
  );
  return ok;
}

function parseMode(argv) {
  const args = new Set(argv);
  const wantAdmin = args.has("--admin-only") || args.has("--check-admin");
  const wantMobile = args.has("--mobile-only") || args.has("--check-mobile");
  if (args.has("--help") || args.has("-h")) {
    return "help";
  }
  if (wantAdmin && !wantMobile) {
    return "admin";
  }
  if (wantMobile && !wantAdmin) {
    return "mobile";
  }
  return "auto";
}

function main() {
  const mode = parseMode(process.argv.slice(2));
  if (mode === "help") {
    console.log("Usage: check_bundle_budget.mjs [--admin-only|--check-admin] [--mobile-only|--check-mobile]");
    process.exit(0);
  }

  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(scriptDir, "..", "..");
  let allOk = true;

  if (mode === "admin") {
    allOk = checkAdminBudget(repoRoot) && allOk;
  } else if (mode === "mobile") {
    allOk = checkMobileBudget(repoRoot) && allOk;
  } else {
    const hasAdmin = fs.existsSync(path.join(repoRoot, "apps", "admin", ".next", "static", "chunks"));
    const hasMobile = fs.existsSync(path.join(repoRoot, "apps", "mobile", "dist"));
    if (!hasAdmin && !hasMobile) {
      throw new Error("Neither apps/admin/.next nor apps/mobile/dist exists to inspect.");
    }
    if (hasAdmin) {
      allOk = checkAdminBudget(repoRoot) && allOk;
    }
    if (hasMobile) {
      allOk = checkMobileBudget(repoRoot) && allOk;
    }
  }

  process.exit(allOk ? 0 : 1);
}

try {
  main();
} catch (err) {
  if (err instanceof Error) {
    console.error(`FAIL: ${err.message}`);
  } else {
    console.error("FAIL: Unknown error checking bundle budget.");
  }
  process.exit(1);
}
