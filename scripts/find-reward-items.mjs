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

// Find ALL discovered items with reward > 0 regardless of score
const { data: items } = await db.from("income_opportunities")
  .select("id,title,score,status,reward_usd,reward_raw,source,open_prs,tags")
  .eq("user_id", TYLER)
  .eq("status", "discovered")
  .gt("reward_usd", 0)
  .order("score", { ascending: false })
  .limit(50);

console.log("=== DISCOVERED WITH REWARD > 0 ===");
console.log("Count:", (items ?? []).length);
for (const o of items ?? []) {
  console.log("score=" + o.score + " $" + o.reward_usd + " open_prs=" + (o.open_prs ?? "?") + " " + o.source);
  console.log("  " + o.title?.slice(0, 80));
}

// Also check "queued" items with reward > 0 (should all have WQ entries)
const { data: queued } = await db.from("income_opportunities")
  .select("id,title,score,reward_usd,source")
  .eq("user_id", TYLER)
  .eq("status", "queued")
  .gt("reward_usd", 0)
  .order("score", { ascending: false });

console.log("\n=== QUEUED WITH REWARD > 0 ===");
for (const o of queued ?? []) {
  const { data: wq } = await db.from("income_work_queue").select("status").eq("opportunity_id", o.id).eq("user_id", TYLER).limit(1);
  console.log("score=" + o.score + " $" + o.reward_usd + " " + o.source + " wq=" + (wq?.[0]?.status ?? "none"));
  console.log("  " + o.title?.slice(0, 80));
}
