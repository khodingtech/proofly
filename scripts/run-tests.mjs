import { cpSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const root = process.cwd();
const out = join(root, ".test-dist");

rmSync(out, { recursive: true, force: true });

execFileSync(
  process.execPath,
  [join(root, "node_modules", "typescript", "bin", "tsc"), "-p", "tsconfig.test.json"],
  { cwd: root, stdio: "inherit" },
);

// The demo store imports the seed JSON at runtime; keep it next to the build.
try {
  cpSync(join(root, "seed"), join(out, "seed"), { recursive: true });
} catch {
  // tsc may already have emitted the JSON.
}

const tests = [
  "trust.test.js",
  "integrity.test.js",
  "store.test.js",
  "security.test.js",
  "verification.test.js",
  "evidence.test.js",
  "rate-limit.test.js",
  "redirect.test.js",
].map((file) => join(out, "tests", file));

execFileSync(process.execPath, ["--test", ...tests], {
  cwd: root,
  stdio: "inherit",
});
