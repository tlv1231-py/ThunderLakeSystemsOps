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

// Most recently updated opportunities
const { data: recent } = await db.from("income_opportunities")
  .select("id,title,score,status,reward_usd,source,updated_at")
  .eq("user_id", TYLER)
  .order("updated_at", { ascending: false })
  .limit(10);

console.log("=== MOST RECENTLY UPDATED OPPS ===");
for (const o of recent ?? []) {
  console.log(o.updated_at?.slice(0, 16) + " " + o.status.padEnd(10) + " score=" + o.score + " $" + (o.reward_usd ?? "?") + " " + o.source);
  console.log("  " + o.title?.slice(0, 70));
}

// Status distribution
const { data: dist } = await db.from("income_opportunities")
  .select("status, source")
  .eq("user_id", TYLER);

const counts = {};
for (const r of dist ?? []) {
  const k = r.source + ":" + r.status;
  counts[k] = (counts[k] ?? 0) + 1;
}
console.log("\n=== STATUS DISTRIBUTION ===");
for (const [k, v] of Object.entries(counts).sort()) {
  console.log("  " + k.padEnd(30) + v);
}
