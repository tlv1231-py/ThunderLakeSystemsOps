#!/usr/bin/env node
/**
 * Guard: the local-dev auth bypass must never rest on the Host header alone.
 *
 * Three files skip authentication when the request looks like localhost. Each
 * bypass has two conditions and only one of them is load-bearing:
 *
 *   process.env.NODE_ENV === "development"   <- fixed at build time, trustworthy
 *   host.startsWith("localhost")             <- sent by the client, spoofable
 *
 * On 2026-11-24 lib/supabase/middleware.ts had the host test WITHOUT the
 * NODE_ENV test, and it returned before every auth check below it. A request
 * carrying `Host: localhost` to a deployed build would have walked straight
 * past admin auth. This check exists so that cannot come back quietly.
 *
 * Run: node scripts/check-auth-guards.mjs
 */
import { readFileSync } from "node:fs";

const FILES = [
  "lib/supabase/middleware.ts",
  "app/(admin)/layout.tsx",
  "app/(admin)/income/page.tsx",
];

const HOST_TEST = /host\s*\.\s*startsWith\(\s*["'](?:localhost|127\.0\.0\.1)["']\s*\)/;
const NODE_ENV_TEST = /process\.env\.NODE_ENV\s*===\s*["']development["']/;

let failed = 0;

for (const rel of FILES) {
  let src;
  try {
    src = readFileSync(rel, "utf8");
  } catch (err) {
    console.error(`FAIL  ${rel} -- cannot read: ${err.message}`);
    failed++;
    continue;
  }

  const hasHost = HOST_TEST.test(src);
  const hasNodeEnv = NODE_ENV_TEST.test(src);

  if (!hasHost) {
    // No localhost bypass at all is the safest state of affairs.
    console.log(`ok    ${rel} -- no host-based bypass present`);
    continue;
  }
  if (!hasNodeEnv) {
    console.error(
      `FAIL  ${rel} -- bypasses auth on the Host header with no ` +
      `NODE_ENV === "development" guard. Host is client-controlled, so this ` +
      `is an authentication bypass on any deployed build.`
    );
    failed++;
    continue;
  }
  console.log(`ok    ${rel} -- host bypass is gated on NODE_ENV`);
}

// The removed dev-login route must not come back: it reset the live admin
// account's password to a hardcoded constant on the shared Supabase project.
try {
  readFileSync("app/api/dev-login/route.ts", "utf8");
  console.error(
    "FAIL  app/api/dev-login/route.ts has returned. It reset the live admin " +
    "password to a hardcoded value. It is quarantined in Code/_quarantine."
  );
  failed++;
} catch {
  console.log("ok    app/api/dev-login/route.ts is absent");
}

console.log("");
if (failed) {
  console.error(`${failed} check(s) FAILED`);
  process.exit(1);
}
console.log("all auth guards intact");
