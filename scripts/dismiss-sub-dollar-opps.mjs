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

// Dismiss all discovered/queued opportunities with reward < $5 and source=github
// These are not worth pursuing — min viable reward is $5
const { data: opps } = await db.from("income_opportunities")
  .select("id,title,reward_usd,score,source,status")
  .eq("user_id", TYLER)
  .eq("source", "github")
  .in("status", ["discovered", "queued"])
  .lt("reward_usd", 5)
  .not("reward_usd", "is", null);

console.log("Found " + (opps?.length ?? 0) + " sub-$5 GitHub opportunities");
let dismissed = 0;
for (const o of opps ?? []) {
  console.log("Dismiss:", ("$" + o.reward_usd).padStart(6), "score=" + o.score, o.title?.slice(0, 60));
  await db.from("income_opportunities").update({ status: "dismissed" }).eq("id", o.id).eq("user_id", TYLER);
  // Also fail any pending WQ entries for this opp
  await db.from("income_work_queue").update({
    status: "failed",
    progress_note: "Sub-$5 reward not worth pursuing ($" + o.reward_usd + "). Minimum is $5."
  }).eq("opportunity_id", o.id).eq("user_id", TYLER).eq("status", "pending");
  dismissed++;
}
console.log("\nDismissed:", dismissed);
