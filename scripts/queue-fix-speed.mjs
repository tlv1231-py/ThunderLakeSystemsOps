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

const { data: items } = await db.from("income_opportunities")
  .select("id,title,score,reward_usd,open_prs,repo_url,estimated_hours,description")
  .eq("user_id", TYLER)
  .eq("source", "opire")
  .eq("status", "discovered")
  .gte("reward_usd", 5);

for (const o of items ?? []) {
  // Check no existing pending/in_progress
  const { data: existing } = await db.from("income_work_queue")
    .select("id,status")
    .eq("opportunity_id", o.id)
    .eq("user_id", TYLER)
    .in("status", ["pending", "in_progress"]);

  if ((existing ?? []).length > 0) {
    console.log("SKIP (existing WQ):", o.title?.slice(0, 60));
    continue;
  }

  const { data: ins, error } = await db.from("income_work_queue").insert({
    engine: "bounty",
    title: o.title,
    description: o.description,
    status: "pending",
    priority: 3,
    expected_usd: o.reward_usd,
    estimated_hours: o.estimated_hours,
    opportunity_id: o.id,
    repo_url: o.repo_url,
    requires_approval: false,
    progress_note: "Re-queued manually (score " + o.score + ", $" + o.reward_usd + ")",
    progress_pct: 0,
    user_id: TYLER,
  }).select("id");

  if (error) {
    console.log("ERROR:", o.title?.slice(0, 60), error.message);
  } else {
    await db.from("income_opportunities").update({ status: "queued" }).eq("id", o.id).eq("user_id", TYLER);
    console.log("QUEUED:", o.title?.slice(0, 60), "($" + o.reward_usd + ") WQ:", ins?.[0]?.id);
  }
}
