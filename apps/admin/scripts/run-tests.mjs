import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const adminRoot = path.resolve(scriptDir, "..");
const tscPath = path.join(adminRoot, "node_modules", "typescript", "bin", "tsc");

const testFiles = [
  path.join(adminRoot, "src", "lib", "__tests__", "moderationSla.test.ts"),
  path.join(adminRoot, "src", "lib", "__tests__", "apiParsersModeration.test.ts"),
  path.join(adminRoot, "src", "lib", "__tests__", "apiParsersPhase7.test.ts"),
  path.join(adminRoot, "src", "lib", "__tests__", "apiParsersPhase8.test.ts"),
  path.join(adminRoot, "src", "lib", "__tests__", "apiParsersPhase9.test.ts"),
  path.join(adminRoot, "src", "lib", "__tests__", "apiParsersPhase10.test.ts"),
];

function collectCompiledTests(dirPath) {
  const results = [];
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectCompiledTests(fullPath));
    } else if (entry.isFile() && entry.name.endsWith(".test.js")) {
      results.push(fullPath);
    }
  }
  return results;
}

const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "vital-admin-test-"));

try {
  const compile = spawnSync(
    process.execPath,
    [
      tscPath,
      "--strict",
      "--target",
      "ES2022",
      "--module",
      "commonjs",
      "--moduleResolution",
      "node",
      "--esModuleInterop",
      "--skipLibCheck",
      "--outDir",
      outDir,
      ...testFiles,
    ],
    { cwd: adminRoot, stdio: "inherit" }
  );

  if (compile.status !== 0) {
    process.exit(compile.status ?? 1);
  }

  fs.writeFileSync(path.join(outDir, "package.json"), JSON.stringify({ type: "commonjs" }));
  const compiledTestFiles = collectCompiledTests(outDir);
  if (compiledTestFiles.length === 0) {
    console.error("No compiled test files found.");
    process.exit(1);
  }

  const testRun = spawnSync(process.execPath, ["--test", ...compiledTestFiles], {
    cwd: adminRoot,
    stdio: "inherit",
  });
  process.exit(testRun.status ?? 1);
} finally {
  fs.rmSync(outDir, { recursive: true, force: true });
}
