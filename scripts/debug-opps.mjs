import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";
import { resolve, join, dirname } from "path";
import { fileURLToPath } from "url";
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const env = Object.fromEntries(
  readFileSync(join(ROOT, ".env.local"), "utf8").split("\n")
    .filter(l => l.includes("=") && !l.startsWith("#"))
    .map(l => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, "")]; })
);
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
const TYLER = "9133c4a3-2734-4390-b9b8-19ddd4eecb8e";
const ADT   = "8b678f31-2cbc-451e-93c9-16f6e0c8f4c0";

// All recent opportunities regardless of user
const { data: all } = await db.from("income_opportunities")
  .select("id, title, score, reward_usd, source, status, user_id, created_at")
  .order("created_at", { ascending: false })
  .limit(30);

console.log("All recent opportunities (no user filter):");
all?.forEach(o => {
  const uid = (o.user_id ?? "null").slice(0, 8);
  const name = uid === TYLER.slice(0, 8) ? "TYLER" : uid === ADT.slice(0, 8) ? "ADT" : uid;
  console.log(`  [${o.status}] user=${name} score=${o.score ?? "?"} $${o.reward_usd ?? "?"} src=${o.source}`);
  console.log(`    ${o.title?.slice(0, 70)}`);
});

const byUser = {};
all?.forEach(o => {
  const uid = (o.user_id ?? "null").slice(0, 8);
  byUser[uid] = (byUser[uid] ?? 0) + 1;
});
console.log("\nBy user:", JSON.stringify(byUser));

// Count dismissed vs other
const { count: discoveredCount } = await db.from("income_opportunities")
  .select("id", { count: "exact", head: true })
  .eq("status", "discovered");
const { count: dismissedCount } = await db.from("income_opportunities")
  .select("id", { count: "exact", head: true })
  .eq("status", "dismissed");
const { count: queuedCount } = await db.from("income_opportunities")
  .select("id", { count: "exact", head: true })
  .eq("status", "queued");
console.log(`\nAll users: discovered=${discoveredCount}, queued=${queuedCount}, dismissed=${dismissedCount}`);

// Recent activity log for Tyler
const { data: logs } = await db.from("income_activity_log")
  .select("created_at, action, detail, status")
  .eq("user_id", TYLER)
  .order("created_at", { ascending: false })
  .limit(10);
console.log("\nTyler recent activity:");
logs?.forEach(l => console.log(`  [${l.status}] ${l.action}: ${l.detail?.slice(0, 80)}`));
